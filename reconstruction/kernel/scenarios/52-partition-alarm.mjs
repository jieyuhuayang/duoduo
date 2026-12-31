// A background partition that keeps failing: is the main session told, when, and how often.
import { sleep } from "./lib/daemon.mjs";
import { events, json, partition, put, stubEnv } from "./lib/jobs.mjs";
export default async function (d) {
  const later = d.kind === "new" && d.version !== "0.10.0";
  for (const p of ["intuition-weaver", "memory-committer", "pattern-tracker", "gradient-distiller"]) partition(d, p, "schedule:\n  enabled: false\n  cooldown_ticks: 1");
  partition(d, "e-dies", "schedule:\n  enabled: true\n  cooldown_ticks: 0", "STUB_DIE"); await d.start({ ...stubEnv, ALADUO_CADENCE_INTERVAL_MS: "1000" });
  await d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-m", runtime: "claude", cwd_abs: d.work, session_key: "scen:m" }); await d.rpc("sock", "channel.ingress", { session_key: "scen:m", channel_id: "scen-m", source_kind: "scen", text: "hello" }); await sleep(800); d.step("set_alias", await d.rpc("sock", "session.set_alias", { session_key: "scen:m", display_name: "main" }));
  const fails = () => events(d).filter(e => e.type === "agent.error" && e.payload?.partition === "e-dies").length, told = () => events(d).filter(e => e.type === "route.deliver" && e.session_key === "scen:m" && e.source?.name === "subconscious:e-dies"), at = [];
  // outside activity before every beat, so the activity check never stops one; long enough for the runs after the first notice
  for (let i = 0, end = Date.now() + 45000; fails() < 5 && Date.now() < end; i++) { put(d, "aladuo/memory/fragments/x.md", String(i)); if (told().length > at.length) at.push(fails()); await sleep(100); }
  await sleep(1000); d.step("notices to main", told().map(e => e.payload.payload.notify_content)); d.step("failures when each notice came", at); d.step("failures in a row", json(d, ".aladuo/var/meta/partitions/e-dies.json")?.consecutive_failures);
  d.expect(later ? "main is told once, after the second failure in a row" : "up to v0.10.0 main is not told", fails() >= 5 && (later ? told().length === 1 && at[0] === 2 : told().length === 0));
}
