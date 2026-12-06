// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: formatSessionAliasCommand  (minified: Qxe, daemon.pretty.js:91191)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): Elsewhere `duoduo session alias <key> main --move` sets or moves it.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function formatSessionAliasCommand(sessionKey, displayName, move) {
    if (displayName === null || displayName.trim().length === 0) return `duoduo session alias ${sessionKey} --clear`;
    let trimmed = displayName.trim();
    return trimmed === Vn ? `duoduo session alias ${sessionKey} ${Vn}${move?" --move":""}` : `duoduo session alias ${sessionKey} ${JSON.stringify(trimmed)}`
}
