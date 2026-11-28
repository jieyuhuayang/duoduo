// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: iterateDrainRecords  (minified: npe, daemon.pretty.js:38425)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.8.2, v0.8.10 (maps/history_daemon.json)
// locals: 8 renamed — 1 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function* iterateDrainRecords(paths, sessionKey, since) {
    let recordPath = drainRecordPath(paths, sessionKey);
    try {
        let readStream = _it(recordPath);
        for await (let line of iterateStreamLines(readStream)) {
            let record = tpe(line);
            record && (!since || new Date(record.drain_started_at) >= since) && (yield record)
        }
    } catch (err) {
        if (err.code !== "ENOENT") throw err
    }
}
