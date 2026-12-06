// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: isSpineActivityParams  (minified: zI, daemon.pretty.js:33096)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): The signal strip is replaced by one lane per actor that moved in the last 15 minutes or hour
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isSpineActivityParams(params) {
    return isRecord(params) ? params.window === "15m" || params.window === "1h" : !1
}
