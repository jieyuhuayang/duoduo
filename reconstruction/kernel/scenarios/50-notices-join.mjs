// v0.10.1 changed when a waiting notification reaches the model and when Skip
// counts. Each check names the release it holds for, so the scenario runs on both.
import { Stub, until, sleep } from "./lib/claude-turns.mjs";
export default async function (d) {
  const later = d.kind === "new" && d.version !== "0.10.0", s = new Stub(d); await s.start();
  const ups = ch => s.runs().filter(r => r.rows[0].env.ALADUO_CALLER_SESSION === ch.session_key).flatMap(r => r.rows), joins = ch => ups(ch).filter(r => r.ev === "joined").map(r => r.text);
  const turns = ch => ups(ch).filter(r => r.ev === "in" && r.frame.type === "user").length, idle = async ch => { await until(`${ch.session_key} to fall idle`, () => s.pending(ch) === 0 && ups(ch).filter(r => r.ev === "result").length >= turns(ch)); await sleep(500); };
  const report = {}, part = async (name, f) => { const ch = await s.spawn(name); const [what, ok] = await f(ch, name); report[name] = [what, ok, { joined: joins(ch), turns: turns(ch), replies: s.outbox(ch).map(o => o.payload.text) }]; };
  await Promise.all([
    // a notification alone, in a turn a person started
    part("alone", async (ch, n) => { await s.say(ch, `one DO(wait ${n}; batch; echo)`); await s.step("wait", n); await s.notify(ch, "fyi"); await sleep(500); s.go(n); await idle(ch); return [later ? "a notification alone joins a person's turn" : "up to v0.10.0 a notification waits for its own turn", later ? joins(ch).length === 1 && joins(ch)[0].includes("fyi") && turns(ch) === 1 : joins(ch).length === 0 && turns(ch) === 2]; }),
    // a notification alone, in a turn another notification started
    part("system", async (ch, n) => { await s.say(ch, "hi"); await idle(ch); await s.notify(ch, `job is done DO(wait ${n}; batch; echo)`); await s.step("wait", n); await s.notify(ch, "fyi"); await sleep(500); s.go(n); await idle(ch); return [later ? "a notification joins a turn a notification started" : "up to v0.10.0 it does not", later ? joins(ch).length === 1 && turns(ch) === 2 : joins(ch).length === 0 && turns(ch) === 3]; }),
    // four notifications nobody could deliver during the turn
    part("batch", async (ch, n) => { await s.say(ch, `one DO(wait ${n}; text A)`); await s.step("wait", n); for (let i = 1; i <= 4; i++) await s.notify(ch, `note ${i}`); await sleep(500); s.go(n); await idle(ch); return [later ? "four waiting notifications make one turn" : "up to v0.10.0 each waiting notification has a turn of its own", turns(ch) === (later ? 2 : 5)]; }),
    // seven of them: more than the five events one batch of messages holds
    part("seven", async (ch, n) => { await s.say(ch, `one DO(wait ${n}; text A)`); await s.step("wait", n); for (let i = 1; i <= 7; i++) await s.notify(ch, `note ${i}`); await sleep(700); s.go(n); await idle(ch); return [later ? "seven waiting notifications make one turn" : "up to v0.10.0 seven waiting notifications make seven turns", turns(ch) === (later ? 2 : 8)]; }),
    // a notification that arrives after a person's message
    part("tail", async (ch, n) => { await s.say(ch, `one DO(wait ${n}; batch; echo)`); await s.step("wait", n); await s.say(ch, "two"); await s.notify(ch, "note after"); await sleep(500); s.go(n); await idle(ch); const all = joins(ch).join("\n"); return [later ? "a notification behind the last message joins with it" : "up to v0.10.0 it is left for its own turn", later ? all.includes("two") && all.includes("note after") && turns(ch) === 1 : all.includes("two") && !all.includes("note after") && turns(ch) === 2]; }),
    // Skip while a person's message has not been read
    part("skip", async (ch, n) => { await s.say(ch, `one DO(wait ${n}; skip; text unreachable)`); await s.step("wait", n); await s.say(ch, "are you there DO(text answered)"); await sleep(500); s.go(n); await until("the skip", () => ups(ch).some(r => r.ev === "result")); await idle(ch); const denied = ups(ch).filter(r => r.ev === "skip-denied").length; return [d.version === "0.10.0" ? "v0.10.0 refuses Skip" : "Skip counts at once and the unread message starts the next turn", d.version !== "0.10.0" ? denied === 0 && turns(ch) === 2 && s.outbox(ch).some(o => o.payload.text === "answered") : denied === 1]; }),
  ]);
  for (const k of Object.keys(report).sort()) { d.step(k, report[k][2]); d.expect(report[k][0], report[k][1]); }
}
