// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: readLatestDeliveryCursorUpdate  (minified: SO, daemon.pretty.js:66938)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.2 (medium): `duoduo daemon status` grew a block listing each channel session's last consumer take
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function readLatestDeliveryCursorUpdate(paths, sessionKey, options) {
    return Uke(await listSessionDeliveryCursors(paths, sessionKey, options))
}
