// Which partition a beat picks: order, cooldown, no cooldown, disabled, timeout,
// failure backoff, refused runtime, empty output, a busy foreground. Outside
// activity is supplied before every beat, so the activity check never stops one.
// Then a restart with two jobs that never end: only one partition per beat.
import { sleep } from "./lib/daemon.mjs";
import { events, job, json, partition, put, read, stub, stubEnv, until } from "./lib/jobs.mjs";
export default async function (d) {
  const s = (extra) => `schedule:\n  enabled: true\n${extra}`;
  for (const p of ["intuition-weaver", "memory-committer", "pattern-tracker"]) partition(d, p, "schedule:\n  enabled: false\n  cooldown_ticks: 1");
  partition(d, "a-every-beat", s("  cooldown_ticks: 0"), `STUB_TOOL=${JSON.stringify({ name: "ManageJob", arguments: { action: "list" } })}END`); partition(d, "b-every-4", s("  cooldown_ticks: 4")); partition(d, "c-no-cooldown", s("  max_duration_ms: 1000"));
  partition(d, "d-times-out", s("  cooldown_ticks: 1\n  max_duration_ms: 400"), "STUB_HANG"); partition(d, "e-dies", s("  cooldown_ticks: 1"), "STUB_DIE"); partition(d, "f-void", s("  cooldown_ticks: 1") + "\nruntime: void"); partition(d, "gradient-distiller", s("  cooldown_ticks: 1"), "STUB_SAY_NOTHING");
  partition(d, "h-broken", "schedule: [\n");
  put(d, "aladuo/subconscious/playlist.md", "# Subconscious Playlist\n\n## Current Round\n- [x] a-every-beat\n- [ ] gone\n- [ ] b-every-4\n\n## History\n- old line\n");
  await d.start({ ...stubEnv, ALADUO_CADENCE_INTERVAL_MS: "2000" });
  const ticks = () => events(d).filter(e => e.type === "system.cadence_tick").length, runs = [], hist = () => (read(d, "aladuo/subconscious/playlist.md") ?? "").split("## History")[1].split("\n").filter(l => /executed=/.test(l)).map(l => l.split("executed=")[1]).reverse();
  let seen = 0; const beats = 12; put(d, "aladuo/memory/fragments/x.md", "0");
  for (let i = 1; i <= beats; i++) { await until(`beat ${i}`, () => ticks() >= i); await sleep(1500); const h = hist(); runs.push(`beat ${i}: ${h.slice(seen).join(", ") || "nothing"}`); seen = h.length; put(d, "aladuo/memory/fragments/x.md", String(i)); if (i === 1) d.step("playlist after the first beat", read(d, "aladuo/subconscious/playlist.md")); }
  d.step("partitions per beat", runs.join("\n")); { const at = (p) => runs.flatMap((r, i) => (r.includes(p) ? [i + 1] : [])); d.expect("a cooldown of 4 beats: beats 1, 5 and 9", at("b-every-4").join() === "1,5,9"); d.expect("never more than two partitions in a beat", runs.every(r => r.replace("gone, ", "").split(",").length <= 2)); } d.step("playlist at the end", read(d, "aladuo/subconscious/playlist.md").replace(/## History[\s\S]*/, ""));
  for (const p of ["d-times-out", "e-dies", "f-void", "gradient-distiller"]) { const st = json(d, `.aladuo/var/meta/partitions/${p}.json`); d.step(`state ${p}`, st && { result: st.last_result, failures: st.consecutive_failures, "backoff in beats": st.backoff_until ? Math.round((Date.parse(st.backoff_until) - Date.parse(st.last_finished_at)) / 2000) : null }); }
  const st = (p) => json(d, `.aladuo/var/meta/partitions/${p}.json`), late = (p) => (st(p)?.backoff_until ? Math.round((Date.parse(st(p).backoff_until) - Date.parse(st(p).last_finished_at)) / 2000) : 0); d.expect("backoff after the third failure: 3 beats for a timeout, 6 for an error, none for empty output", ["d-times-out", "e-dies", "f-void", "gradient-distiller"].map(p => `${st(p).last_result} ${late(p)}`).join() === "timeout 3,error 6,error 6,invalid_output 0");
  const ran = (p) => hist().includes(p); d.expect("a partition without cooldown_ticks never runs", !ran("c-no-cooldown")); d.expect("disabled partitions never run", !ran("intuition-weaver"));
  d.expect("an unreadable partition is not loaded", !ran("h-broken")); d.expect("the refused partition starts no engine", !stub(d).some(x => x.v?.cwd?.endsWith("f-void")));
  d.step("errors recorded", [...new Set(events(d).filter(e => e.type === "agent.error" && e.source?.kind === "meta").map(e => JSON.stringify(e.payload)))].sort().join("\n"));
  const offered = stub(d).find(x => x.kind === "tools")?.v.sort(); d.step("tools offered to a partition", offered); d.expect("a partition has two of duoduo's tools", offered?.join() === "Notify,ViewSessions"); d.step("ManageJob called from a partition", stub(d).find(x => x.kind === "tool result")?.v);
  await d.stop(); job(d, "hang-1", "@every 1w", "STUB_HANG"); job(d, "hang-2", "@every 1w", "STUB_HANG"); seen = hist().length; const t0 = ticks(); await d.start({ ...stubEnv, ALADUO_CADENCE_INTERVAL_MS: "2000" });
  await until("a beat after the restart", () => ticks() > t0); await sleep(1500); const busy = hist().slice(seen); d.step("first beat after a restart, two jobs running", { sessions: (await d.result("tcp", "system.status", {})).sessions?.filter?.(x => x.status === "active").length ?? null, partitions: busy }); d.expect("only one partition runs while two sessions are active", busy.length === 1);
}
