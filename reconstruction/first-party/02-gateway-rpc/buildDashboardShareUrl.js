// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: buildDashboardShareUrl  (minified: iyt, daemon.pretty.js:91422)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): A public link shows the town only
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildDashboardShareUrl(kind, address, expiresAt) {
    return `${kind==="public"?`${uEe}town/`:uEe}#${nyt(address,expiresAt)}~${dEe}`
}
