// What reaches a job while it runs: a notification, an interrupt with an unread
// notification, an archive, a reschedule. Then a keepalive job woken by a
// notification, and a run cut off by a stopped daemon.
import { sleep } from "./lib/daemon.mjs";
import { brief, events, exists, job, list, put, state, stub, stubEnv, until } from "./lib/jobs.mjs";
export default async function (d) {
  const owner = "scen:owner", ch = "scen-owner", fs = await import("node:fs");
  const make = (id, cron, body) => { job(d, id, cron, body); const f = `${d.home}/.aladuo/var/jobs/active/${id}.md`; fs.writeFileSync(f, fs.readFileSync(f, "utf8").replace("cli:owner", owner)); };
  make("busy", "@every 1w", "STUB_WORK=2500"); make("hung", "once", "STUB_HANG"); make("hung-weekly", "@every 1w", "STUB_HANG"); make("stalled", "once", "STUB_STALL"); make("archived-midrun", "@every 1w", "STUB_WORK=2500"); make("keep", "keepalive", "STUB_SAY=kept"); make("later", "@every 1w", "STUB_SAY=later");
  await d.start(stubEnv);
  const call = async (label, m, p) => { const r = await d.rpc("sock", m, p); if (label) d.step(label, r); return r; };
  await call(null, "channel.spawn", { channel_kind: "scen", channel_id: ch, runtime: "claude", cwd_abs: d.work, session_key: owner });
  await call(null, "channel.ingress", { session_key: owner, channel_id: ch, source_kind: "scen", text: "hi", idempotency_key: "k1", display_name: "Owner" });
  const mine = (id) => stub(d).filter(x => x.caller?.startsWith(`job:${id}.`)), text = (x) => typeof x.v.message.content === "string" ? x.v.message.content : x.v.message.content.map(b => b.text ?? "").join("\n"), users = (id) => mine(id).filter(x => x.kind === "in" && x.v.type === "user").map(text), ownerTurns = () => stub(d).filter(x => x.caller === owner && x.kind === "in" && x.v.type === "user").map(text);
  await until("the engines", () => ["busy", "hung", "hung-weekly", "stalled", "archived-midrun", "keep", "later"].every(id => users(id).length)); await sleep(600);
  const jobs = (await d.result("sock", "job.list", {})).jobs, key = (id) => jobs.find(j => j.id === id).session_key;
  // into running jobs
  d.step("notify the running job", (await call(null, "session.notify", { target: key("busy"), message: "NOTE-ONE", caller_session: owner })).result?.ok);
  await call(null, "session.notify", { target: key("hung"), message: "NOTE-TWO", caller_session: owner });
  await call("job.archive of a running job", "job.archive", { id: "archived-midrun" });
  await until("the busy job to settle", () => state(d, "busy")?.last_result === "success" && !mine("busy").some(x => x.kind === "in" && /NOTE-ONE/.test(JSON.stringify(x.v)) && Date.now() - x.at < 800)); await sleep(1200);
  const hook = mine("busy").find(x => x.kind === "hook answer" && /NOTE-ONE/.test(JSON.stringify(x.v)));
  d.step("how the notification reached the running job", { "through the hook of the running turn": !!hook, "engine starts": mine("busy").filter(x => x.kind === "start").length, "user turns": users("busy").length, "turn holding the note": users("busy").findIndex(t => /NOTE-ONE/.test(t)) + 1, runs: events(d).filter(e => e.type === "job.spawn" && e.source?.kind === "cadence" && e.payload.job_id === "busy").length });
  if (d.kind === "new") d.expect("the note joins the running turn", !!hook && users("busy").length === 1); if (hook) d.step("what the hook answers", hook.v.response);
  d.expect("a job archived while it runs still ends and reports", events(d).some(e => e.type === "job.complete" && e.payload.job_id === "archived-midrun"));
  d.step("the job archived while it ran", { state: state(d, "archived-midrun", "archive"), "session directory left": list(d, ".aladuo/var/sessions").length, outcome: events(d).filter(e => /^job\.(complete|fail)$/.test(e.type) && e.payload.job_id === "archived-midrun").map(brief) });
  // interrupts
  await call("job.interrupt without a reason", "job.interrupt", { id: "hung" }); await call("job.interrupt once job", "job.interrupt", { id: "hung", reason: "wrong plan" }); await call("job.interrupt weekly job", "job.interrupt", { id: "hung-weekly", reason: "wrong plan" }); await call("job.interrupt before the turn started", "job.interrupt", { id: "stalled", reason: "wrong plan" }); await call("job.interrupt idle job", "job.interrupt", { id: "later", reason: "no" }); await call("job.interrupt unknown job", "job.interrupt", { id: "nope", reason: "no" });
  await until("the interrupted jobs to settle", () => (state(d, "hung", "archive") ?? state(d, "hung"))?.last_result === "failure" && state(d, "hung-weekly")?.last_result === "failure").catch(e => d.step("not settled", e.message)); await sleep(2500);
  d.step("interrupted once job", { where: exists(d, ".aladuo/var/jobs/archive/hung.md") ? "archive" : "active", state: state(d, "hung", "archive") ?? state(d, "hung"), "engine starts": mine("hung").filter(x => x.kind === "start").length });
  d.step("once job interrupted before its turn started", { where: exists(d, ".aladuo/var/jobs/archive/stalled.md") ? "archive" : "active", state: state(d, "stalled") });
  d.step("interrupted weekly job", { state: state(d, "hung-weekly"), "engine starts": mine("hung-weekly").filter(x => x.kind === "start").length });
  if (d.kind === "new") d.expect("an interrupted once job stays stopped despite an unread note", exists(d, ".aladuo/var/jobs/archive/hung.md") && mine("hung").filter(x => x.kind === "start").length === 1);
  d.step("events about the interrupted jobs", events(d).filter(e => /^(job\.(complete|fail)|route)/.test(e.type) && /hung/.test(JSON.stringify(e))).map(brief).sort().join("\n"));
  d.step("owner turns that mention the interrupted job", ownerTurns().filter(t => /hung/.test(t)).join("\n----\n"));
  d.expect("an interrupted weekly job stays active and failed, not run again at once", state(d, "hung-weekly")?.last_error === "cancelled" && mine("hung-weekly").filter(x => x.kind === "start").length === 1);
  // reschedule and keepalive
  await call("reschedule in 1s", "job.reschedule", { id: "later", when: "@in 1s" }); d.step("state after reschedule", state(d, "later")); await call("reschedule bad", "job.reschedule", { id: "later", when: "tomorrow" }); await call("reschedule archived", "job.reschedule", { id: "hung", when: "@in 1s" });
  const before = users("keep").length; await call(null, "session.notify", { target: key("keep"), message: "NOTE-THREE", source: "cron" }); await until("keepalive turn", () => users("keep").length > before); await until("keepalive settled", () => state(d, "keep")?.run_count === 2).catch(() => {}); 
  const st = mine("keep").filter(x => x.kind === "start"); d.step("keepalive after the notification", { state: state(d, "keep"), "engine starts": st.length, resumed: st.at(-1)?.v.argv.some(a => /^--resume/.test(a)), "job.spawn from the scanner": events(d).filter(e => e.type === "job.spawn" && e.source?.kind === "cadence" && e.payload.job_id === "keep").length }); d.step("the message it got", users("keep").at(-1));
  d.expect("the idle keepalive job is resumed by the notification, without the scanner", state(d, "keep")?.run_count === 2 && !!st.at(-1)?.v.argv.some(a => /^--resume/.test(a)) && events(d).filter(e => e.type === "job.spawn" && e.source?.kind === "cadence" && e.payload.job_id === "keep").length === 1);
  // a stopped daemon cuts two runs off; the next start decides what runs again
  await d.stop(); make("cut-once", "once", "STUB_HANG"); make("cut-weekly", "@every 1w", "STUB_HANG"); make("dies", "once", "STUB_DIE"); make("slow", "@every 1w", "STUB_SLOW=2500"); make("hung-ext", "once", "STUB_HANG"); await d.start(stubEnv);
  await until("both runs", () => ["cut-once", "cut-weekly"].every(id => state(d, id)?.last_run_started_at) && state(d, "dies")?.last_result === "failure");
  // a run without any tool call has no batch end to join; a note sent from outside a session has nobody to go back to
  await until("the slow and the hung job", () => ["slow", "hung-ext"].every(id => users(id).length)); await sleep(400); const now = (await d.result("sock", "job.list", {})).jobs, sk = (id) => now.find(j => j.id === id).session_key; await call(null, "session.notify", { target: sk("slow"), message: "NOTE-SLOW", caller_session: owner }); await call(null, "session.notify", { target: sk("hung-ext"), message: "NOTE-EXT", source: "cron" }); await sleep(300); await call("job.interrupt with a note from outside", "job.interrupt", { id: "hung-ext", reason: "wrong plan" });
  await until("the slow job's note", () => users("slow").some(t => /NOTE-SLOW/.test(t)), 9000).catch(() => {}); await sleep(3200);
  d.step("a note to a run without tool calls", { "engine starts": mine("slow").filter(x => x.kind === "start").length, "user turns": users("slow").length, "turn holding the note": users("slow").findIndex(t => /NOTE-SLOW/.test(t)) + 1, "hook answers": mine("slow").filter(x => x.kind === "hook answer").length, state: state(d, "slow"), "completions": events(d).filter(e => e.type === "job.complete" && e.payload.job_id === "slow").length });
  d.expect("the note is handled without waiting for the next scheduled run", users("slow").findIndex(t => /NOTE-SLOW/.test(t)) === 1);
  const ext = events(d).filter(e => e.type === "route.deliver" && /NOTE-EXT/.test(JSON.stringify(e.payload))); d.step("deliveries that hold the note from outside", ext.map(brief).join("\n")); if (d.kind === "new") d.expect("a note from outside a session is not returned", ext.length === 1 && exists(d, ".aladuo/var/jobs/archive/hung-ext.md"));
  await d.stop(); const where = (id) => ({ where: exists(d, `.aladuo/var/jobs/archive/${id}.md`) ? "archive" : "active", state: state(d, id, "archive") ?? state(d, id), "engine starts": mine(id).filter(x => x.kind === "start").length });
  d.step("once job after the stop", where("cut-once")); d.step("weekly job after the stop", where("cut-weekly")); await d.start(stubEnv); await sleep(2500); d.step("once job after the next start", where("cut-once")); d.step("weekly job after the next start", where("cut-weekly")); d.step("a claimed run that never started is claimed again", where("stalled")); d.expect("the stalled once job starts again after a restart", where("stalled")["engine starts"] >= 2); d.expect("a failed start waits out the backoff", where("dies")["engine starts"] === 1); d.step("outcome events of the cut runs", events(d).filter(e => /^(job\.(complete|fail)|route)/.test(e.type) && /cut-/.test(JSON.stringify(e))).map(brief).sort().join("\n"));
  d.expect("a once job that had begun is archived by the stop, the weekly one waits for its next time", where("cut-once").where === "archive" && where("cut-weekly").where === "active" && where("cut-weekly")["engine starts"] === 1);
  await call("job.interrupt of a job that has not run in this daemon", "job.interrupt", { id: "later", reason: "no" });
}
