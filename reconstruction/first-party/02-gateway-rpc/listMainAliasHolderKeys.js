// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: listMainAliasHolderKeys  (minified: bmt, daemon.pretty.js:90537)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (medium): **Main session.** One channel session holds the alias `main`; Notify takes `main` as an explicit target and resolves it at each delivery.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function listMainAliasHolderKeys(mainSession) {
    return mainSession.state === "held" ? [mainSession.session_key] : mainSession.state === "ambiguous" ? mainSession.candidates : []
}
