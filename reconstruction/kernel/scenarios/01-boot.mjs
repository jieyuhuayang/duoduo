// Boot into an empty HOME: which files appear, which ports and routes answer,
// what is logged, what a SIGTERM leaves behind.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { logLines, sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const isNew = d.kind === "new"; await d.start(); await sleep(1500);
  const hex = ":" + d.port.toString(16).toUpperCase().padStart(4, "0"); // state 0A is LISTEN; 0100007F is 127.0.0.1
  const listening = ["tcp", "tcp6"].flatMap(f => (fs.existsSync("/proc/net/" + f) ? fs.readFileSync("/proc/net/" + f, "utf8").split("\n").map(l => l.trim().split(/\s+/)).filter(l => l[3] === "0A" && l[1].endsWith(hex)).map(l => `${f} ${l[1].split(":")[0]}`) : []));
  d.step("tcp listener", listening); if (fs.existsSync("/proc/net/tcp")) d.expect("TCP listens on 127.0.0.1 only", listening.join() === "tcp 0100007F");
  const got = {}; for (const p of ["/healthz", "/readyz", "/dashboard", "/", "/ws", "/mcp", "/nope"]) for (const via of ["tcp", "sock"]) { let r; try { r = await d.get(p, via); } catch (e) { r = { failed: e.code ?? e.message }; } got[`${p} ${via}`] = r.status; d.step(`GET ${p} [${via}]`, r.failed ? r : { status: r.status, type: r.type, body: r.text.length > 300 ? `${r.text.length} characters` : r.text }); }
  d.expect("health, readiness and the dashboard answer on both listeners", ["/healthz", "/readyz", "/dashboard"].every(p => got[p + " tcp"] === 200 && got[p + " sock"] === 200)); d.expect("/ws is refused on TCP, /mcp has no GET", got["/ws tcp"] === 426 && got["/mcp tcp"] === 404 && got["/mcp sock"] === 404);
  d.step("system.status [tcp]", await d.rpc("tcp", "system.status")); const config = await d.rpc("tcp", "system.config"); d.step("system.config [tcp]", config);
  d.expect("system.config has the four engine log switches only in v0.9.1", ["sdk_debug", "log_session_lifecycle", "log_runner_tool_events", "log_runner_thought_chunks"].every(k => new RegExp(`"${k}"`).test(JSON.stringify(config)) === !isNew));
  const f = d.files("", /daemon-writer\.json$/); d.fileStep("files in .aladuo", Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith(".aladuo")))); d.fileStep("files in aladuo (kernel dir)", Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith("aladuo"))));
  const lock = JSON.parse(f[".aladuo/run/locks/daemon-writer.json"]); d.expect("the writer lock names its directory and socket only in v0.10.0, a boot id only in v0.9.1", ("locked_directory" in lock && "socket" in lock) === isNew && ("boot_id" in lock) === !isNew);
  d.expect("the runtime directories are there", [".aladuo/var/events/", ".aladuo/var/jobs/active/", ".aladuo/var/registry/", ".aladuo/var/outbox/"].every(p => Object.keys(f).some(k => k.startsWith(p))));
  d.step("files elsewhere", Object.keys(f).filter(k => !/^(\.?aladuo|bin|work)(\/|$)/.test(k)));
  const g = spawnSync("git", ["-C", path.join(d.home, "aladuo"), "log", "--format=%an|%s"], { encoding: "utf8", env: { HOME: d.home, PATH: d.bin } }); d.step("kernel git log", g.stdout || g.stderr); d.expect("the kernel directory has one commit", g.stdout.trim() === "aladuo|memory: genesis");
  d.expect("socket mode 600", (fs.statSync(d.sock).mode & 0o777) === 0o600);
  const x = await d.stop(); d.step("exit after SIGTERM", x); d.expect("SIGTERM ends it with code 0, without socket and lock", x.code === 0 && !fs.existsSync(d.sock) && !fs.existsSync(path.join(d.home, ".aladuo/run/locks/daemon-writer.json"))); d.fileStep("run/ after exit", d.files(".aladuo/run")); d.step("log", logLines(d)); d.expect("pi is not found at boot in v0.10.0, never checked in v0.9.1", (isNew ? /pi: false/ : /pi: true/).test(logLines(d)));
}
