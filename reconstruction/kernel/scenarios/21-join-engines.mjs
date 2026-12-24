// A person's message during a turn that a notification started, on codex, grok,
// agy and pi (stubs of stubs/engines.cjs, protocol only): does it join, what is sent,
// which event the answer belongs to. The Claude side is in 21-join-turn.
import { config, install, outbox, records, say, spawnChannel, waitFor } from "./lib/engines.mjs";
import { Watch } from "./lib/claude-turns.mjs";
import { sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const isNew = d.kind === "new", engines = isNew ? ["codex", "grok", "agy", "pi"] : ["codex", "grok", "agy"], later = {}, checks = []; await d.start(install(d)); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  await Promise.all(engines.map(async e => {
    const sk = "scen:" + e; await spawnChannel(d, e); await say(d, e, "hello"); await sleep(300); const w = await new Watch(d, { session_key: sk }).open();
    const n = records(d, e).length, seen = new Set(outbox(d, sk).map(x => x.id)); const fresh = () => outbox(d, sk).filter(x => !seen.has(x.id));
    await d.rpc("sock", "session.notify", { target: sk, message: "job is done WAIT CALL:ViewSessions:{}", source: "scenario" });
    const sent = () => records(d, e).slice(n).filter(x => x.kind !== "out" && (x.v?.type === "run" || x.v?.type === "steer" || /turn\/(start|steer)|session\/prompt|interject/.test(x.v?.method ?? "")));
    await waitFor(() => sent().length >= 1); await sleep(250); const r = await say(d, e, "what now?", { wait: false }), id = r.result.event_id;
    await waitFor(() => fresh().some(x => x.in_reply_to_event_id === id)); await sleep(500);
    const own = x => x === id ? "the person's message" : "the notification"; later[e] = { sent: sent().map(x => x.v.method ?? x.v.type), replies: fresh().map(x => own(x.in_reply_to_event_id)), input_taken: w.list("session.input_taken").map(p => ({ events: p.event_ids.map(own), anchor: own(p.anchor_event_id) })) }; w.close();
    if (isNew) checks.push([`${e}: the person's message joins the system turn, which answers it once`, later[e].replies.join() === "the person's message" && later[e].input_taken.length === 1 && later[e].input_taken[0].anchor === "the person's message"]);
    else checks.push([`${e}: v0.9.1 gives the message its own turn`, later[e].replies.length === 2]);
  }));
  for (const [k, v] of Object.entries(later).sort()) d.step(k, v); for (const [l, ok] of checks.sort()) d.expect(l, ok);
}
