// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: checkMainAliasCallerAuthority  (minified: vmt, daemon.pretty.js:90541)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 6 renamed — 2 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): A channel session can no longer take `main` as its display name any other way. Elsewhere `duoduo session alias <key> main --move` sets or moves it.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function checkMainAliasCallerAuthority(params, sessionKey, mainSession) {
    if (!(params.caller_in_session === !0 || params.caller_session !== void 0)) return null;
    let sessionAliasCommand = formatSessionAliasCommand(sessionKey, params.display_name, params.move === !0),
        trimmed = params.caller_session?.trim();
    if (!trimmed) return {
        ok: !1,
        reason: "no_caller",
        session_key: sessionKey,
        error: `Changing which session is main is refused here: this command ran inside a session that could not be identified. Nothing was changed. Ask the owner to run it from their own terminal: ${sessionAliasCommand}`
    };
    if (mainSession.state === "held" && mainSession.session_key === trimmed) return null;
    let mainLabel = mainSession.state === "held" ? `the current main session (${mainSession.session_key})` : "the current main session";
    return {
        ok: !1,
        reason: "not_main",
        session_key: sessionKey,
        error: `Only ${mainLabel} or the owner from their own terminal can change which session is main. Nothing was changed. Ask the owner to run it from their own terminal: ${sessionAliasCommand}`
    }
}
