// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: renderFormerMainSessionNotice  (minified: Smt, daemon.pretty.js:90566)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): The session is told when it becomes main and tells its owner in its own words.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderFormerMainSessionNotice(newMainKey) {
    return [`Session ${newMainKey} is now the main session; this session no longer is.`, "Deliveries without a better target go there from now on.", `If you carry work the main session should own (open requests, commitments, jobs), hand it over to ${newMainKey} with Notify.`, "If the people here relied on this session being main, say so here in your own words."].join(`
`)
}
