// duoduo reconstruction — subsystem: 03-session-actor
// symbol: isReservedMainAliasChange  (minified: xv, daemon.pretty.js:36948)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): A channel session can no longer take `main` as its display name any other way.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isReservedMainAliasChange(sessionKey, previousAlias, nextAlias) {
    return classifySessionKey(sessionKey) !== "channel" ? !1 : previousAlias?.trim() === zn || nextAlias?.trim() === zn
}
