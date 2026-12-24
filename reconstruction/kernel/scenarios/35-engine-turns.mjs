// How a turn ends badly or is changed on the way: the backend refuses it, the
// process dies in the middle, a message arrives while it runs, /cancel; and the
// commands that change model and effort or compact the history.
import fs from "node:fs";
import { ENGINES, config, events, install, outbox, records, say, spawnChannel, waitFor } from "./lib/engines.mjs";
import { logLines, sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES; await d.start({ ...install(d), ALADUO_CODEX_SANDBOX: "danger-full-access" }); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  const later = {};
  await Promise.all(engines.map(async e => {
    const put = (k, v) => { later[`${e}: ${k}`] = v ?? null; }, sk = "scen:" + e; await spawnChannel(d, e);
    const sent = (n0 = 0) => records(d, e).slice(n0).filter(r => (r.kind === "in" && !/control_response|extension_ui_response|get_state/.test(r.v.type ?? "") && !(r.v.method === undefined && r.v.id !== undefined && !r.v.type)) || r.kind === "frame" || r.kind === "start" || r.kind === "signal").map(r => r.kind === "start" ? "start " + r.v.argv.filter(a => /^--(resume|model|effort)/.test(a)).join(" ") : r.kind === "signal" ? "signal " + r.v : JSON.stringify(r.v, (k, v) => (typeof v === "string" && v.length > 300 ? v.slice(0, 60) + "..." : k === "tools" || k === "dynamicTools" || k === "sdkMcpServerManifests" || k === "mcpServers" || k === "_meta" && v.agentProfile ? "(left out)" : v)));
    const step = async (label, text, opt) => { const n0 = records(d, e).length, a = opt?.wait === false ? (await say(d, e, text, opt), null) : await say(d, e, text, opt); put(label + " 1 answer", a?.payload?.text ?? a); await sleep(120); put(label + " 2 sent", sent(n0)); return a; };
    await step("a first", "hello");
    await step("b backend error", "FAIL:model xyz does not exist");
    await step("c after the error", "hello again");
    await step("d crash", "CRASH", { ms: 7000 });
    await step("e after the crash", "hello after");
    let n0 = records(d, e).length, o0 = new Set(outbox(d, sk).map(o => o.id)); await say(d, e, "HANG", { wait: false }); await sleep(500); await say(d, e, "second message", { wait: false }); await sleep(500);
    put("f message during a turn 1 sent", sent(n0)); const n1 = records(d, e).length; put("f message during a turn 2 /cancel", (await d.rpc("sock", "channel.ingress", { session_key: sk, channel_id: "scen-" + e, source_kind: "scen", text: "/cancel", idempotency_key: "cancel-" + e })).result?.command_result ?? null); await sleep(700);
    put("f message during a turn 3 sent after /cancel", sent(n1)); put("f message during a turn 4 answers", outbox(d, sk).filter(o => !o0.has(o.id)).map(o => o.payload?.text).sort());
    await step("g after the cancel", "and now");
    if (e === "claude") { const w = say(d, e, "BATCH"); await sleep(250); await say(d, e, "arrives while a tool runs", { wait: false }); await w; put("g2 hook after the tool", records(d, e).filter(r => r.kind === "batch hook").map(r => r.v)); }
    const cmd = async (label, text, wait = 250) => { const n = records(d, e).length, o = new Set(outbox(d, sk).map(x => x.id)); const r = await d.rpc("sock", "channel.ingress", { session_key: sk, channel_id: "scen-" + e, source_kind: "scen", text, idempotency_key: label + e }); await sleep(wait); put(label + " 1 answer", { result: r.result?.command_result ?? r.result?.text ?? r.error ?? Object.keys(r.result ?? {}), outbox: outbox(d, sk).filter(x => !o.has(x.id)).map(x => x.payload?.text) }); put(label + " 2 sent", sent(n)); };
    await cmd("h /model", "/model"); await cmd("i /model set", "/model " + (e === "pi" ? "stub/two" : "stub-two")); await cmd("j /effort set", "/effort high"); await step("k turn after both", "changed?"); await cmd("l /effort max", "/effort max"); await step("m turn after max", "max?"); await cmd("n /compact", "/compact", 700);
    if (e === "pi") await cmd("o /model bad id", "/model justname");
  }));
  for (const [k, v] of Object.entries(later).sort()) d.step(k, v);
  for (const e of engines) { d.expect(`${e} runs again after its process died`, later[`${e}: e after the crash 1 answer`] === `stub reply from ${e}`); d.expect(`${e} runs again after /cancel`, later[`${e}: g after the cancel 1 answer`] === `stub reply from ${e}`); }
  const j = (k) => JSON.stringify(later[k]), isNew = d.kind === "new";
  d.expect("codex: excludeTurns on resume and fork", [/thread\/resume/, /thread\/fork/].every((r, i) => r.test(j(`codex: ${i ? "k turn after both" : "b backend error"} 2 sent`)) && /excludeTurns/.test(j(`codex: ${i ? "k turn after both" : "b backend error"} 2 sent`)) === isNew));
  for (const e of ["grok", "agy", "codex", "claude"]) d.expect(`${e}: the interrupted input is repeated`, /<interrupted-context>/.test(j(`${e}: f message during a turn 3 sent after /cancel`) + j(`${e}: g after the cancel 2 sent`)) === (isNew || /^c/.test(e)));
  if (isNew) d.expect("pi: it is not", !/interrupted/.test(j("pi: g after the cancel 2 sent")));
  for (const e of engines) { const s = later[`${e}: d crash 2 sent`]; d.expect(`${e}: one retry after a crash, then an error reply`, s.filter(x => x.startsWith("start ")).length === 1 && /drain-error/.test(later[`${e}: d crash 1 answer`])); }
  d.expect("codex and claude retry in a new session, grok and agy in the old one", /^start $/.test(later["claude: d crash 2 sent"].find(x => x.startsWith("start"))) && /thread\/start/.test(j("codex: d crash 2 sent")) && /session\/load/.test(j("grok: d crash 2 sent")) && /session\/resume/.test(j("agy: d crash 2 sent")));
  const ids = (k) => [...(j(k) ?? "").matchAll(/threadId\W+([0-9a-f-]{36})/g)].map(m => m[1]); d.expect("codex: the message after a failed retry resumes the thread from before the crash", ids("codex: e after the crash 2 sent")[0] === ids("codex: d crash 2 sent")[0]);
  d.step("agent.error events", events(d).filter(e => e.type === "agent.error").map(e => [e.session_key, e.payload]).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)));
  d.step("log", logLines(d).split("\n").filter(l => !/WARN.*skip/.test(l)));
}
