// The one dedup table: a key belongs to a source kind, not to a method, a session
// or a channel; spine.record and session.notify share the file; a key whose event
// is not in the log does not block; what a repeat still rewrites.
import fs from "node:fs"; import path from "node:path";
import H from "./10-help.cjs"; const { call, events, sleep, read, sessionDir } = H;
export default async function (d) {
  const reg = path.join(d.home, ".aladuo/var/registry/dedup.jsonl"); await d.start(); await sleep(500);
  for (const n of ["a", "b"]) await call(d, "channel.spawn", { channel_kind: "scen", channel_id: "c-" + n, runtime: "void", cwd_abs: d.work, session_key: "scen:" + n }, null);
  const msg = (n, text, k, o = {}) => ({ session_key: "scen:" + n, channel_id: "c-" + n, source_kind: "scen", text, ...(k ? { idempotency_key: k } : {}), ...o });
  const id = (r) => r.result?.event_id, one = await call(d, "channel.ingress", msg("a", "one", "k"), "first message, key k");
  const other = await call(d, "channel.ingress", msg("b", "two", "k"), "another session and channel of the same kind, key k"); d.expect("it gets the first message's event id", id(other) === id(one));
  const cmd = await call(d, "channel.command", { session_key: "scen:a", channel_id: "c-a", source_kind: "scen", command: "/status", idempotency_key: "k" }, "channel.command /status, key k"); d.expect("so does a command", id(cmd) === id(one));
  const kind = await call(d, "channel.ingress", msg("b", "three", "k", { source_kind: "other", channel_id: "c-other" }), "another source kind, key k"); d.expect("another kind is a new event", id(kind) !== id(one));
  // v0.9.1 claims the key before the event is in the log, so a concurrent repeat can find a key without an event and be taken as new; how often varies
  let extra = 0; for (let i = 0; i < 10; i++) { await Promise.all(Array.from({ length: 8 }, () => d.rpc("sock", "channel.ingress", msg("a", "burst " + i, "k-burst" + i)))); extra += events(d).filter(e => e.payload?.text === "burst " + i).length - 1; }
  console.log(`     12-idempotency ${d.kind}: ${extra} extra events from 10 bursts of 8 repeats`); if (d.kind === "new") d.expect("eight repeats at once make one event, ten times over", extra === 0);
  await call(d, "channel.ingress", msg("a", "twice")); await call(d, "channel.ingress", msg("a", "twice")); d.expect("without a key the same text is two events", events(d).filter(e => e.payload?.text === "twice").length === 2);
  const rec = { source: "scen", conversation: "conv", payload: { n: 1 }, dedup_key: "x" }, r1 = await call(d, "spine.record", rec), r2 = await call(d, "spine.record", { ...rec, payload: { n: 2 } }, "spine.record again, other payload"); d.expect("spine.record repeats return the first event", r2.result?.duplicate === true && id(r1) === id(r2));
  const hit = await call(d, "channel.ingress", msg("a", "never logged", "conv:x"), "a message whose key equals conversation:dedup_key"); d.expect("the record and the message share one key", id(hit) === id(r1));
  await call(d, "spine.record", { ...rec, source: "job" }, "spine.record with a reserved source");
  const n = { target: "scen:a", message: "note", source: "note-cli", idempotency_key: "n1", force: true }; await call(d, "session.notify", n); const n2 = await call(d, "session.notify", n, "session.notify again"); d.expect("a repeated notify is reported as a duplicate", n2.result?.duplicate === true);
  await call(d, "session.notify", { ...n, message: "other" }, "session.notify, same key, other text");
  await Promise.all(Array.from({ length: 8 }, () => d.rpc("sock", "session.notify", { target: "scen:b", message: "burst note", source: "note-cli", idempotency_key: "nb", force: true }))); const notes = events(d).filter(e => e.type === "route.deliver" && /burst note/.test(JSON.stringify(e.payload))).length; console.log(`     12-idempotency ${d.kind}: eight concurrent repeats of one notify made ${notes} events`); if (d.kind === "new") d.expect("eight repeats of one notify at once make one event", notes === 1);
  const upd = () => JSON.parse(read(path.join(sessionDir(d, "scen:b"), "state.json"))).updated_at, u = upd(); await sleep(20); await call(d, "channel.ingress", msg("b", "two", "k"), null); d.expect("a repeat still rewrites state.json", upd() !== u);
  const calm = (t) => !/burst/.test(t); d.step("dedup.jsonl keys", read(reg).trim().split("\n").map(l => JSON.parse(l).key).filter(calm)); d.step("events", events(d).filter(e => calm(e.payload?.text ?? "")).map(e => `${e.type} ${e.session_key} ${JSON.stringify(e.dedup ?? null)}`));
  // the crash window the table allows for: key claimed, event never written
  await d.stop(); d.dead = false; fs.appendFileSync(reg, "garbage\n" + JSON.stringify({ key: "scen:ghost", ts: new Date().toISOString(), event_id: "evt_00000000-0000-4000-8000-000000000000" }) + "\n"); await d.start(); await sleep(300);
  const g = await call(d, "channel.ingress", msg("a", "after the ghost", "ghost"), "a key whose event is not in the log"); d.expect("the message is accepted as new", !!id(g) && events(d).some(e => e.id === id(g)));
  const g2 = await call(d, "channel.ingress", msg("a", "after the ghost", "ghost"), "and once more"); d.expect("the key is not repaired: every repeat is one more event", id(g) !== id(g2));
  d.expect("keys survive a restart", id(await call(d, "channel.ingress", msg("a", "one", "k"), null)) === id(one));
  d.step("log lines about the table", read(d.log).split("\n").filter(l => /dedup/.test(l)).join("\n"));
}
