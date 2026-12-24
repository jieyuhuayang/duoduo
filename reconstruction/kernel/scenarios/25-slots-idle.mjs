// One channel slot and a short idle time: who waits, when the slot and the
// engine process are given back, and that the conversation is resumed.
import { Stub, Watch, until, sleep } from "./lib/claude-turns.mjs";
export default async function (d) {
  const s = new Stub(d); await s.start({ ALADUO_SESSION_MAX_CONCURRENT_CHANNEL: "1", ALADUO_SESSION_IDLE_MS: "1500" }); const a = await s.spawn("a"), b = await s.spawn("b"), c = await s.spawn("c");
  const ups = ch => s.runs().filter(r => r.rows[0].env.ALADUO_CALLER_SESSION === ch.session_key), ends = ch => ups(ch).map(r => r.rows.filter(x => ["SIGTERM", "stdin closed", "eof"].includes(x.ev)).map(x => x.ev)), resumed = ch => ups(ch).map(r => r.rows[0].argv.some(x => x.startsWith("--resume")));
  const w = await new Watch(d, b).open(); // b keeps a subscriber
  const status = async (label) => { const r = await d.rpc("sock", "system.status"); d.step(label, (r.result.sessions ?? []).filter(x => /^scen:/.test(x.session_key ?? x.key)).map(x => `${x.session_key ?? x.key} ${x.status}`).sort()); };
  await s.say(a, "one DO(wait a; batch; echo)"); await s.step("wait", "a"); await s.say(b, "two DO(text B)"); await s.say(c, "three DO(text C)"); await sleep(800);
  d.expect("the only slot is taken: b and c have no engine process", ups(b).length === 0 && ups(c).length === 0); await status("while a runs");
  await s.say(a, "joins although others queue"); await sleep(300); s.go("a"); await until("replies of b and c", () => s.outbox(b).length === 1 && s.outbox(c).length === 1);
  d.expect("a's own message joined without a slot of its own", s.outbox(a).length === 1 && /joins although/.test(s.outbox(a)[0].payload.text)); const at = ch => ups(ch)[0].rows[0].at; d.expect("the queue is served in order", at(b) < at(c)); d.expect("a's idle process kept running while b and c ran", ends(a)[0].length === 0); await sleep(150); await status("all idle");
  await until("idle processes to end", () => [a, b, c].every(ch => ends(ch)[0].length > 0), 6000); d.step("how the idle processes ended", { a: ends(a), b: ends(b), c: ends(c) }); const last = ch => ups(ch)[0].rows.filter(x => x.ev === "result").at(-1).at, end = ch => ups(ch)[0].rows.find(x => x.ev === "stdin closed").at; d.expect("each ended 1.5 s after its last turn", [a, b, c].every(ch => end(ch) - last(ch) > 1300 && end(ch) - last(ch) < 3000)); await sleep(200); await status("after the idle time");
  await s.say(a, "back DO(text again)"); await s.say(b, "back DO(text again)"); await until("replies after idling", () => s.outbox(a).length === 2 && s.outbox(b).length === 2); d.step("resumed", { a: resumed(a), b: resumed(b) }); d.expect("the next message resumes the same conversation", resumed(a)[1] && resumed(b)[1]); w.close();
}
