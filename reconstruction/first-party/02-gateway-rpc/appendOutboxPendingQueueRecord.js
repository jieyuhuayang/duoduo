// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: appendOutboxPendingQueueRecord  (minified: $st, daemon.pretty.js:38042)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.3.1 — first release whose bundle holds this declaration; body changed in v0.8.0 (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function appendOutboxPendingQueueRecord(paths, record) {
    let outboxPendingQueuePath = resolveOutboxPendingQueuePath(paths);
    await ensureDirectoryExists(Gr.dirname(outboxPendingQueuePath)), await Dn.appendFile(outboxPendingQueuePath, stringifyJsonlRecord(record) + `
`);
    let queueIndex = Gh.get(outboxPendingQueuePath);
    queueIndex && await isIndexLoadStillCurrent(queueIndex) && (queueIndex.map.set(record.record_id, record), queueIndex.totalAppends += 1)
}
