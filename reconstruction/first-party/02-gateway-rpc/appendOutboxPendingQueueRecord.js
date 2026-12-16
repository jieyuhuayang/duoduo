// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: appendOutboxPendingQueueRecord  (minified: kpe, daemon.pretty.js:37911)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function appendOutboxPendingQueueRecord(paths, queueRecord) {
    let queueIndex = Fv.get(paths.outboxDir);
    queueIndex && await isIndexLoadStillCurrent(queueIndex) && queueIndex.map.set(queueRecord.record_id, queueRecord)
}
