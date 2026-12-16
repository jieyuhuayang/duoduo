// duoduo reconstruction — subsystem: 03-session-actor
// symbol: runViewSessionsTool  (minified: pke, daemon.pretty.js:66933)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.4.0, v0.5.0, v0.5.2, v0.8.2, v0.8.7 (maps/history_daemon.json)
// locals: 6 renamed — 3 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.2 (high): `ManageSession` is now `ViewSessions`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function runViewSessionsTool(input, ctx) {
    let {
        paths,
        sessionKey
    } = ctx;
    try {
        let targetSessionKey = input && typeof input.session_key == "string" ? input.session_key.trim() : "";
        return targetSessionKey.length === 0 ? await renderActiveSessionsListing(paths, ctx.finalSubscriberCount, sessionKey) : await renderViewSessionDetail(paths, targetSessionKey, ctx.getSessionStatus)
    } catch (err) {
        return logErrorMessage("[ViewSessions] Tool execution failed", err), `Error: ${err instanceof Error?err.message:String(err)}`
    }
}
