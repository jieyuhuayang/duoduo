// What each engine is started with and what it is told first: argv, working
// directory, environment against the daemon's own, and the first frames.
import { ENGINES, config, envDelta, events, install, outbox, records, say, spawnChannel, uninstall } from "./lib/engines.mjs";
import { logLines, sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES, env = install(d); await d.start({ ...env, GROK_HOME: d.home + "/grok-home" }); await sleep(300);
  config(d, "scen", `---\npi:\n  model: stub/one\n---\nKIND BODY\n`);
  d.step("log at boot", logLines(d));
  await Promise.all(engines.map(async (e) => {
    const s = await spawnChannel(d, e), a = await say(d, e, "hello " + e); if (!s.result) d.step("spawn " + e, s); d.expect(`${e} answered`, a?.payload?.text === `stub reply from ${e}`); if (a?.payload?.text !== `stub reply from ${e}`) d.step("answer " + e, a);
  }));
  for (const e of engines) {
    const r = records(d, e), s = r.find(x => x.kind === "start"), base = e === "claude" ? null : r.find(x => x.kind === "version")?.v;
    d.step(`${e} argv`, s?.v.argv); d.step(`${e} cwd`, s?.v.cwd); d.step(`${e} env`, s && (base ? envDelta(d, s.v.env, base) : s.v.env));
    d.step(`${e} frames`, r.filter(x => ["in", "frame", "signal", "agent file"].includes(x.kind) && x.pid === s?.pid).slice(0, 14).map(x => [x.kind, x.v]));
    d.step(`${e} probes`, r.filter(x => x.kind === "version").length);
  }
  const isNew = d.kind === "new", start = (e) => records(d, e).find(x => x.kind === "start").v, all = (e) => JSON.stringify(records(d, e).filter(x => x.kind === "in").map(x => x.v));
  d.expect("claude: duoduo's tools are pre-approved only by v0.9.1", start("claude").argv.some(a => /^--allowedTools=.*mcp__aladuo__Skip/.test(a)) === !isNew); d.expect("claude: permission questions are not handed to the daemon", !start("claude").argv.some(a => /permission-prompt/.test(a)) && start("claude").argv.includes("--permission-mode=bypassPermissions"));
  d.expect("claude: hooks", Object.keys(records(d, "claude").find(x => x.v?.request?.subtype === "initialize").v.request.hooks).join() === (isNew ? "PreCompact,PreToolUse,PostToolBatch" : "PreToolUse,PostToolUse")); d.expect("claude: context usage asked as a summary", /"detail":"summary"/.test(all("claude")) === isNew);
  for (const e of ["codex", "grok", "agy"]) d.expect(`${e}: the SDK version reaches it only from v0.9.1`, ("CLAUDE_AGENT_SDK_VERSION" in start(e).env) === !isNew);
  for (const e of ["grok", "agy"]) d.expect(`${e}: bridge command`, (isNew ? /duoduo-kernel","args":\["daemon","--mcp-stdio"\]/ : /cli\.js","mcp-bridge"/).test(all(e)));
  d.expect("grok: no GROK_HOME", !("GROK_HOME" in start("grok").env));
  if (isNew) d.expect("pi: started with duoduo's extension only", start("pi").argv.join(" ").startsWith("--mode rpc --offline --no-session --no-skills --no-extensions --no-prompt-templates --no-context-files --no-themes --extension ") && start("pi").env.PI_CODING_AGENT_DIR === start("pi").cwd);
  d.fileStep("agent files of agy", d.files(".aladuo/agy", /\.md$/)); d.step("log", logLines(d));
}
