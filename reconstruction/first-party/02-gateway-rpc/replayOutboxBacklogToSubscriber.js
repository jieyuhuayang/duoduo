// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: replayOutboxBacklogToSubscriber  (minified: QSe, daemon.pretty.js:66602)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.5.2, v0.9.1 (maps/history_daemon.json)
// locals: 9 renamed — 7 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function replayOutboxBacklogToSubscriber(options) {
    let {
        paths,
        sessionKey,
        consumerId,
        send,
        onDelivered,
        cursorOverride
    } = options, outboxRecordsPastCursor = await readOutboxRecordsPastCursor({
        paths,
        sessionKey,
        consumerId,
        cursorOverride
    });
    for (let record of outboxRecordsPastCursor) send({
        jsonrpc: "2.0",
        method: "session.output",
        params: {
            session_key: sessionKey,
            record
        }
    }), onDelivered && await onDelivered(record);
    return outboxRecordsPastCursor.length
}
