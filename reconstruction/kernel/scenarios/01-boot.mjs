// Boot into an empty HOME: which files appear, which ports and routes answer,
// what is logged, what a SIGTERM leaves behind.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { logLines, sleep } from "./lib.mjs";
export default async function (d, { strace }) {
  await d.start({}, { strace }); await sleep(1500);
  const hex = ":" + d.port.toString(16).toUpperCase().padStart(4, "0"); // state 0A is LISTEN; 0100007F is 127.0.0.1
  d.step("tcp listener", ["tcp", "tcp6"].flatMap(f => (fs.existsSync("/proc/net/" + f) ? fs.readFileSync("/proc/net/" + f, "utf8").split("\n").map(l => l.trim().split(/\s+/)).filter(l => l[3] === "0A" && l[1].endsWith(hex)).map(l => `${f} ${l[1].split(":")[0]}`) : [])));
  for (const p of ["/healthz", "/readyz", "/dashboard", "/", "/ws", "/mcp", "/nope"]) for (const via of ["tcp", "sock"]) { let r; try { r = await d.get(p, via); } catch (e) { r = { failed: e.code ?? e.message }; } d.step(`GET ${p} [${via}]`, r.failed ? r : { status: r.status, type: r.type, body: r.text.length > 300 ? `${r.text.length} characters` : r.text }); }
  d.step("system.status [tcp]", await d.rpc("tcp", "system.status")); d.step("system.config [tcp]", await d.rpc("tcp", "system.config"));
  const f = d.files("", /daemon-writer\.json$/); d.fileStep("files in .aladuo", Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith(".aladuo")))); d.fileStep("files in aladuo (kernel dir)", Object.fromEntries(Object.entries(f).filter(([k]) => k.startsWith("aladuo"))));
  d.step("files elsewhere", Object.keys(f).filter(k => !/^(\.?aladuo|bin|work)(\/|$)/.test(k)));
  const g = spawnSync("git", ["-C", path.join(d.home, "aladuo"), "log", "--format=%an|%s"], { encoding: "utf8", env: { HOME: d.home, PATH: process.env.PATH } }); d.step("kernel git log", g.stdout || g.stderr);
  d.expect("socket mode 600", (fs.statSync(d.sock).mode & 0o777) === 0o600);
  const x = await d.stop(); d.step("exit after SIGTERM", x); d.fileStep("run/ after exit", d.files(".aladuo/run")); d.step("log", logLines(d));
}
