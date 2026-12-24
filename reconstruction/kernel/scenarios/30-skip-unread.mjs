// The model calls Skip while a person's message has just joined the turn: is
// the call refused, is the message answered, and does a second call count.
import { ENGINES, config, install, outbox, records, say, spawnChannel } from "./lib/engines.mjs";
import { sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES, later = {}; await d.start(install(d)); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  await Promise.all(engines.map(async e => {
    await spawnChannel(d, e); await say(d, e, "hello"); const sk = "scen:" + e;
    for (const [label, text] of [["one Skip", `WAIT CALL:Skip:{"reason":"r"}`], ["two Skips", `WAIT CALL:Skip:{"reason":"r"} CALL:Skip:{"reason":"again"}`]]) {
      const n = records(d, e).length, o = new Set(outbox(d, sk).map(x => x.id)); await say(d, e, text, { wait: false }); await sleep(350); await say(d, e, "are you there", { wait: false }); await sleep(2200);
      const r = records(d, e).slice(n); later[`${e}: ${label}`] = { skip_answers: r.filter(x => x.kind === "call Skip").map(x => JSON.stringify(x.v)), hook: r.filter(x => x.kind === "hook Skip").map(x => x.v), replies: outbox(d, sk).filter(x => !o.has(x.id)).map(x => x.payload?.text), prompts: r.filter(x => x.v?.type === "user" || x.v?.type === "run" || x.v?.type === "steer" || /turn\/(start|steer)|session\/prompt|interject/.test(x.v?.method ?? "")).filter(x => x.kind !== "out").map(x => [x.v.method ?? x.v.type, JSON.stringify(x.v.message?.content ?? x.v.prompt ?? x.v.text ?? x.v.params.input ?? x.v.params.prompt ?? x.v.params).slice(0, 700)]) };
    }
    if (d.kind === "new") d.expect(`${e}: the first Skip is refused and the turn answers`, later[`${e}: one Skip`].replies.length >= 1);
    if (d.kind === "old") d.expect(`${e}: v0.9.1 honours the first Skip${e === "claude" ? ", the message gets its own turn" : " and never answers the message"}`, /Skipped/.test(later[`${e}: one Skip`].skip_answers[0]) && later[`${e}: one Skip`].replies.length === (e === "claude" ? 1 : 0));
    if (d.kind === "new" && e === "claude") d.expect("claude: refused as long as the message is not delivered, then answered in its own turn", later["claude: two Skips"].skip_answers.length === 2 && later["claude: two Skips"].skip_answers.every(a => /not applied/.test(a)) && later["claude: two Skips"].prompts.some(p => /are you there/.test(p[1])));
    if (d.kind === "new" && e !== "claude") d.expect(`${e}: the first Skip is refused, the second counts`, /not applied|honour\\?":false/.test(later[`${e}: one Skip`].skip_answers[0]) && later[`${e}: two Skips`].replies.length === 0);
  }));
  for (const [k, v] of Object.entries(later).sort()) d.step(k, v);
}
