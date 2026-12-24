// SIGTERM while turns are running, then a start on the same HOME with a restart
// reason: what the interrupted sessions, and those that were idle, are told.
import fs from "node:fs";
import path from "node:path";
import { Stub, until, sleep, textOf } from "./lib/claude-turns.mjs";
export default async function (d) {
  const s = new Stub(d), report = {}, evs = {}; await s.start();
  const ups = ch => s.runs().filter(r => r.rows[0].env.ALADUO_CALLER_SESSION === ch.session_key), users = ch => ups(ch).flatMap(r => r.rows).filter(r => r.ev === "in" && r.frame.type === "user").map(r => textOf(r.frame));
  const say = async (ch, label, t) => { const r = await s.say(ch, t); evs[r.event_id] = label; }, chans = {}; for (const n of ["busy", "idle", "queued", "wake"]) chans[n] = await s.spawn(n); const { busy, idle, queued, wake } = chans;
  await say(idle, "zero", "hi"); await say(wake, "zero", "hi"); await say(busy, "zero", "hi"); await say(queued, "zero", "hi"); for (const c of Object.values(chans)) await until("first reply", () => s.outbox(c).length === 1);
  await say(busy, "first", "work DO(wait never)"); await say(queued, "first", "work DO(wait never)"); await until("two running turns", () => s.rows("step").filter(x => x.arg === "never").length === 2); await say(queued, "second", "late message DO(text late)"); await sleep(400);
  d.step("stop", (await d.stop())?.code ?? "signal"); await sleep(200);
  d.expect("the interrupted text is kept, the waiting message stays queued", s.state(busy).pending_interrupted_context === "work DO(wait never)" && s.pending(queued) === 1 && s.pending(busy) === 0);
  for (const [n, c] of Object.entries(chans)) d.step(`${n}: after SIGTERM`, (({ pending_interrupted_context, last_error }) => ({ pending_interrupted_context, last_error, pending: s.pending(c) }))(s.state(c)));
  const before = Object.fromEntries(Object.entries(chans).map(([n, c]) => [n, users(c).length]));
  fs.writeFileSync(path.join(d.home, ".aladuo/var/daemon-restart-reason.json"), JSON.stringify({ reason: "new configuration", requested_at: new Date().toISOString(), requested_by_agent: false, wake_targets: [wake.session_key] }));
  await s.start(); d.expect("the reason file is consumed", !fs.existsSync(path.join(d.home, ".aladuo/var/daemon-restart-reason.json")));
  await until("the woken session's turn", () => users(wake).length > before.wake); await until("the waiting message's turn", () => users(queued).length > before.queued); await sleep(700);
  for (const [n, c] of Object.entries(chans)) d.step(`${n}: turns started by the new daemon on its own`, users(c).slice(before[n]));
  d.expect("on its own the new daemon runs only the waiting message and the wake target", users(busy).length === before.busy && users(idle).length === before.idle); d.expect("the interrupted text comes back once", users(queued).slice(before.queued).filter(t => t.includes("<interrupted-context>")).length === 1);
  for (const [n, c] of Object.entries(chans)) { const k = users(c).length; await say(c, "after", "and now? DO(text now)"); await until("the next turn", () => users(c).length > k); d.step(`${n}: next message`, users(c).at(-1)); const at = users(c).slice(before[n]).filter(t => t.includes("new daemon process")).length; d.expect(`${n}: told of the restart exactly once`, at === 1); }
  d.step("processes", Object.fromEntries(Object.entries(chans).map(([n, c]) => [n, ups(c).map(r => r.rows[0].argv.some(a => a.startsWith("--resume")) ? "resumed" : "new")])));
  d.step("errors in the event log", s.events().filter(e => e.type === "agent.error").map(e => e.payload));
}
