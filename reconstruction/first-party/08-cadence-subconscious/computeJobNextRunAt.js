// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: computeJobNextRunAt  (minified: Kve, daemon.pretty.js:63023)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 5 renamed — 2 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): Jobs show their next run time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function computeJobNextRunAt(frontmatter, state, now = new Date) {
    let jobNextDue = computeJobNextDue(frontmatter.cron, resolveJobScheduleAnchor(frontmatter.cron, state), now, frontmatter.created_at, state.run_at ?? null);
    if (jobNextDue.kind === "never") return null;
    if (jobNextDue.kind === "now") return now.toISOString();
    let date = new Date(jobNextDue.ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString()
}
