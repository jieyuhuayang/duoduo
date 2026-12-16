// duoduo reconstruction — subsystem: 03-session-actor
// symbol: teardownStreamingSession  (minified: Ip, daemon.pretty.js:84213)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.8.2, v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 2 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function teardownStreamingSession(actor, teardownReason) {
    let streamingState = actor.streamingState;
    if (!streamingState) return;
    teardownReason && logAlwaysAtLevel("warn", `[kv-cache] streaming teardown: ${teardownReason}`, {
        sessionKey: actor.sessionKey,
        generation: actor.streamingGeneration,
        sdk_session_id: actor.sdkSessionId ?? null
    }), teardownReason === "user-cancel" && (actor.pendingInterruptMarker = ny);
    let query = actor.query;
    actor.streamingState = null, actor.query = null, actor.streamAbortController = null, actor.spawnBoardHash = void 0, streamingState.abortController.signal.aborted || streamingState.abortController.abort(teardownReason), typeof query?.close == "function" && query.close();
    try {
        await streamingState.loopPromise
    } catch {}
}
