// Shared by scenarios 10-19: a Claude Code stand-in that echoes
// (stubs/claude-echo.cjs), recorded RPC calls, a second daemon on the same directory.
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { STUBS } from "./daemon.mjs";
import { read, rows } from "./state.mjs";
// environment that makes the daemon run the stand-in; no model is reached
export function stubClaude(d) { const to = path.join(d.bin, "claude-stub"); if (!fs.existsSync(to)) { fs.copyFileSync(path.join(STUBS, "claude-echo.cjs"), to); fs.chmodSync(to, 0o755); } return { CLAUDE_CODE_EXECUTABLE: to }; }
export const stubLog = (d) => rows(read(d, "stub.log"));
// texts of the user messages the stand-in received
export const userTexts = (d) => stubLog(d).filter(x => x.kind === "in" && x.v.type === "user").map(x => (typeof x.v.message.content === "string" ? x.v.message.content : x.v.message.content.map(b => b.text ?? "").join("\n")));
// times inside file names, which Daemon.normal does not mask
export const stamps = (v) => JSON.parse(JSON.stringify(v).replace(/T\d\d-\d\d-\d\d-\d{3}Z/g, "T<time>"));
// one call on the full socket, recorded as a step (label null: not recorded)
export const call = async (d, m, p, label = m) => { const r = await d.rpc("sock", m, p); if (label) d.step(label, stamps(r)); return r; };
// run an executable (the launcher by default) with the daemon's own environment, collect output and exit
export function run(d, env, { argv, ms = 6000, until } = {}) {
  return new Promise(ok => { let out = ""; const a = argv ?? [process.execPath, path.join(d.rel, "daemon.js")], p = spawn(a[0], a.slice(1), { cwd: d.work, env: { ...d.environment(), ...env }, stdio: ["ignore", "pipe", "pipe"], detached: true }); d.own(p); const end = () => { try { process.kill(-p.pid, "SIGKILL"); } catch { /* gone */ } }; for (const s of [p.stdout, p.stderr]) s.on("data", c => { out += c; if (until?.test(out)) end(); }); const t = setTimeout(end, ms); p.on("close", (code, sig) => { clearTimeout(t); ok({ code, sig, out: out.replace(/\x1b\[[0-9;]*m/g, "") }); }); });
}
