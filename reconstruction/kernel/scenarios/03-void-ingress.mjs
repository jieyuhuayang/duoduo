// A channel whose runtime is `void` never runs a model. One inbound message, a
// repeat with the same idempotency key, a notify, and refused commands: what is
// appended to the event log, what the mailbox and the outbox receive.
import { sleep } from "./lib.mjs";
export default async function (d, { strace }) {
  await d.start({}, { strace }); await sleep(1000);
  const sk = "scen:room-1", ch = "scen-void", before = d.files(".aladuo");
  const call = async (m, p, label = m) => { const r = await d.rpc("sock", m, p); d.step(label, r); return r; };
  const sp = await call("channel.spawn", { channel_kind: "scen", channel_id: ch, runtime: "void", cwd_abs: d.work, session_key: sk }); d.expect("void channel spawned", !!sp.result);
  const msg = { session_key: sk, channel_id: ch, source_kind: "scen", text: "hello void", idempotency_key: "k1", display_name: "Room 1" };
  const a = await call("channel.ingress", msg, "channel.ingress"); d.expect("ingress accepted", !!a.result);
  const again = await call("channel.ingress", msg, "channel.ingress, same idempotency key"); d.expect("the repeat returns the first event id", again.result?.event_id === a.result?.event_id); // ids are masked in the report
  await sleep(700);
  const show = /\.(jsonl|json|md)$/, diff = () => Object.fromEntries(Object.entries(d.files(".aladuo", show)).filter(([k, v]) => before[k] === undefined || /events\//.test(k) && v !== "file").sort());
  d.fileStep("files written so far", diff());
  await call("session.notify", { target: sk, message: "note", source: "scenario", in_reply_to: "mail-1" });
  await call("session.wake", { session_key: sk, when: "@in 10m", context: "ping" });
  await call("session.compact", { target: sk });
  await call("channel.ingress", { ...msg, text: "/status", idempotency_key: "k2" }, "channel.ingress /status");
  const pull = await call("channel.pull", { session_key: sk, consumer_id: "scen", wait_ms: 0, return_mask: ["final"] });
  if (pull.result?.next_cursor) { await call("channel.ack", { session_key: sk, consumer_id: "scen", cursor: pull.result.next_cursor }); await call("channel.pull", { session_key: sk, consumer_id: "scen", wait_ms: 0, return_mask: ["final"] }, "channel.pull after ack"); }
  await call("spine.tail", { limit: 20 }); await call("session.list", {});
  await d.stop(); d.fileStep("files at the end", diff());
}
