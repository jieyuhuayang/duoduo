// Edges of discovery: a CLI that never answers --version, an agent directory
// that cannot be written, a pi that does not load duoduo's extension, the
// tool bridge started by hand, and what is left of pi's temporary directory.
import fs from "node:fs";
import { spawn } from "node:child_process";
import { config, install, records, say, spawnChannel, waitFor } from "./lib/engines.mjs";
import { logLines, sleep } from "./lib/daemon.mjs";
import { findBinary } from "../lib/release.mjs";
export default async function (d) {
  const env = install(d); delete env.CLAUDE_CODE_EXECUTABLE; // the packaged Claude Code
  fs.mkdirSync(d.home + "/.aladuo", { mode: 0o700 }); fs.writeFileSync(d.home + "/.aladuo/agy", "in the way"); // not a directory
  const t0 = Date.now(); await d.start({ ...env, STUB_VERSION_HANG: "grok", STUB_PI_NO_EXTENSION: "1" }); const up = Date.now() - t0;
  const line = () => logLines(d).split("\n").filter(l => /available runtimes|Reason|^ +(claude|codex|grok|agy|pi):|^}/.test(l)).join("\n"); await waitFor(() => /available runtimes/.test(line()), 8000); await sleep(100);
  d.expect("a CLI that never answers delays the start by about 5 s", up > 4500 && up < 9000); d.step("boot log", line()); d.expect("only v0.9.1 logs why grok and agy are unavailable", /did not answer '--version'/.test(line()) === (d.kind === "old") && /could not write its agy agent files/.test(line()) === (d.kind === "old"));
  config(d, "scen", "---\npi:\n  model: stub/one\n---\n"); const text = (a) => a?.payload?.text ?? a;
  d.step("available_runtimes", (await d.rpc("sock", "channel.describe", { channel_id: "x", channel_kind: "scen" })).result?.available_runtimes);
  await Promise.all(["grok", "agy", ...(d.kind === "new" ? ["pi"] : [])].map(async e => { await spawnChannel(d, e); const a = await say(d, e, "hello", { ms: 14000 }); d.step(`${e}: answer`, text(a)); d.expect(`${e} is refused or fails visibly`, typeof text(a) === "string"); }));
  if (d.kind !== "new") return;
  const p = records(d, "pi").find(r => r.kind === "start")?.v; d.step("pi working directory", { cwd: p?.cwd, exists_after_the_process_ended: p ? fs.existsSync(p.cwd) : null });
  d.expect("the directory pi was started in is gone", !!p && !fs.existsSync(p.cwd));
  const bin = findBinary(d.rel).file, run = (e, input) => new Promise(ok => { const p = spawn(bin, ["daemon", "--mcp-stdio"], { env: { HOME: d.home, PATH: d.bin, ...e } }), r = { out: "", err: "" }; p.stdin.on("error", () => {}); p.stdin.write(input); p.stdout.on("data", x => { r.out += x; p.stdin.end(); }); p.stderr.on("data", x => r.err += x); p.on("exit", status => ok({ status, ...r })); setTimeout(() => p.kill(), 4000).unref(); });
  const ask = JSON.stringify({ jsonrpc: "2.0", id: 7, method: "tools/list" }) + "\n";
  d.step("bridge without its environment", await run({}, ask)); const w = await run({ DUODUO_MCP_SOCKET: d.sock, DUODUO_MCP_TOKEN: "x".repeat(43) }, ask); d.step("bridge with an unknown token", w); d.expect("an unknown token is answered with an error", /401/.test(w.out));
}
