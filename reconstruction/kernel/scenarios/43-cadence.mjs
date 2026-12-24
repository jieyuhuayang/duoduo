// The heartbeat with the partitions duoduo ships and a scripted engine: what one
// beat does and in which order, when a beat runs no partition, what a run gets.
import { sleep } from "./lib/daemon.mjs";
import { brief, events, json, list, put, read, stub, stubEnv, until } from "./lib/jobs.mjs";
export default async function (d) {
  const y = new Date(Date.now() - 864e5).toISOString(); put(d, `.aladuo/var/events/${y.slice(0, 10)}.jsonl`, JSON.stringify({ id: "evt_yesterday", ts: y, type: "channel.message", source: { kind: "channel", name: "scen" }, session_key: "scen:a", payload: { text: "hi" } }) + "\n"); // something to hand to gradient-distiller
  await d.start({ ...stubEnv, ALADUO_CADENCE_INTERVAL_MS: "2500" });
  const status = async () => { const r = (await d.result("tcp", "system.status", {})); return { cadence: r.cadence, subconscious: r.subconscious, memory_check: r.memory_check, meta_session: r.health?.meta_session }; };
  d.step("system.status before the first beat", await status());
  const ticks = () => events(d).filter(e => e.type === "system.cadence_tick"), starts = () => stub(d).filter(x => x.kind === "start"), name = (x) => x.v.cwd.split("/").pop();
  await until("the first beat", () => ticks().length >= 1); await until("two partitions", () => events(d).filter(e => e.type === "agent.result" && e.payload.tick_type === "subconscious").length >= 2); await sleep(300);
  // file times are too coarse to order a few milliseconds, so the order is read from what each step saw
  const one = starts()[0], userText = (pid) => { const u = stub(d).find(x => x.pid === pid && x.kind === "in" && x.v.type === "user"), c = u.v.message.content; return typeof c === "string" ? c : c.map(b => b.text ?? "").join("\n"); }, report = read(d, ".aladuo/var/subconscious/intuition-weaver/inbox/activation-report.md.pending") ?? "";
  const seen = { "event files the memory check saw (yesterday, and today when the beat's event was already written)": report.match(/(\d+) partition file/)?.[1], "the first partition's message carries the ticket of this beat": /scan-gap\.md\.pending/.test(userText(one.pid).split("### Partition")[1] ?? "") }; d.step("order inside the first beat", seen);
  if (d.kind === "new") d.expect("event, then memory check, then the first partition", Object.values(seen)[0] === "2" && Object.values(seen)[1]);
  d.step("partitions run in the first beat", starts().map(name).join(", ")); d.expect("two partitions in the first beat, marked in the playlist", starts().map(name).join() === "gradient-distiller,intuition-weaver" && /- \[x\] gradient-distiller\n- \[x\] intuition-weaver\n- \[ \]/.test(read(d, "aladuo/subconscious/playlist.md"))); d.step("playlist", read(d, "aladuo/subconscious/playlist.md"));
  for (const p of list(d, ".aladuo/var/meta/partitions")) d.step(`state ${p}`, json(d, `.aladuo/var/meta/partitions/${p}`));
  d.step("events of the partitions", events(d).filter(e => e.source?.kind === "meta").map(brief).join("\n"));
  d.step("argv of a partition", one.v.argv.map(a => a.slice(0, 160))); d.step("the message a partition gets, after its own prompt", (() => { const t = userText(one.pid); return t.slice(t.indexOf("### Partition")).slice(0, 6000); })());
  const init = stub(d).find(x => x.kind === "in" && x.v.type === "control_request" && x.v.request.subtype === "initialize"); d.step("initialize of a partition", { keys: Object.keys(init?.v.request ?? {}).sort(), systemPrompt: String(JSON.stringify(init?.v.request.systemPrompt ?? null)).slice(0, 80), hooks: init?.v.request.hooks ?? null });
  // no outside activity: the next beats append their event and start nothing
  const n = starts().length, t = ticks().length; await until("two quiet beats", () => ticks().length >= t + 2); await sleep(300);
  d.step("partitions started by the next two beats, nothing new outside", starts().length - n);
  // v0.9.1 looks for the newest outside event before this beat's own event opens today's file, so its second beat sees a change
  if (d.kind === "old") { d.expect("v0.9.1 takes its own first event of the day for a change", starts().length > n); return; }
  d.expect("a beat without activity starts no partition", starts().length === n);
  put(d, "aladuo/memory/CLAUDE.md", "- the board changed\n"); const t2 = ticks().length; await until("a beat after a board edit", () => ticks().length >= t2 + 2); await sleep(300); d.step("partitions started after only the board changed", starts().length - n); d.expect("the board is not part of the activity check", starts().length === n);
  put(d, "aladuo/memory/topics/new-topic.md", "# New topic\n"); await until("a partition after a topic edit", () => starts().length > n); await until("both settled", async () => (await status()).meta_session === "ok"); await sleep(500);
  d.step("partitions started after a topic was written", starts().slice(n).map(name).join(", ")); d.step("playlist after it", read(d, "aladuo/subconscious/playlist.md")); const s = await status(); d.step("system.status at the end", s); d.expect("last_tick is the time of the last cadence_tick event", ticks().some(e => e.ts === s.cadence.last_tick));
  d.step("usage rows of partitions", (await d.result("sock", "usage.get", { session_key: "meta:subconscious:gradient-distiller" })) ?? null);
}
