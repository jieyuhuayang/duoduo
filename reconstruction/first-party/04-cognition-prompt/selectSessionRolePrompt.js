// duoduo reconstruction — subsystem: 04-cognition-prompt
// symbol: selectSessionRolePrompt  (minified: ZCe, daemon.pretty.js:85076)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): **Every channel session gets a role.** The session aliased `main` reads a short main-role text, every other channel session a member-role text.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function selectSessionRolePrompt(sessionKey, resolveMain) {
    if (classifySessionKey(sessionKey) !== "channel") return;
    let mainState = resolveMain(),
        role = mainState.state === "held" && mainState.session_key === sessionKey ? "main" : "member";
    return resolveRolePromptText(role)
}
