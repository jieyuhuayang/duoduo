// Shared by scenarios 20-29: a daemon whose Claude is 20_claude_stub.cjs.
import fs from "node:fs";
import path from "node:path";
import net from "node:net";
import { sleep } from "./lib.mjs";
const HERE = path.dirname(new URL(import.meta.url).pathname);
export { sleep };
export async function until(what, f, ms = 12000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`timed out waiting for ${what}`); await sleep(50); } }
export class Stub {
  constructor(d) { this.d = d; this.dir = path.join(d.home, "stub"); }
  async start(env = {}) {
    const d = this.d; fs.mkdirSync(this.dir, { recursive: true }); const bin = path.join(d.home, "claude-stub"); if (!fs.existsSync(bin)) { fs.copyFileSync(path.join(HERE, "20_claude_stub.cjs"), bin); fs.chmodSync(bin, 0o755); }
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
  outbox(ch) { const root = path.join(this.d.home, ".aladuo/var/outbox"), out = []; const walk = p => { for (const e of fs.existsSync(p) ? fs.readdirSync(p, { withFileTypes: true }) : []) { const q = path.join(p, e.name); if (e.isDirectory()) walk(q); else if (e.name.endsWith(".json")) try { const j = JSON.parse(fs.readFileSync(q, "utf8")); if (j.session_key === ch.session_key) out.push(j); } catch { /* being written */ } } }; walk(root); return out.sort((a, b) => ((a.created_at ?? a.ts) < (b.created_at ?? b.ts) ? -1 : 1)); }
  events() { const p = path.join(this.d.home, ".aladuo/var/events"); return fs.readdirSync(p).filter(f => f.endsWith(".jsonl")).sort().flatMap(f => fs.readFileSync(path.join(p, f), "utf8").split("\n").slice(0, -1).map(l => JSON.parse(l))); }
  // items waiting in the session's inbox and mailbox
  pending(ch) { const root = path.join(this.d.home, ".aladuo/var/sessions"); for (const x of fs.readdirSync(root)) { const st = path.join(root, x, "state.json"); if (!fs.existsSync(st) || !fs.readFileSync(st, "utf8").includes(JSON.stringify(ch.session_key))) continue; const n = p => { try { return fs.readdirSync(path.join(root, x, p)).filter(f => /\.(pending|item\.json)$/.test(f)).length; } catch { return 0; } }; return n("inbox") + n("mailbox/pending"); } return 0; }
  state(ch) { const root = path.join(this.d.home, ".aladuo/var/sessions"); for (const x of fs.readdirSync(root)) { try { const s = JSON.parse(fs.readFileSync(path.join(root, x, "state.json"), "utf8")); if (s.session_key === ch.session_key) return s; } catch { /* none */ } } return null; }
}
export function textOf(f) { const c = f.message.content; return typeof c === "string" ? c : c.map(b => b.type === "text" ? b.text : `[${b.type}]`).join("\n--\n"); }

// WebSocket on the unix socket: channel.pull subscribes; notifications land in `got`
export class Watch {
  constructor(d, ch, mask = ["final", "stream", "tool", "stream_end"], consumer = "watch") { this.consumer = consumer; this.got = []; this.d = d; this.ch = ch; this.mask = mask; }
  async open() {
    const s = this.s = net.connect(this.d.sock); s.on("error", () => {}); let buf = Buffer.alloc(0), up = false, part = [];
    s.write("GET /ws HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n");
    s.on("data", b => { buf = Buffer.concat([buf, b]); if (!up) { const i = buf.indexOf("\r\n\r\n"); if (i < 0) return; up = true; buf = buf.subarray(i + 4); this.up = true; }
      for (;;) { if (buf.length < 2) return; let n = buf[1] & 127, o = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; } if (buf.length < o + n) return; const op = buf[0] & 15, fin = buf[0] & 128, p = buf.subarray(o, o + n); buf = buf.subarray(o + n); if (op > 2) continue; part.push(Buffer.from(p)); if (fin) { const t = Buffer.concat(part).toString(); part = []; this.got.push({ at: Date.now(), ...JSON.parse(t) }); } } });
    await until("websocket upgrade", () => this.up); this.send({ jsonrpc: "2.0", id: 1, method: "channel.pull", params: { session_key: this.ch.session_key, consumer_id: this.consumer, wait_ms: 0, return_mask: this.mask } }); const r = await until("subscription", () => this.got.find(m => m.id === 1)); if (r.error) throw new Error("channel.pull over /ws: " + JSON.stringify(r.error)); return this;
  }
  send(o) { const p = Buffer.from(JSON.stringify(o)), h = p.length < 126 ? Buffer.from([0x81, 0x80 | p.length, 0, 0, 0, 0]) : Buffer.from([0x81, 0xfe, p.length >> 8, p.length & 255, 0, 0, 0, 0]); this.s.write(Buffer.concat([h, p])); }
  list(method) { return this.got.filter(m => m.method === method).map(m => m.params); }
  close() { this.s?.destroy(); }
}
