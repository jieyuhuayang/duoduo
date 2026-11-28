// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: computeJobNextDue  (minified: Jve, daemon.pretty.js:62933)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 7 renamed — 1 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function computeJobNextDue(cron, anchor, now, createdAt, runAt) {
    let scheduleNextDue = computeScheduleNextDue(cron, anchor, now, createdAt);
    if (typeof runAt == "string" && runAt.length > 0) {
        let runAtMs = new Date(runAt).getTime();
        if (Number.isFinite(runAtMs)) return (cron === "once" || cron.startsWith("@in ")) && anchor === null ? {
            kind: "at",
            ms: runAtMs
        } : scheduleNextDue.kind === "now" ? scheduleNextDue : scheduleNextDue.kind === "never" ? {
            kind: "at",
            ms: runAtMs
        } : {
            kind: "at",
            ms: Math.min(runAtMs, scheduleNextDue.ms)
        }
    }
    return scheduleNextDue
}
