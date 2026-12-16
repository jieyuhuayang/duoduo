// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: resolveAdditionalDirClaudeMdAutoload  (minified: Rkt, daemon.pretty.js:72820)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.2 (medium): Before v0.5.2 the directive was silently inert under `additionalDirectories`, so anything referenced there did not reach the system prompt.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveAdditionalDirClaudeMdAutoload(runtime, boardFile) {
    if (!(runtime !== "claude" || !boardFile?.content.trim())) return !1
}
