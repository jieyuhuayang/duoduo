// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: buildNotifyInputSchema  (minified: Oke, daemon.pretty.js:67304)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.5.1, v0.5.4, v0.8.0, v0.8.2, v0.8.4, v0.8.7, v0.9.0 (maps/history_daemon.json)
// locals: 5 renamed — 2 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.1 (high): adds `correlation_id` / `reply_to` fields to the Notify MCP tool
// changelog v0.8.7 (high): **Main session.** One channel session holds the alias `main`; Notify takes `main` as an explicit target and resolves it at each delivery.
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildNotifyInputSchema(ctx) {
    let {
        sessionKey,
        sessionContextKind
    } = ctx, contextKind = sessionContextKind ?? (isJobSessionKeyKind(sessionKey) ? "job" : "foreground"), schema = {
        notify_content: _t.string().describe(Uht)
    };
    return contextKind === "job" ? schema.target_session_key = _t.string().optional().describe("Omit it to reach your owner, the session that created this job. Otherwise a session key or display-name alias; `main` is the main session. ViewSessions with no argument lists them.") : schema.target_session_key = _t.string().describe(qht), (contextKind === "job" || contextKind === "foreground") && (schema.correlation_id = _t.string().optional().describe("Optional label when you expect a reply; the responder echoes it in reply_to."), schema.reply_to = _t.string().optional().describe("The correlation_id of the request you are answering; never invent one.")), contextKind === "foreground" && (schema.in_reply_to = _t.string().optional().describe("The id of the mail you are answering, when the message you received gave one.")), schema
}
