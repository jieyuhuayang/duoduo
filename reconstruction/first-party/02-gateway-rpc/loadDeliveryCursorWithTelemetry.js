// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: loadDeliveryCursorWithTelemetry  (minified: ak, daemon.pretty.js:66642)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.8.0, v0.8.10 (maps/history_daemon.json)
// locals: 6 renamed — 2 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function loadDeliveryCursorWithTelemetry(paths, sessionKey, consumerId, options) {
    let now = Date.now(),
        deliveryCursorFile = await readDeliveryCursorFile(paths, sessionKey, consumerId);
    return options?.telemetry === !1 || await recordTelemetryMetric(paths, "cursor_load_ms", Date.now() - now, {
        sessionKey,
        consumerId,
        hit: deliveryCursorFile !== null
    }), deliveryCursorFile
}
