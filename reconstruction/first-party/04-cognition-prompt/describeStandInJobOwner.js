// duoduo reconstruction — subsystem: 04-cognition-prompt
// symbol: describeStandInJobOwner  (minified: RRe, daemon.pretty.js:73309)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): A job outcome whose owner cannot take it goes to main, marked as a stand-in delivery.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function describeStandInJobOwner(ownerInfo) {
    return ownerInfo.owner ? `owned by session ${ownerInfo.owner} (it reached you as the main session)` : "that has no recorded owner (it reached you as the main session)"
}
