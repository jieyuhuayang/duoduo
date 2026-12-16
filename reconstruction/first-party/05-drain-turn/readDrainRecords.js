// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: readDrainRecords  (minified: uO, daemon.pretty.js:65844)
// name: INFERRED — upstream's own spelling, from the __export block of v0.2.0..v0.9.0, followed to this release by the release pairing (maps/historical_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.2 (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function readDrainRecords(paths, sessionKey, since) {
    let records = [];
    for await (let record of iterateDrainRecords(paths, sessionKey, since)) records.push(record);
    return records
}
