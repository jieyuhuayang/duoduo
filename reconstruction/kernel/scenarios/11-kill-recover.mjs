// SIGKILL with work in every stage, then a restart on the same directory: a
// message whose turn was running, a message waiting behind it in the inbox, a message that
// was already answered and whose pointer is back, an event that reached the log but not the inbox (built by hand),
// and a restart-reason file with a wake target. Which of them run again?
import fs from "node:fs"; import path from "node:path"; import { randomUUID } from "node:crypto";
import { call, stubClaude, stubLog, userTexts } from "./lib/gateway.mjs";
import { events, outbox, readText, sessionDir, sleep, waitFor } from "./lib/state.mjs";
export default async function (d) {
  const env = stubClaude(d), v = path.join(d.home, ".aladuo/var"); await d.start(env); await sleep(700);
  const say = (sk, ch, text, k) => call(d, "channel.ingress", { session_key: sk, channel_id: ch, source_kind: "scen", text, idempotency_key: k }, `channel.ingress ${sk}: ${text}`);
  for (const [sk, ch] of [["scen:done", "c-done"], ["scen:hang", "c-hang"], ["scen:lost", "c-lost"]]) await call(d, "channel.spawn", { channel_kind: "scen", channel_id: ch, runtime: "claude", cwd_abs: d.work, session_key: sk }, null);
  await call(d, "channel.spawn", { channel_kind: "scen", channel_id: "c-void", runtime: "void", cwd_abs: d.work, session_key: "scen:void" }, null);
  await say("scen:done", "c-done", "first answered", "d1");
  d.expect("the first message was answered", await waitFor(() => outbox(d).some(r => /first answered/.test(r.payload.text))));
  await say("scen:hang", "c-hang", "HANG one", "h1");
  d.expect("the engine received the hanging message", await waitFor(() => userTexts(d).some(t => /HANG one/.test(t))));
  // a slash command never joins a running turn, so it waits behind it
  await call(d, "session.compact", { target: "scen:hang" }); await sleep(400);
  d.fileStep("session files of scen:hang before the kill", Object.fromEntries(Object.entries(d.files(".aladuo/var/sessions", /(pending|item\.json)$/)).filter(([k]) => k.includes(path.basename(sessionDir(d, "scen:hang")))).map(([k, v]) => [k.replace(/T\d\d-\d\d-\d\d-\d{3}Z/, "T<time>"), v])));
  d.step("the engine's session id is in state.json while its first turn runs", /"sdk_session_id"/.test(readText(path.join(sessionDir(d, "scen:hang"), "state.json"))));
  const n0 = events(d).length;
  await d.crash();
  // state an earlier crash could have left: appended (and the key claimed), no inbox pointer
  const id = "evt_" + randomUUID(), ts = new Date().toISOString(), row = JSON.stringify({ type: "channel.message", source: { kind: "scen", name: "c-lost", channel_id: "c-lost" }, session_key: "scen:lost", payload: { text: "lost between log and inbox" }, dedup: { source_id: "l1" }, routing_hint: { target: "session" }, id, ts }) + "\n";
  fs.appendFileSync(path.join(v, "events", ts.slice(0, 10) + ".jsonl"), row); fs.appendFileSync(path.join(v, "registry/dedup.jsonl"), JSON.stringify({ key: "scen:l1", ts, event_id: id }) + "\n");
  // the state a crash leaves between "reply written" and "mailbox item removed": the pointer of an answered event is back
  const answered = events(d).find(e => /first answered/.test(e.payload?.text ?? "") && e.type === "channel.message").id, inbox = path.join(sessionDir(d, "scen:done"), "inbox"); fs.mkdirSync(inbox, { recursive: true });
  fs.writeFileSync(path.join(inbox, ts.replace(/[:.]/g, "-") + "_0000000000000001.pending"), `- [ ] @evt(${answered})\n`);
  // and one unreadable log line, as a torn write leaves it
  fs.appendFileSync(path.join(v, "events", ts.slice(0, 10) + ".jsonl"), "{\"type\":\"channel.mess");
  fs.writeFileSync(path.join(v, "daemon-restart-reason.json"), JSON.stringify({ reason: "  scenario restart  ", requested_at: "2020-01-01T00:00:00.000Z", requested_by_agent: false, wake_targets: ["scen:void", "no-such-session"] }));
  fs.rmSync(path.join(d.home, "stub.log")); await d.start(env);
  d.expect("the interrupted message runs again after the restart", await waitFor(() => userTexts(d).some(t => /HANG one/.test(t)))); await sleep(1200);
  const texts = userTexts(d); d.step("user messages the engine received after the restart", texts);
  d.expect("the answered message does not run again, although its pointer was put back", !texts.some(t => /first answered/.test(t))); d.expect("and that pointer is cleared", !Object.keys(d.files(".aladuo/var/sessions")).some(k => k.includes(path.basename(sessionDir(d, "scen:done"))) && /(pending|item\.json)$/.test(k)));
  d.expect("the event without an inbox pointer does not run", !texts.some(t => /lost between/.test(t)));
  const again = await say("scen:lost", "c-lost", "lost between log and inbox", "l1"); await sleep(500);
  d.expect("resending it with its key returns the old id", again.result?.event_id === id);
  d.expect("and still runs nothing", !userTexts(d).some(t => /lost between/.test(t)));
  d.step("engine starts after the restart (resume id)", stubLog(d).filter(x => x.kind === "start").map(x => ({ session: x.v.caller, resume: x.v.resume })));
  d.expect("the restart-reason file is gone", !fs.existsSync(path.join(v, "daemon-restart-reason.json")));
  d.expect("the void wake target got the reason in its outbox", outbox(d).some(r => r.session_key === "scen:void" && /scenario restart/.test(r.payload.text)));
  d.step("events written after the restart", events2(v).slice(n0).map(e => `${e.type} ${e.source?.kind}/${e.source?.name ?? ""} ${e.session_key ?? ""}`));
  // the event that landed behind the torn line: whole by its index row, invisible to a reader of whole lines
  const rows = readText(path.join(v, "events/index/by_id.jsonl")).trim().split("\n").map(l => JSON.parse(l)), cut = (r) => fs.readFileSync(path.join(v, "events", r.partition)).subarray(r.byte_offset, r.byte_offset + r.byte_len), torn = events2(v).find(e => e.type === "(unreadable line)"), behind = rows.at(n0);
  d.expect("the next event is appended to the torn line, and its index row still cuts it out", !!torn && JSON.parse(cut(behind)).id === behind.event_id && fs.readFileSync(path.join(v, "events", behind.partition))[behind.byte_offset - 1] !== 10);
  await say("scen:done", "c-done", "after the restart", "d2"); await waitFor(() => userTexts(d).some(t => /after the restart/.test(t))); await sleep(300);
  d.step("first turn of an old session after the restart", userTexts(d).filter(t => /after the restart/.test(t)));
  d.step("state.json of scen:lost has a sdk session", /sdk_session_id/.test(readText(path.join(sessionDir(d, "scen:lost"), "state.json")) ?? ""));
}
const events2 = (v) => fs.readdirSync(path.join(v, "events")).filter(f => f.endsWith(".jsonl")).sort().flatMap(f => fs.readFileSync(path.join(v, "events", f), "utf8").split("\n").flatMap(l => { try { return [JSON.parse(l)]; } catch { return l ? [{ type: "(unreadable line)", source: {}, session_key: l.slice(0, 80) }] : []; } }));
