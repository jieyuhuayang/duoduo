// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: computeEarliestCreatedMonth  (minified: wEe, daemon.pretty.js:91742)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function computeEarliestCreatedMonth(createdAts) {
    let earliestMs = 1 / 0;
    for (let createdAt of createdAts) {
        let parsedMs = typeof createdAt == "string" ? Date.parse(createdAt) : NaN;
        Number.isFinite(parsedMs) && parsedMs < earliestMs && (earliestMs = parsedMs)
    }
    return Number.isFinite(earliestMs) ? new Date(earliestMs).toISOString().slice(0, 7) : null
}
