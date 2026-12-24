// Helper of scenarios 30-39: put the stub engines on the isolated PATH, give a
// session one message at a time, and read back what the stub recorded.
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { sleep } from "./lib.mjs";
export const ENGINES = ["claude", "codex", "grok", "agy", "pi"];
const STUB = path.join(path.dirname(new URL(import.meta.url).pathname), "30_stub.cjs");
export function install(d, engines = ENGINES) {
  d.recdir = path.join(d.home, "rec"); fs.mkdirSync(d.recdir, { recursive: true });
  for (const e of engines) { const f = path.join(e === "claude" ? d.recdir : d.bin, e === "claude" ? "claude-stub" : e); fs.writeFileSync(f, `#!/bin/sh\nexec "${process.execPath}" "${STUB}" ${e} "${path.join(d.recdir, e + ".jsonl")}" "$@"\n`, { mode: 0o755 }); }
  return engines.includes("claude") ? { CLAUDE_CODE_EXECUTABLE: path.join(d.recdir, "claude-stub") } : {};
}
export const records = (d, e) => { const f = path.join(d.recdir, e + ".jsonl"); return fs.existsSync(f) ? fs.readFileSync(f, "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l)) : []; };
export const uninstall = (d, e) => fs.rmSync(e === "claude" ? path.join(d.recdir, "claude-stub") : path.join(d.bin, e));
export const config = (d, name, text) => { const f = path.join(d.home, "aladuo/config", name + ".md"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
export async function until(f, ms = 9000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) return null; await sleep(60); } }
export const outbox = (d, id) => { const root = path.join(d.home, ".aladuo/var/outbox"), out = []; const walk = (p) => { if (fs.existsSync(p)) for (const e of fs.readdirSync(p, { withFileTypes: true })) { const q = path.join(p, e.name); if (e.isDirectory()) walk(q); else if (/\.json$/.test(e.name)) { const o = JSON.parse(fs.readFileSync(q, "utf8")); if (o.session_key === id || !id) out.push(o); } } }; walk(root); return out; };
export const events = (d) => { const p = path.join(d.home, ".aladuo/var/events"); return fs.readdirSync(p).filter(f => f.endsWith(".jsonl")).sort().flatMap(f => fs.readFileSync(path.join(p, f), "utf8").split("\n").filter(Boolean).map(l => JSON.parse(l))); };
export const spawnChannel = (d, e, extra = {}) => d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-" + e, runtime: e, cwd_abs: d.work, session_key: `scen:${e}`, ...extra });
// d.files while the daemon writes: a temporary file can vanish between readdir and lstat
export const files = (d, sub, show) => { for (let i = 0; ; i++) try { return d.files(sub, show); } catch (e) { if (e.code !== "ENOENT" || i > 20) throw e; } };
let k = 0;
// send one message, wait for one more outbox record of the session -> that record (null: none came)
export async function say(d, e, text, { wait = true, ms } = {}) {
  const sk = `scen:${e}`, before = new Set(outbox(d, sk).map(o => o.id));
  const r = await d.rpc("sock", "channel.ingress", { session_key: sk, channel_id: "scen-" + e, source_kind: "scen", text, idempotency_key: "k" + ++k });
  if (r.error || r.failed) return { refused: r }; if (!wait) return r;
  return until(() => outbox(d, sk).find(o => !before.has(o.id)), ms);
}
// environment of a child against the daemon's: what was added, changed, removed
export function envDelta(d, child, base) { const o = {}; for (const [n, v] of Object.entries(child)) if (base[n] !== v) o["+" + n] = v; for (const n of Object.keys(base)) if (!(n in child)) o["-" + n] = base[n]; return Object.fromEntries(Object.entries(o).sort()); }
// a bootstrap directory whose only background partitions are ours: {name: frontmatter lines}
export function bootstrap(d, partitions) {
  const to = path.join(d.home, "boot"); fs.cpSync(path.resolve(d.rel, "../../bootstrap"), to, { recursive: true }); const sub = path.join(to, "subconscious");
  for (const e of fs.readdirSync(sub, { withFileTypes: true })) if (e.isDirectory()) fs.rmSync(path.join(sub, e.name), { recursive: true });
  for (const [n, fm] of Object.entries(partitions)) { fs.mkdirSync(path.join(sub, n)); fs.writeFileSync(path.join(sub, n, "CLAUDE.md"), `---\nschedule:\n  enabled: true\n  cooldown_ticks: 0\n  max_duration_ms: 20000\n${fm}---\n\n# ${n}\n\nBODY OF ${n}\n`); }
  return { ALADUO_BOOTSTRAP_DIR: to };
}
// what a stub was offered: one entry per process, by server; codex wraps its tools in a namespace
export const tools = (d, e) => { const o = {}; for (const r of records(d, e)) if (r.kind.startsWith("tools ")) (o[r.pid] ??= {})[r.kind.slice(6)] = r.v.flatMap(t => t.tools ?? [t]); return o; };
// one JSON-RPC request on the /ws endpoint of the socket; the connection stays open until the returned close() is called.
// notes collects every server message after the first answer.
export function ws(d, method, params) {
  return new Promise((ok, no) => {
    const q = http.request({ socketPath: d.sock, path: "/ws", headers: { connection: "Upgrade", upgrade: "websocket", "sec-websocket-version": "13", "sec-websocket-key": Buffer.from("0123456789abcdef").toString("base64") } }), notes = [];
    q.on("error", no); q.on("response", r => no(new Error("ws answered " + r.statusCode)));
    q.on("upgrade", (_, sock, head) => {
      let buf = head, first = true; const send = (o) => { const b = Buffer.from(JSON.stringify(o)), h = b.length < 126 ? Buffer.from([0x81, 0x80 | b.length, 0, 0, 0, 0]) : Buffer.from([0x81, 0xfe, b.length >> 8, b.length & 255, 0, 0, 0, 0]); sock.write(Buffer.concat([h, b])); }; // mask of zeros
      const take = () => { for (;;) { if (buf.length < 2) return; let n = buf[1] & 127, o = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; } if (buf.length < o + n) return; const op = buf[0] & 15, t = buf.subarray(o, o + n).toString(); buf = buf.subarray(o + n); if (op !== 1) continue; const m = JSON.parse(t); if (first) { first = false; ok({ answer: m, notes, close: () => sock.destroy() }); } else notes.push(m); } };
      sock.on("data", x => { buf = Buffer.concat([buf, x]); take(); }); sock.on("error", () => {}); take(); send({ jsonrpc: "2.0", id: 1, method, params });
    }); q.end();
  });
}
