// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: renderCronUtcScheduleNote  (minified: Bht, daemon.pretty.js:66394)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 2 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderCronUtcScheduleNote(jobRecord) {
    let cron = jobRecord.frontmatter.cron;
    if (cron === "once" || cron === "keepalive" || cron.startsWith("@in ") || cron.startsWith("@every ")) return null;
    let jobNextRunAt = computeJobNextRunAt(jobRecord.frontmatter, jobRecord.state);
    return jobNextRunAt ? `Schedule "${cron}" is a standard cron expression, evaluated in UTC, not in local time. Next run: ${jobNextRunAt} (${formatLocalTimestampWithZone(jobNextRunAt)}). If that is not the time you meant, edit the cron line in ${jobRecord.path}; the scheduler reads the file on every scan.` : null
}
