// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: emitDrainOutputRecords  (minified: wp, daemon.pretty.js:74415)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.5, v0.9.1 (maps/history_daemon.json)
// locals: 10 renamed — 4 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function emitDrainOutputRecords(paths, sessionKey, params) {
    let replyTargetSessionKeys = resolveReplyTargetSessionKeys(params.item, params.event, sessionKey),
        trimmed = params.item.replySessionKey?.trim(),
        channelKind = Ixt(replyTargetSessionKeys, params.event.source.kind),
        includeTurnMeta = params.turnMeta !== void 0 && classifySessionKeyOrUnknown(replyTargetSessionKeys) === "channel",
        outboxRecord = createOutboxRecord({
            channel_kind: channelKind,
            session_key: replyTargetSessionKeys,
            in_reply_to_event_id: params.event.id,
            routing: {
                policy: trimmed ? "reply_override" : "reply_to_origin",
                origin_event_id: params.event.id,
                origin_session_key: params.event.session_key ?? sessionKey,
                origin_channel_kind: params.event.source.kind
            },
            payload: {
                text: params.outputText,
                attachments: params.attachments && params.attachments.length > 0 ? params.attachments : void 0,
                data: includeTurnMeta ? {
                    turn_meta: params.turnMeta
                } : void 0
            }
        });
    await persistOutboxRecord(paths, outboxRecord);
    let resultPayload = {
        outbox_id: outboxRecord.id,
        text: outboxRecord.payload.text,
        session_id: params.sdkSessionId ?? void 0,
        reply_target: trimmed ?? void 0
    };
    params.batchedEventIds && params.batchedEventIds.length > 1 && (resultPayload.batched_event_ids = params.batchedEventIds);
    let spineEvent = createSpineEvent({
        type: "agent.result",
        source: {
            kind: "runner",
            name: "runner"
        },
        session_key: replyTargetSessionKeys,
        payload: resultPayload
    });
    return await atomicAppendEvent(paths, spineEvent), {
        records: [outboxRecord],
        primaryRecord: outboxRecord
    }
}
