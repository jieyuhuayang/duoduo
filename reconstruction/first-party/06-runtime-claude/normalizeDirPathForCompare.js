// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: normalizeDirPathForCompare  (minified: XTe, daemon.pretty.js:73378)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.2 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function normalizeDirPathForCompare(dirPath) {
    let resolvedPath = l_.resolve(dirPath);
    return process.platform === "win32" ? resolvedPath.toLowerCase() : resolvedPath
}
