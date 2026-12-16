// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: summarizeDrainRecords  (minified: jS, daemon.pretty.js:65909)
// name: INFERRED — upstream's own spelling, from the __export block of v0.2.0..v0.9.0, followed to this release by the release pairing (maps/historical_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.3.1, v0.5.0, v0.7.1, v0.8.0, v0.8.2 (maps/history_daemon.json)
// locals: 3 renamed — 1 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function summarizeDrainRecords(records) {
    let emptyUsageSummary = createEmptyUsageSummary();
    for (let record of records) accumulateDrainRecordIntoSummary(emptyUsageSummary, record);
    return emptyUsageSummary
}
