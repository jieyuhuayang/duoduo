// Which duoduo tools each engine is offered in a channel session, a job and a
// background partition, with their texts and schemas.
import { createHash } from "node:crypto";
import { ENGINES, bootstrap, config, install, records, say, spawnChannel, tools, waitFor, uninstall } from "./lib/engines.mjs";
import { logLines, sleep } from "./lib/daemon.mjs";
const norm = (t) => ({ name: t.name, description: t.description, schema: t.inputSchema ?? t.parameters, ...(t._meta ? { _meta: t._meta } : {}) });
const hash = (v) => createHash("sha256").update(JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort()) : x))).digest("hex").slice(0, 12);
const short = (v, k) => (typeof v === "string" ? (v.length > 400 ? `${v.slice(0, 160)} [...] ${v.slice(-200)} (${v.length} characters)` : v) : k === "tools" || k === "dynamicTools" ? "(tools)" : Array.isArray(v) ? v.map(x => short(x)) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([n, x]) => [n, short(x, n)])) : v);
export const WANT = { channel: "ManageJob Notify QueueOutboundAttachment RemindDuoduo Skip ViewSessions", job: "ManageJob Notify RemindDuoduo ViewSessions", partition: "Notify ViewSessions" };
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES;
  const env = { ...install(d), ...bootstrap(d, Object.fromEntries(engines.map(e => ["p-" + e + (e === "grok" ? "-GATES" : ""), `runtime: ${e}\n${e === "pi" ? "model: stub/one\n" : ""}`]))), ALADUO_CADENCE_INTERVAL_MS: "1200" };
  await d.start(env); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  const pidOf = (e, want) => records(d, e).find(r => r.kind === "start" && want(r.v.env.ALADUO_CALLER_SESSION ?? ""))?.pid, seen = {};
  await Promise.all(engines.map(async e => { await spawnChannel(d, e); const a = await say(d, e, "hello"); d.expect(`${e} channel answered`, !!a?.payload); }));
  for (const e of engines) await say(d, "claude", `CALL:ManageJob:${JSON.stringify({ action: "create", id: "j-" + e, cron: "once", instruction: "work", model: e === "pi" ? "stub/one" : "stub-model", acceptance: "done", runtime: e })}`);
  d.step("ManageJob results", records(d, "claude").filter(r => r.kind === "call ManageJob").map(r => r.v));
  let n = 0; const all = await waitFor(async () => { if (n++ % 15 === 0) await say(d, "claude", "again " + n); return engines.every(e => { const t = tools(d, e); return Object.keys(t).length >= 3; }) && 1; }, 25000);
  if (!all) d.step("callers seen", Object.fromEntries(engines.map(e => [e, records(d, e).filter(r => r.kind === "start").map(r => r.v.env.ALADUO_CALLER_SESSION ?? null)])));
  for (const [caller, test] of [["channel", s => s.startsWith("scen:")], ["job", s => s.startsWith("job:")], ["partition", s => !/^(scen|job):/.test(s)]]) for (const e of engines) {
    const by = tools(d, e)[pidOf(e, test)] ?? {}, list = Object.values(by).flat().map(norm).sort((a, b) => (a.name < b.name ? -1 : 1));
    d.step(`${caller} ${e}: servers`, Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v.map(t => t.name).join(" ")])));
    d.expect(`${caller} ${e} is offered ${WANT[caller]}`, list.map(t => t.name).join(" ") === WANT[caller]);
    d.step(`${caller} ${e}: hashes`, Object.fromEntries(list.map(t => [t.name, `text ${hash(t.description)} schema ${hash(t.schema)} meta ${hash(t._meta ?? null)}`])));
    if (e === "claude" || e === "codex") d.step(`${caller} ${e}: tools`, list);
  }
  const inPartition = records(d, "grok").filter(r => r.kind === "gates spawn_subagent").map(r => r.v.decision); d.step("spawn_subagent in a partition", inPartition[0] ?? null); d.expect("grok may not start a subagent in a partition", inPartition[0] === "deny");
  // the same digest on both releases: every name, text, schema and _meta of claude, codex, grok and agy, pi's product name aside
  const digest = {}; for (const [caller, test] of [["channel", s => s.startsWith("scen:")], ["job", s => s.startsWith("job:")], ["partition", s => !/^(scen|job):/.test(s)]]) for (const e of ENGINES.slice(0, 4)) digest[caller + e] = JSON.parse(JSON.stringify(Object.values(tools(d, e)[pidOf(e, test)] ?? {}).flat().map(norm).sort((a, b) => (a.name < b.name ? -1 : 1))).replaceAll("the embedded Pi SDK", "Pi CLI"));
  d.step("digest of all tools", hash(digest)); d.expect("the tools are those of the other release", hash(digest) === "fbfc889e6222");
  // how a job and a partition are started, next to the channel session of scenario 31
  for (const [caller, test] of [["job", s => s.startsWith("job:")], ["partition", s => !/^(scen|job):/.test(s)]]) for (const e of engines) {
    const pid = pidOf(e, test), r = records(d, e).filter(x => x.pid === pid), s = r.find(x => x.kind === "start"); if (!s) continue;
    d.step(`${caller} ${e}: argv`, s.v.argv); d.step(`${caller} ${e}: cwd`, s.v.cwd);
    d.step(`${caller} ${e}: frames`, r.filter(x => x.kind === "in" || x.kind === "frame" || x.kind === "agent file").filter(x => e !== "pi" || x.kind === "frame").slice(0, 8).map(x => [x.kind, short(x.v)]));
  }
  d.step("caller of a partition", records(d, "codex").filter(r => r.kind === "start").map(r => r.v.env.ALADUO_CALLER_SESSION ?? null)); d.step("log", logLines(d));
}
