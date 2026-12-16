// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: readRoutingTarget  (minified: zpe, daemon.pretty.js:88259)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 2 renamed — 1 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function readRoutingTarget(event) {
    let target = event.routing_hint?.target;
    return target === "gateway" || target === "session" ? target : "session"
}
