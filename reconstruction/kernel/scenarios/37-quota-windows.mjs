// The arithmetic of usage.get in quota mode, from ledger rows written by hand:
// a window that was reset, several sessions, several limit ids, old rows.
import fs from "node:fs";
import { sleep } from "./lib/daemon.mjs";
export default async function (d) {
  if (d.kind === "old") return d.skip("quota windows", "v0.9.1 has no quota mode");
  const u = d.home + "/.aladuo/var/usage"; fs.mkdirSync(u, { recursive: true, mode: 0o700 }); fs.chmodSync(d.home + "/.aladuo", 0o700); await d.start(); await sleep(200);
  const T = Date.now(), DAY = 1440, at = (min) => new Date(T + min * 6e4).toISOString(), sec = Math.floor(T / 1e3), PAST = sec - 3600, NEXT = sec + 14400, WEEK = sec + 86400 * 3;
  const line = (sk, min, cost, quota) => JSON.stringify({ id: "r", session_key: sk, sdk_session_id: "s", drain_started_at: at(min), events_processed: 1, usage: { protocol: "anthropic", input_tokens: 1, output_tokens: 1, total_cost_usd: cost }, ...(quota ? { quota: { observed_at: at(min), ...quota } } : {}) });
  const claude = (sk, min, used, reset, cost, week = WEEK) => line(sk, min, cost, { runtime: "claude", info: { rateLimitType: "five_hour", utilization: used, resetsAt: reset, unifiedWindows: { five_hour: { utilization: used, resetsAt: reset }, seven_day: { utilization: 0.5, resetsAt: week } } } });
  const codex = (min, limitId, used) => line("scen:c", min, 0, { runtime: "codex", info: { limitId, primary: { usedPercent: used, windowDurationMins: 300, resetsAt: NEXT }, secondary: null } });
  const ask = async (label, sessions, want, params = {}, age = 0) => {
    for (const f of fs.readdirSync(u)) fs.rmSync(u + "/" + f, { recursive: true }); for (const [k, v] of Object.entries(sessions)) { fs.writeFileSync(`${u}/${k}.jsonl`, v.join("\n") + "\n"); if (age) fs.utimesSync(`${u}/${k}.jsonl`, new Date(T - age), new Date(T - age)); }
    const q = (await d.rpc("tcp", "usage.get", { mode: "quota", ...params })).result?.quota, near = (x) => Math.round(x * 1e6) / 1e6, got = {};
    for (const e of ["claude", "codex"]) for (const g of q?.[e] ?? []) { for (const [w, v] of Object.entries(g.windows)) if (w !== "seven_day") got[w] = [near(v.used), near(v.consumed), v.anomalies]; for (const [s, v] of Object.entries(g.sessions ?? {})) got[s] = [near(v.cost_usd), near(v.share)]; }
    d.step(label, got); d.expect(label, JSON.stringify(got) === JSON.stringify(want));
  };
  const reset = [claude("scen:a", -90, .7, PAST, 3), claude("scen:a", -80, .9, PAST, 3), claude("scen:a", -20, .1, NEXT, 1), claude("scen:a", -10, .3, NEXT, 1)];
  await ask("a reset counts from zero and is no anomaly", { "scen:a": reset }, { five_hour: [.3, .5, 0], "scen:a": [8, 1] });
  await ask("since changes nothing", { "scen:a": reset }, { five_hour: [.3, .5, 0], "scen:a": [8, 1] }, { since: at(-30) });
  await ask("a fall without a reset is an anomaly", { "scen:a": [claude("scen:a", -20, .3, NEXT, 1), claude("scen:a", -10, .2, NEXT, 1)] }, { five_hour: [.2, 0, 1], "scen:a": [2, 1] });
  await ask("sessions share by cost", { "scen:a": [claude("scen:a", -20, .1, NEXT, 1), claude("scen:a", -10, .3, NEXT, 1)], "scen:b": [claude("scen:b", -15, .2, NEXT, 6)] }, { five_hour: [.3, .2, 0], "scen:a": [2, .25], "scen:b": [6, .75] });
  await ask("rows without quota do not count", { "scen:a": [claude("scen:a", -10, .3, NEXT, 1)], "scen:b": [line("scen:b", -5, 2)] }, { five_hour: [.3, 0, 0], "scen:a": [1, 1] });
  await ask("costs of an earlier weekly window do not count", { "scen:a": [claude("scen:a", -5 * DAY, .3, NEXT, 30, WEEK - 7 * 86400), claude("scen:a", -10, .3, NEXT, 1)] }, { five_hour: [.3, 0, 0], "scen:a": [1, 1] });
  await ask("a row of 6.5 days counts", { "scen:a": [claude("scen:a", -6.5 * DAY, .3, NEXT, 30), claude("scen:a", -10, .3, NEXT, 1)] }, { five_hour: [.3, 0, 0], "scen:a": [31, 1] });
  await ask("a row of 7.5 days does not", { "scen:a": [claude("scen:a", -7.5 * DAY, .3, NEXT, 30), claude("scen:a", -10, .3, NEXT, 1)] }, { five_hour: [.3, 0, 0], "scen:a": [1, 1] });
  await ask("a file last written 7.5 days ago is not read", { "scen:a": [claude("scen:a", -10, .3, NEXT, 1)] }, {}, {}, 7.5 * 864e5);
  await ask("codex: one series per limit id", { "scen:c": [codex(-20, "codex", 10), codex(-19, "other", 50), codex(-10, "codex", 20), codex(-9, "other", 45)] }, { "codex:primary": [.2, .1, 0], "other:primary": [.45, 0, 1] });
}
