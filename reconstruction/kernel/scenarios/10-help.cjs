// Shared by scenarios 10-19 (a .cjs file so that run.mjs does not take it for a
// scenario): start options, a scripted Claude Code, a second daemon on the same
// directory, a small WebSocket client.
const fs = require("node:fs"), path = require("node:path"), http = require("node:http"), crypto = require("node:crypto");
const { spawn } = require("node:child_process");
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
// environment that makes the daemon run the scripted Claude Code; no model is reached
function stubClaude(d) { const to = path.join(d.bin, "claude-stub"); if (!fs.existsSync(to)) { fs.copyFileSync(path.join(__dirname, "10-claude-stub.cjs"), to); fs.chmodSync(to, 0o755); } return { CLAUDE_CODE_EXECUTABLE: to }; }
const stubLog = (d) => { try { return fs.readFileSync(path.join(d.home, "stub.log"), "utf8").trim().split("\n").map(l => JSON.parse(l)); } catch { return []; } };
// texts of the user messages the scripted engine received, tags removed
const userTexts = (d) => stubLog(d).filter(x => x.kind === "in" && x.v.type === "user").map(x => (typeof x.v.message.content === "string" ? x.v.message.content : x.v.message.content.map(b => b.text ?? "").join("\n")));
async function until(f, ms = 8000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v || Date.now() > end) return v; await sleep(50); } }
// times inside file names, which lib.mjs does not mask
const stamps = (v) => JSON.parse(JSON.stringify(v).replace(/T\d\d-\d\d-\d\d-\d{3}Z/g, "T<time>"));
const call = async (d, m, p, label = m) => { const r = await d.rpc("sock", m, p); if (label) d.step(label, stamps(r)); return r; };
const events = (d) => { const dir = path.join(d.home, ".aladuo/var/events"); return fs.readdirSync(dir).filter(f => /^\d{4}.*\.jsonl$/.test(f)).sort().flatMap(f => fs.readFileSync(path.join(dir, f), "utf8").trim().split("\n").filter(Boolean).map(l => JSON.parse(l))); };
const outbox = (d, kind) => { const dir = path.join(d.home, ".aladuo/var/outbox", kind); try { return fs.readdirSync(dir).filter(f => /^obx_.*\.json$/.test(f)).map(f => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"))).sort((a, b) => (a.created_at < b.created_at ? -1 : 1)); } catch { return []; } };
const sessionDir = (d, key) => path.join(d.home, ".aladuo/var/sessions", crypto.createHash("sha256").update(key).digest("hex"));
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return null; } };
// run an executable (the launcher by default) with the daemon's own environment, collect output and exit
function run(d, env, { argv, ms = 6000 } = {}) {
  const base = { PATH: d.bin, HOME: d.home, LANG: "C.UTF-8", TZ: "UTC", ALADUO_PORT: String(d.port), ALADUO_BOOTSTRAP_DIR: path.resolve(d.rel, "../../bootstrap"), ALADUO_CLAUDE_AUTH_SOURCE: "anthropic_api_key", ANTHROPIC_API_KEY: "sk-ant-scenario-no-model", ANTHROPIC_BASE_URL: "http://127.0.0.1:9", NO_PROXY: "127.0.0.1,localhost", ALADUO_LOG_LEVEL: "info", ALADUO_WORK_DIR: d.work, ...env };
  return new Promise(ok => { let out = ""; const a = argv ?? [process.execPath, path.join(d.rel, "daemon.js")], p = spawn(a[0], a.slice(1), { cwd: d.work, env: base, stdio: ["ignore", "pipe", "pipe"], detached: true }); for (const s of [p.stdout, p.stderr]) s.on("data", c => out += c); const t = setTimeout(() => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* gone */ } }, ms); p.on("close", (code, sig) => { clearTimeout(t); ok({ code, sig, out: out.replace(/\x1b\[[0-9;]*m/g, "") }); }); });
}
// send one frame-level WebSocket conversation to /ws on the daemon's unix socket
function ws(d) {
  return new Promise((ok, no) => {
    const q = http.request({ socketPath: d.sock, path: "/ws", headers: { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": crypto.randomBytes(16).toString("base64") } });
    q.on("response", r => no(new Error("http " + r.statusCode))); q.on("error", no);
    q.on("upgrade", (_r, s, head) => {
      const got = [], wait = new Map(); let buf = head, n = 0, frag = [];
      const take = () => { for (;;) { if (buf.length < 2) return; const fin = buf[0] & 0x80, op = buf[0] & 15; let len = buf[1] & 127, at = 2; if (len === 126) { if (buf.length < 4) return; len = buf.readUInt16BE(2); at = 4; } else if (len === 127) { if (buf.length < 10) return; len = Number(buf.readBigUInt64BE(2)); at = 10; } if (buf.length < at + len) return; const body = buf.subarray(at, at + len); buf = buf.subarray(at + len); if (op === 1 || op === 0) { frag.push(body); if (fin) { const m = JSON.parse(Buffer.concat(frag).toString()); frag = []; if (m.id != null && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } else got.push(m); } } } };
      s.on("data", c => { buf = Buffer.concat([buf, c]); take(); }); s.on("error", () => {});
      const send = (t) => { const b = Buffer.from(t), mask = crypto.randomBytes(4), h = b.length < 126 ? Buffer.from([0x81, 0x80 | b.length]) : Buffer.from([0x81, 0x80 | 126, b.length >> 8, b.length & 255]); s.write(Buffer.concat([h, mask, Buffer.from(b.map((x, i) => x ^ mask[i & 3]))])); };
      ok({ got, send, close: () => s.destroy(), rpc: (method, params) => new Promise(r => { const id = "w" + ++n; wait.set(id, (m) => r(m.error ? { error: m.error } : { result: m.result })); send(JSON.stringify({ jsonrpc: "2.0", id, method, params })); setTimeout(() => { if (wait.delete(id)) r({ failed: "no answer" }); }, 5000); }) });
      take();
    });
    q.end();
  });
}
// kill the daemon (and only it) without warning; lib.mjs keeps `dead` from the first run
async function crash(d) { d.signal("SIGKILL"); await d.exited; await sleep(200); d.dead = false; }
async function restart(d, env) { const r = await d.stop(); d.dead = false; await d.start(env); return r; }
module.exports = { crash, restart, sleep, stamps, stubClaude, stubLog, userTexts, until, call, events, outbox, sessionDir, read, run, ws };
