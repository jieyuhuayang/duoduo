// Subscription quota as claude and codex report it: what a turn writes to the
// usage ledger, and what usage.get answers (mode "quota" is new).
import { ENGINES, config, install, say, spawnChannel } from "./lib/engines.mjs";
import { sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES; await d.start(install(d)); await sleep(300); config(d, "scen", "---\npi:\n  model: stub/one\n---\n");
  d.step("usage.get quota, empty ledger", await d.rpc("tcp", "usage.get", { mode: "quota" }));
  for (const e of engines) { await spawnChannel(d, e); await say(d, e, "hello QUOTA"); if (e === "claude") await say(d, e, "CALL:ViewSessions:{}"); await say(d, e, "second"); } await sleep(300);
  const f = d.files(".aladuo/var/usage", /jsonl$/); d.step("ledger files", Object.keys(f).map(k => k.replace(/[0-9a-f]{20,}/, "<hash>"))); const rows = Object.values(f).filter(v => v !== "file").flatMap(v => v.trim().split("\n").map(l => JSON.parse(l))); d.step("ledger rows", rows);
  const per = {}; for (const r of rows) per[r.session_key.slice(5)] = (per[r.session_key.slice(5)] ?? 0) + 1; d.expect("one ledger row per turn, on every engine", engines.every(e => per[e] === (e === "claude" ? 3 : 2)));
  const q = await d.rpc("tcp", "usage.get", { mode: "quota" }); d.expect("only v0.10.0 answers in quota mode", !!q.result?.quota === (d.kind === "new")); d.step("usage.get quota", q); d.step("usage.get per session", await d.rpc("tcp", "usage.get", { session_key: "scen:claude" })); d.step("usage.get", await d.rpc("tcp", "usage.get", {}));
  if (d.kind === "new") {
    await d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-claude", runtime: "claude", cwd_abs: d.work, session_key: "scen:other" });
    for (const n of [40, 60, 50]) { await say(d, "claude", "QUOTA" + n); await say(d, "codex", "QUOTA" + n); d.step(`usage.get quota after a report of ${n} percent`, await d.rpc("tcp", "usage.get", { mode: "quota" })); }
    d.step("usage.get quota, since in the future", await d.rpc("tcp", "usage.get", { mode: "quota", since: new Date(Date.now() + 6e4).toISOString() }));
    const at50 = JSON.parse(JSON.stringify(d.steps.find(([l]) => /report of 50/.test(l))[1])).result.quota; for (const [e, w] of [["claude", "five_hour"], ["codex", "codex:primary"]]) { const x = at50[e][0].windows[w]; d.expect(`${e}: 25, 40, 60, 50 percent -> used 0.5, consumed 0.35, one anomaly`, x.used === .5 && Math.abs(x.consumed - .35) < 1e-9 && x.anomalies === 1); }
    d.expect("only claude and codex rows carry quota", rows.every(r => !r.quota || /claude|codex/.test(r.session_key)) && rows.some(r => r.quota && /codex/.test(r.session_key))); const rc = rows.filter(r => r.session_key === "scen:claude"), rx = rows.filter(r => r.session_key === "scen:codex"); d.expect("claude repeats the last report, codex does not", rc.length === 3 && new Set(rc.map(r => r.quota?.observed_at)).size === 1 && !!rc[0].quota && !!rx[0].quota && !rx[1].quota);
    d.expect("claude and codex quota reported", /five_hour/.test(JSON.stringify(q)) && /codex/.test(JSON.stringify(q))); }
}
