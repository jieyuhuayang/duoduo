// Engines that cannot run: what the boot log says, what a message to such a
// channel is answered, whether installing the CLI is enough or the daemon must
// restart; refused runtime values, a runtime change under existing history, and
// `prompt_mode: override` on agy.
import { ENGINES, config, events, install, outbox, records, say, spawnChannel, uninstall } from "./30_engines.mjs";
import { logLines, sleep } from "./lib.mjs";
export default async function (d) {
  install(d); for (const e of ENGINES) if (e !== "claude") uninstall(d, e); // recorders stay, commands are gone
  await d.start({ CLAUDE_CODE_EXECUTABLE: d.home + "/rec/missing" }); await sleep(1500);
  d.step("boot log, nothing installed", logLines(d).split("\n").filter(l => /runtimes|Reason|:/.test(l)).join("\n"));
  d.step("channel.describe", (await d.rpc("sock", "channel.describe", { channel_id: "x", channel_kind: "scen" })));
  config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  const engines = ENGINES, text = (a) => a?.payload?.text ?? a;
  await Promise.all(engines.map(async e => { const s = await spawnChannel(d, e); if (!s.result) d.step("spawn " + e, s); }));
  const isNew = d.kind === "new", log = logLines(d); d.expect("boot report", isNew ? /claude: false, codex: false, grok: false, agy: false, pi: false/.test(log) : /claude: true,/.test(log) && /pi: true,/.test(log));
  for (const e of engines) { const a = text(await say(d, e, "hello")); d.step(`${e} missing: answer`, a); d.expect(`${e} missing: refused`, /is unavailable/.test(a) === (isNew || !/claude|pi/.test(e))); if (isNew && e === "pi") d.expect("pi: no reason and no advice", a === "Runtime 'pi' is unavailable. Request was not executed."); }
  install(d); (await import("node:fs")).default.copyFileSync(d.home + "/rec/claude-stub", d.home + "/rec/missing");
  for (const e of engines) { if (d.kind === "old" && e === "pi") continue; const a = text(await say(d, e, "again", { ms: 6000 })); d.step(`${e} installed later, no restart: answer`, a); if (d.kind === "new") d.expect(`${e} runs without a restart`, a === `stub reply from ${e}`); }
  d.step("probes", Object.fromEntries(engines.map(e => [e, records(d, e).filter(r => r.kind === "version").length])));
  d.step("runtimes offered after the installation", { manage_job: records(d, "claude").filter(r => r.kind === "tools aladuo").at(-1)?.v.find(t => t.name === "ManageJob")?.inputSchema.properties.runtime, describe: (await d.rpc("sock", "channel.describe", { channel_id: "x", channel_kind: "scen" })).result?.available_runtimes });
  const offered = d.steps.at(-1)[1]; d.expect("the offered lists stay as they were at boot", JSON.stringify(offered.describe) === (isNew ? "[]" : '["claude","pi"]') && JSON.stringify(offered.manage_job.enum) === (isNew ? '["claude"]' : '["claude","pi"]'));
  // a session with history of one engine whose channel is told to use another
  d.step("rebind channel with history", await spawnChannel(d, "codex", { runtime: "claude" }));
  d.step("unknown runtime value", await d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-u", runtime: "nope", cwd_abs: d.work, session_key: "scen:u" }));
  config(d, "bad", "---\nruntime: nope\n---\n"); const f = async (id, kind, extra = {}) => { await d.rpc("sock", "channel.spawn", { channel_kind: kind, channel_id: id, cwd_abs: d.work, session_key: `${kind}:${id}`, ...extra }); await d.rpc("sock", "channel.ingress", { session_key: `${kind}:${id}`, channel_id: id, source_kind: kind, text: "hello", idempotency_key: id }); await sleep(900); return outbox(d, `${kind}:${id}`).map(text); };
  d.step("kind file with an unknown runtime", await f("b1", "bad"));
  config(d, "over", "---\nprompt_mode: override\n---\n"); d.step("agy with prompt_mode: override", await f("o1", "over", { runtime: "agy" }));
  config(d, "nomodel", "---\n---\n"); d.step("pi without a model", await f("p1", "nomodel", { runtime: "pi" }));
  // history mismatch through the kind file: the descriptor names no runtime
  config(d, "flip", "---\nruntime: codex\n---\n"); await f("f1", "flip"); config(d, "flip", "---\nruntime: grok\n---\n");
  await d.rpc("sock", "session.interrupt", { session_key: "flip:f1" }); await d.stop(); d.dead = false;
  await d.start({ CLAUDE_CODE_EXECUTABLE: d.home + "/rec/missing", ALADUO_DEFAULT_RUNTIME: "codex" }); await sleep(500);
  await d.rpc("sock", "channel.ingress", { session_key: "flip:f1", channel_id: "f1", source_kind: "flip", text: "after the flip", idempotency_key: "flip2" }); await sleep(900); d.step("history belongs to another engine", outbox(d, "flip:f1").map(text));
  d.expect("history of another engine is refused", outbox(d, "flip:f1").some(o => /is bound to runtime 'codex'/.test(text(o)) && /now 'grok'/.test(text(o)))); d.expect("a kind file with an unknown runtime is refused", outbox(d, "bad:b1").some(o => /not a runtime this duoduo knows/.test(text(o))));
  // command and model both missing
  if (isNew) { uninstall(d, "pi"); config(d, "neither", "---\n---\n"); const n = await f("n1", "neither", { runtime: "pi" }); d.step("pi without command and model", n); }
  d.step("agent.error events", events(d).filter(e => e.type === "agent.error").map(e => [e.session_key, e.payload]));
  d.step("boot log, everything installed", logLines(d).split("\n").filter(l => /runtimes|Reason/.test(l)).at(-1));
  await d.stop();
  for (const v of ["void", "nope", " Codex "]) { d.dead = false; let r; try { await d.start({ ALADUO_DEFAULT_RUNTIME: v }); r = "started"; await d.stop(); } catch (e) { r = e.message.split("\n").slice(-6).join("\n"); } d.step(`ALADUO_DEFAULT_RUNTIME=${JSON.stringify(v)}`, r); d.expect(`default ${v}`, (r === "started") === (v === " Codex ")); }
}
