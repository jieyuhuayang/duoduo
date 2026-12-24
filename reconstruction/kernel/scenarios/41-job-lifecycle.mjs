// One job per way of ending, run by a scripted stand-in for Claude Code. The
// owner is a channel session: it creates the first job itself through ManageJob
// and gets the outcomes.
import { sleep } from "./lib/daemon.mjs";
import { brief, events, exists, job, list, read, state, stub, stubEnv, until } from "./lib/jobs.mjs";
export default async function (d) {
  const owner = "scen:owner", ch = "scen-owner", files = {
    "ok-every": ["@every 1w", "STUB_SAY=weekly", ""], "ok-notified": ["@every 1w", 'STUB_TOOL={"name":"Notify","arguments":{"target":"scen:owner","notify_content":"told you"}}END', ""],
    "fail-once": ["once", "STUB_CRASH", ""], "error-result": ["@every 1w", "STUB_FAIL", ""], "refused-void": ["once", "x", "", "void"], "refused-unknown": ["@every 1w", "x", "", "codx"], "no-owner": ["@every 1w", "STUB_CRASH", ""],
    "keep": ["keepalive", "STUB_SAY=kept", ""], "die": ["once", "STUB_DIE", ""],
  };
  await d.start(stubEnv); await sleep(400);
  const call = async (m, p) => { const r = await d.rpc("sock", m, p); if (r.error) d.step(`${m} refused`, r); return r; };
  await call("channel.spawn", { channel_kind: "scen", channel_id: ch, runtime: "claude", cwd_abs: d.work, session_key: owner });
  const say = (text, k) => call("channel.ingress", { session_key: owner, channel_id: ch, source_kind: "scen", text, idempotency_key: k, display_name: "Owner" });
  const starts = (id) => stub(d).filter(x => x.kind === "start" && x.caller?.startsWith(`job:${id}.`)), users = (key) => stub(d).filter(x => x.kind === "in" && x.v.type === "user" && x.caller?.startsWith(key)).map(x => typeof x.v.message.content === "string" ? x.v.message.content : x.v.message.content.map(b => b.text ?? "").join("\n"));

  // created by the tool: runs at once, the owner is not woken by the success
  const create = { action: "create", id: "made-by-tool", cron: "once", instruction: "STUB_SAY=first", model: "sonnet", acceptance: "it says so" };
  await say(`STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: create })}END please`, "k1");
  const answer = await until("the ManageJob answer", () => stub(d).find(x => x.kind === "tool result")); d.step("ManageJob create answers", answer.v);
  d.step("tools offered to the channel session", stub(d).find(x => x.kind === "tools")?.v.sort());
  await until("the job to be archived", () => state(d, "made-by-tool", "archive"));
  d.expect("a successful once job is archived", exists(d, ".aladuo/var/jobs/archive/made-by-tool.md")); d.step("job file", read(d, ".aladuo/var/jobs/archive/made-by-tool.md")); d.step("state after success", state(d, "made-by-tool", "archive"));
  await sleep(600); const before = users(owner).length; d.expect("a success gives the owner no turn", before === 1);
  await say("next", "k2"); await until("the owner's second turn", () => users(owner).length > 1);
  const second = users(owner)[1]; d.step("the owner's next turn carries the receipt", second); d.expect("receipt in the next turn", /made-by-tool/.test(second) && /stub reply first/.test(second));
  // refusals and reads: one call after another in a single turn
  const calls = { "duplicate id": { ...create, id: "made-by-tool-2", cron: "@every 1w" }, "duplicate id again": { ...create, id: "made-by-tool-2", cron: "@every 1w" }, "bad cron": { ...create, id: "x1", cron: "every tuesday" }, "bad duration": { ...create, id: "x2", cron: "@in soon" }, "huge duration": { ...create, id: "x3", cron: "@in 99999999999w" }, "slash in id": { ...create, id: "a/b" }, "no model": { ...create, id: "x4", model: undefined }, "no acceptance": { ...create, id: "x5", acceptance: "" }, "void runtime": { ...create, id: "x6", runtime: "void" }, "unknown runtime": { ...create, id: "x7", runtime: "codx" }, "stateless keepalive": { ...create, id: "x8", cron: "keepalive", stateless: true }, "cwd_rel outside": { ...create, id: "x9", cwd_rel: "../x" }, "cwd_rel missing": { ...create, id: "x10", cwd_rel: "nope" }, "bad effort": { ...create, id: "x11", effort: "huge" }, "override on codex": { ...create, id: "x12", runtime: "codex", prompt_mode: "override" }, "missing arguments": { action: "create", id: "x13" }, "read archived": { action: "read", id: "made-by-tool" }, "read unknown": { action: "read", id: "none" }, list: { action: "list" }, "archive action": { action: "archive", id: "made-by-tool-2" }, "calendar schedule": { ...create, id: "x14", cron: "0 0 1 1 *" } };
  const done0 = stub(d).filter(x => x.kind === "tool result").length; await say(Object.values(calls).map(a => `STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: a })}END`).join(" "), "k2b"); await until("every call", () => stub(d).filter(x => x.kind === "tool result").length >= done0 + Object.keys(calls).length);
  stub(d).filter(x => x.kind === "tool result").slice(done0).forEach((x, i) => d.step(`ManageJob: ${Object.keys(calls)[i]}`, x.v.result?.content?.map(c => c.text).join("\n") ?? x.v));
  // the others are written as files; a job.created signal starts the scan
  for (const [id, [cron, body, extra, runtime]] of Object.entries(files)) { job(d, id, cron, body, extra); const f = `${d.home}/.aladuo/var/jobs/active/${id}.md`, fs = await import("node:fs"); fs.writeFileSync(f, read(d, `.aladuo/var/jobs/active/${id}.md`).replace("cli:owner", id === "no-owner" ? "scen:nobody" : owner).replace("runtime: claude", `runtime: ${runtime ?? "claude"}`)); }
  await say(`STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: { ...create, id: "trigger", cron: "@every 1w" } })}END again`, "k3");
  await until("every job to end", () => Object.keys(files).every(id => { const s = state(d, id) ?? state(d, id, "archive"); return s && s.last_result !== "unknown"; }), 30000).catch(e => d.step("not finished", e.message));
  await sleep(1500);
  for (const id of Object.keys(files)) d.step(`${id} [${files[id][0]}]`, { where: list(d, ".aladuo/var/jobs/active").includes(`${id}.md`) ? "active" : "archive", state: state(d, id) ?? state(d, id, "archive"), "engine starts": starts(id).length });
  const st = (id) => state(d, id) ?? state(d, id, "archive");
  d.expect("a failed once job is archived", !!state(d, "fail-once", "archive")); d.expect("a refused job stays, uncounted", state(d, "refused-void")?.run_count === 0 && state(d, "refused-void")?.last_result === "failure");
  d.expect("refused jobs start no engine", !starts("refused-void").length && !starts("refused-unknown").length); d.expect("a keepalive job stays", !!state(d, "keep")); d.expect("a counted success", st("ok-every").run_count === 1 && st("ok-every").last_result === "success");
  const ev = events(d); for (const id of ["made-by-tool", ...Object.keys(files)]) d.step(`events of ${id}`, ev.filter(e => JSON.stringify(e).includes(id) && /^(job\.|route|agent\.error)/.test(e.type) && !(e.type === "job.spawn" && e.source.kind === "job")).map(brief).sort().join("\n"));
  // the session's own job.spawn is written only by a run that got a slot at once, so which jobs have two depends on the timing
  const spawns = (id, kind) => ev.filter(e => e.type === "job.spawn" && e.source?.kind === kind && e.payload.job_id === id).length, due = [...Object.keys(files), "trigger"], single = due.filter(id => !/^refused/.test(id) && !spawns(id, "job")); d.expect("the scanner writes one job.spawn per run", due.every(id => spawns(id, "cadence") === 1)); d.expect("of ten jobs due at once for six slots, some waited and have no second job.spawn", single.length >= 1);
  d.expect("a run that called Notify sends no completion", !ev.some(e => e.type === "route.deliver" && e.payload?.source_event_type === "job.complete" && JSON.stringify(e).includes("ok-notified")));
  d.step("Notify answered", stub(d).find(x => x.kind === "tool result" && x.caller?.startsWith("job:ok-notified"))?.v.result);
  const fails = users(owner).filter(t => /fail-once/.test(t)); d.expect("a failure gives the owner a turn", fails.length > 0); d.step("what the owner is told about the failure", (fails[0] ?? "").match(/<job-status event="job.fail" job_id="fail-once"[\s\S]*?<\/job-status>/)?.[0] ?? "(none)");
  d.step("owner turns that carry the receipt of made-by-tool", users(owner).filter(t => t.includes('event="job.complete" job_id="made-by-tool"')).length);
  d.step("which outcomes each owner turn carries", users(owner).map((t, i) => `turn ${i + 1}: ${[...t.matchAll(/<job-status event="job\.(\w+)" job_id="([\w-]+)"/g)].map(m => `${m[1]} ${m[2]}`).join(", ") || "none"}`).join("\n"));
  d.step("owner pointers left", list(d, ".aladuo/var/sessions").flatMap(s => list(d, `.aladuo/var/sessions/${s}/inbox`).map(f => `${f}: ${read(d, `.aladuo/var/sessions/${s}/inbox/${f}`)}`)).length);
  d.step("the job's own first message", users("job:made-by-tool.")[0]); d.step("tools in ok-notified", stub(d).find(x => x.kind === "tools" && x.caller?.startsWith("job:ok-notified"))?.v.sort());
  const init = stub(d).find(x => x.kind === "in" && x.caller?.startsWith("job:made-by-tool.") && x.v.type === "control_request"); d.step("argv of the job's engine", starts("made-by-tool")[0]?.v.argv.map(a => a.slice(0, 200))); d.step("hooks registered", init?.v.request?.hooks ?? null);
  // no owner in the file: first without a main session, then with one standing in
  const fs = await import("node:fs"), ownerless = async (id, k) => { job(d, id, "@every 1w", "STUB_CRASH"); const f = `${d.home}/.aladuo/var/jobs/active/${id}.md`; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace(/owner_session:.*\n/, "")); await say(`STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: { ...create, id: `trigger-${k}`, cron: "@every 1w" } })}END again`, k); await until(`${id} to fail`, () => state(d, id)?.last_result === "failure"); await sleep(1200); };
  const routes = (id) => events(d).filter(e => e.type === "route.deliver" && e.payload?.payload?.job_id === id);
  await ownerless("ownerless", "k4"); d.step("outcome of a job without owner, no main session", { "job.fail events": events(d).filter(e => e.type === "job.fail" && e.payload.job_id === "ownerless").length, deliveries: routes("ownerless").map(brief), log: fs.readFileSync(d.log, "utf8").split("\n").filter(l => /undeliverable|outcome delivery/.test(l)).map(l => l.replace(/^\S+ /, "")) }); d.expect("no owner and no main session: recorded, delivered to nobody", routes("ownerless").length === 0);
  const main = "scen:main"; await call("channel.spawn", { channel_kind: "scen", channel_id: "scen-main", runtime: "claude", cwd_abs: d.work, session_key: main }); await call("session.set_alias", { session_key: main, display_name: "main" });
  await ownerless("ownerless-2", "k5"); d.step("outcome of a job without owner, main session set", routes("ownerless-2").map(brief)); await until("the main session's turn", () => users(main).some(t => /ownerless-2/.test(t))).catch(() => {}); d.step("what the main session is told", users(main).find(t => /ownerless-2/.test(t))?.match(/<job-status[\s\S]*?<\/job-status>/)?.[0] ?? "nothing");
  d.expect("the main session stands in and is marked so", routes("ownerless-2").length === 1 && routes("ownerless-2")[0].session_key === main && routes("ownerless-2")[0].payload.payload.stand_in_for_owner === null);
  // a reminder: set by the owner, fired by the next scan, gone afterwards
  const n0 = users(owner).length, wakes = (w) => list(d, `.aladuo/var/jobs/${w}`).filter(f => /^wake/.test(f)).map(f => f.replace(/wake[-_][\w-]+?(?=\.)/, "wake-<id>")).sort(); await say(`STUB_TOOL=${JSON.stringify({ name: "RemindDuoduo", arguments: { when: "@in 1s", context: "LOOK-AGAIN" } })}END`, "k6"); await until("the reminder", () => wakes("active").length > 0); d.step("reminder files while it waits", wakes("active")); await sleep(1500);
  await say(`STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: { ...create, id: "trigger-k7", cron: "@every 1w" } })}END`, "k7"); await until("the reminder's turn", () => users(owner).slice(n0 + 1).some(t => /<self-wake|LOOK-AGAIN/.test(t) && !/STUB_TOOL/.test(t))).catch(() => {}); await sleep(500);
  d.step("the reminder's event", events(d).filter(e => e.payload?.source_event_type === "self-wake").map(brief).join("\n").replace(/wake[-_][\w-]{6,}/g, "wake-<id>")); d.step("the turn it starts", (users(owner).slice(n0 + 1).find(t => /LOOK-AGAIN/.test(t)) ?? "none").replace(/wake[-_][\w-]{6,}/g, "wake-<id>")); d.expect("a due reminder is delivered once and archived", events(d).filter(e => e.payload?.source_event_type === "self-wake").length === 1 && wakes("active").length === 0 && wakes("archive").length > 0);
}
