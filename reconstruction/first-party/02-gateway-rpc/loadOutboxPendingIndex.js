// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: loadOutboxPendingIndex  (minified: zot, daemon.pretty.js:37895)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.3.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.9.1 (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function loadOutboxPendingIndex(paths) {
    let queueIndex = Fot(paths);
    return await memoizeIndexLoad(queueIndex, async () => {
        let pendingRecords = (await listAllOutboxRecords(paths)).filter(outboxRecord => outboxRecord.status === "pending" || outboxRecord.status === "failed").sort(dpe);
        for (let pendingRecord of pendingRecords) queueIndex.map.set(pendingRecord.id, {
            record_id: pendingRecord.id,
            channel_kind: pendingRecord.channel_kind,
            session_key: pendingRecord.session_key,
            status: pendingRecord.status,
            attempts: pendingRecord.attempts,
            created_at: pendingRecord.created_at
        })
    }, () => {
        queueIndex.map.clear()
    }), queueIndex.map
}
