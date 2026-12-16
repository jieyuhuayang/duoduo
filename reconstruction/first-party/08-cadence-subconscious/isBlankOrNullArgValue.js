// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: isBlankOrNullArgValue  (minified: lO, daemon.pretty.js:66086)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isBlankOrNullArgValue(e) {
    return e == null || typeof e == "string" && !e.trim()
}
