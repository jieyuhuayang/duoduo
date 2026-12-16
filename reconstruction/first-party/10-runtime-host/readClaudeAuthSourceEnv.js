// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: readClaudeAuthSourceEnv  (minified: IJ, daemon.pretty.js:90374)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.4.3 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 2 renamed — 1 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.3 (medium): refactor: simplify host onboarding auth flow
// changelog v0.9.1 (high): the `ALADUO_AUTH_SOURCE` alias
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function readClaudeAuthSourceEnv(env = process.env) {
    let ALADUOCLAUDEAUTHSOURCE = env.ALADUO_CLAUDE_AUTH_SOURCE;
    return ALADUOCLAUDEAUTHSOURCE && isClaudeAuthSource(ALADUOCLAUDEAUTHSOURCE) ? ALADUOCLAUDEAUTHSOURCE : void 0
}
