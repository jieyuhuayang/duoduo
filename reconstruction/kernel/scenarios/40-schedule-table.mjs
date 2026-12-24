// When is a job due? The same table of schedules and state files, read back as
// next_run_at by job.list. Nothing runs: every claim is already recorded, or the
// job cannot start before the daemon is asked.
import fs from "node:fs";
import { job, put } from "./40-lib/helper.mjs";
export default async function (d) {
  const now = Date.now(), iso = (ms) => new Date(now + ms).toISOString(), H = 3600e3, D = 24 * H;
  const cases = {
    "once-claimed": ["once", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H + 1000), last_result: "success", run_count: 1 }],
    "keepalive-claimed": ["keepalive", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H + 1000), last_result: "success", run_count: 1 }],
    "in-pending": ["@in 1d6h4m", {}], "in-claimed": ["@in 1h", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H + 1000), last_result: "success", run_count: 1 }],
    "every-claimed": ["@every 2h30m", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H + 1000), last_result: "success", run_count: 1 }],
    "every-started-long-ago": ["@every 1w", { last_scheduled_at: null, last_run_at: iso(-H), last_result: "success", run_count: 1 }],
    "cron-weekday": ["0 9 * * 1-5", {}], "cron-step": ["*/15 3-5 1,15 * *", {}], "cron-names": ["0 0 * jan mon", {}], "cron-dom-and-dow": ["0 0 13 * 5", {}], "cron-daily": ["@daily", {}], "cron-weekly": ["@weekly", {}], "cron-last-day": ["0 0 L * *", {}],
    "cron-claimed": ["0 0 1 1 *", { last_scheduled_at: iso(-D), last_run_started_at: iso(-D), last_result: "success", run_count: 1 }],
    "every-run-at-first": ["@every 1w", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H), last_result: "success", run_count: 1, run_at: iso(3 * H) }],
    "once-run-at": ["once", { run_at: iso(5 * H) }], "once-claimed-run-at": ["once", { last_scheduled_at: iso(-H), last_run_started_at: iso(-H), last_result: "success", run_count: 1, run_at: iso(5 * H) }],
    "bad-cron": ["every tuesday", {}], "bad-duration": ["@in soon", {}],
  };
  for (const [id, [cron, st]] of Object.entries(cases)) { job(d, id, cron, "x", "", iso(-60e3)); put(d, `.aladuo/var/jobs/active/${id}.state.json`, JSON.stringify({ last_run_at: null, last_result: "unknown", run_count: 0, ...st })); }
  await d.start({ ALADUO_CADENCE_INTERVAL_MS: "500" }); // under the minimum: the default applies
  const r = await d.rpc("tcp", "job.list", {}), rows = r.result?.jobs ?? [];
  // offsets from the common start instead of times, so the two releases can be compared
  const show = (v) => (v == null ? String(v) : (() => { const ms = Date.parse(v) - now; return ms % 60e3 === 0 ? `start ${ms >= 0 ? "+" : ""}${ms / 60e3} min` : v.replace(/T/, " at ").replace(/\.000Z/, " UTC").replace(/-/g, "/"); })());
  d.step("next_run_at per job", Object.keys(cases).sort().map(id => { const j = rows.find(x => x.id === id); return `${id} [${cases[id][0]}]: ${j ? show(j.next_run_at) : "not listed"}`; }).join("\n"));
  const at = (id) => rows.find(x => x.id === id)?.next_run_at;
  d.expect("a claimed once job is never due", at("once-claimed") === null); d.expect("a claimed keepalive job is never due", at("keepalive-claimed") === null);
  d.expect("@every counts from the last claim", Date.parse(at("every-claimed")) === now - H + 2.5 * H);
  d.expect("@in counts from creation", Date.parse(at("in-pending")) === now - 60e3 + (30 * 60 + 4) * 60e3);
  d.expect("run_at comes before a later periodic time", Date.parse(at("every-run-at-first")) === now + 3 * H);
  d.expect("run_at makes a claimed once job due again", Date.parse(at("once-claimed-run-at")) === now + 5 * H);
  d.step("one row", { ...rows.find(x => x.id === "every-claimed"), next_run_at: "-" });
  const reported = (await d.rpc("tcp", "system.status", {})).result.cadence.interval_ms; d.step("heartbeat interval with ALADUO_CADENCE_INTERVAL_MS=500", { "system.status": reported, log: fs.readFileSync(d.log, "utf8").match(/cadence timer started[^\n]*/)?.[0] ?? "none" });
}
