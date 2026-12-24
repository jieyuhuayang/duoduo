// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: writeOutboxRecordFile  (minified: Tot, daemon.pretty.js:37365)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.1, v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function writeOutboxRecordFile(paths, record) {
    let outboxRecordPath = resolveOutboxRecordPath(paths, record.channel_kind, record.id),
        isNewRecord = !1;
    try {
        await sr.access(outboxRecordPath)
    } catch {
        isNewRecord = !0
    }
    await ensureDirectoryExists(mo.dirname(outboxRecordPath)), await writeJsonFileAtomic(outboxRecordPath, record), isNewRecord && ype(paths, record.session_key, !1), record.status === "pending" && await appendOutboxPendingQueueRecord(paths, {
        record_id: record.id,
        channel_kind: record.channel_kind,
        session_key: record.session_key,
        status: record.status,
        attempts: record.attempts,
        created_at: record.created_at
    })
}
