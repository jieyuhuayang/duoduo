// Shared by scenarios 20-29: a daemon whose Claude Code is stubs/claude-steps.cjs,
// which follows a script written in the user message, and a WebSocket subscriber.
import fs from "node:fs";
import path from "node:path";
import { STUBS } from "./daemon.mjs";
import { events, outbox, sessionDir, sessionState, sleep, until } from "./state.mjs";
import { connect } from "./websocket.mjs";
export { sleep, until };
export class Stub {
  constructor(d) { this.d = d; this.dir = path.join(d.home, "stub"); }
  async start(env = {}) {
    const d = this.d; fs.mkdirSync(this.dir, { recursive: true }); const bin = path.join(d.home, "claude-stub"); if (!fs.existsSync(bin)) { fs.copyFileSync(path.join(STUBS, "claude-steps.cjs"), bin); fs.chmodSync(bin, 0o755); }
    // the shebang goes through /usr/bin/env, which finds the harness's own node link
    await d.start({ CLAUDE_CODE_EXECUTABLE: bin, ...env }); await sleep(300);
  }
  async spawn(name, params = {}) { const session_key = `scen:${name}`; const r = await this.d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: `ch-${name}`, runtime: "claude", cwd_abs: this.d.work, session_key, ...params }); if (!r.result) throw new Error("channel.spawn: " + JSON.stringify(r)); return { session_key, channel_id: `ch-${name}` }; }
  async say(ch, text, extra = {}) { const r = await this.d.rpc("sock", "channel.ingress", { ...ch, source_kind: "scen", text, ...extra }); if (!r.result) throw new Error("channel.ingress: " + JSON.stringify(r)); return r.result; }
  notify(ch, message, extra = {}) { return this.d.rpc("sock", "session.notify", { target: ch.session_key, message, source: "scenario", ...extra }); }
  go(name) { fs.writeFileSync(path.join(this.dir, "go-" + name), ""); }
  // every process of the stub, oldest first: { file, rows }
  runs() { return fs.readdirSync(this.dir).filter(f => f.endsWith(".jsonl")).sort().map(f => ({ file: f, rows: fs.readFileSync(path.join(this.dir, f), "utf8").split("\n").slice(0, -1).map(l => JSON.parse(l)) })).filter(r => r.rows.length); } // a process that has not logged its start yet is left out; the text after the last newline is a line still being written
  rows(ev) { return this.runs().flatMap((r, run) => r.rows.map(x => ({ run, ...x }))).filter(x => !ev || x.ev === ev).sort((a, b) => a.at - b.at); }
  // the text of every user message the stub was given
  prompts() { return this.rows("in").filter(x => x.frame.type === "user").map(x => ({ run: x.run, text: textOf(x.frame) })); }
  step(op, arg, times = 1) { return until(`stub step ${op} ${arg ?? ""}`, () => this.rows("step").filter(x => x.op === op && (arg === undefined || x.arg === arg)).length >= times); }
  results(n) { return until(`${n} results`, () => this.rows("result").length >= n); }
  outbox(ch) { return outbox(this.d, ch.session_key); }
  events() { return events(this.d); }
  // items waiting in the session's inbox and mailbox
  pending(ch) { const n = p => { try { return fs.readdirSync(path.join(sessionDir(this.d, ch.session_key), p)).filter(f => /\.(pending|item\.json)$/.test(f)).length; } catch { return 0; } }; return n("inbox") + n("mailbox/pending"); }
  state(ch) { return sessionState(this.d, ch.session_key); }
}
export function textOf(f) { const c = f.message.content; return typeof c === "string" ? c : c.map(b => b.type === "text" ? b.text : `[${b.type}]`).join("\n--\n"); }

// a subscriber of one session over /ws: channel.pull, then every notification lands in `got`
export class Watch {
  constructor(d, ch, mask = ["final", "stream", "tool", "stream_end"], consumer = "watch") { Object.assign(this, { d, ch, mask, consumer, got: [] }); }
  async open() { const w = this.ws = await connect(this.d); this.got = w.got; const r = await w.rpc("channel.pull", { session_key: this.ch.session_key, consumer_id: this.consumer, wait_ms: 0, return_mask: this.mask }); if (!r.result) throw new Error("channel.pull over /ws: " + JSON.stringify(r)); return this; }
  list(method) { return this.got.filter(m => m.method === method).map(m => m.params); }
  close() { this.ws?.close(); }
}
