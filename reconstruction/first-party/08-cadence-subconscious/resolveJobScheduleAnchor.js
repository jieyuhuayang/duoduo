// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: resolveJobScheduleAnchor  (minified: a6, daemon.pretty.js:63015)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 6 renamed — 1 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveJobScheduleAnchor(cron, state) {
    let lastScheduledAt = state.last_scheduled_at ?? state.last_run_at,
        scheduledAtMs = state.last_scheduled_at ? new Date(state.last_scheduled_at).getTime() : Number.NaN,
        runStartedAtMs = state.last_run_started_at ? new Date(state.last_run_started_at).getTime() : Number.NaN,
        runNotStarted = !Number.isFinite(runStartedAtMs) || Number.isFinite(scheduledAtMs) && runStartedAtMs < scheduledAtMs;
    return isOneShotJobSchedule(cron) && state.last_scheduled_at && runNotStarted && (state.last_result === "unknown" || state.last_result === "failure") ? null : lastScheduledAt
}
