// duoduo reconstruction — subsystem: 03-session-actor
// symbol: ensureSessionMailboxPendingDir  (minified: qtt, daemon.pretty.js:34093)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.3.1 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 3 renamed — 1 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.3.1 (medium): Cross-cutting runtime I/O optimizations — caching, append-only mailbox, sharded registry, and lazy reads across hot paths.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function ensureSessionMailboxPendingDir(paths, sessionKey) {
    let sessionMailboxPendingDir = resolveSessionMailboxPendingDir(paths, sessionKey);
    return await ensureDirectoryExists(sessionMailboxPendingDir), sessionMailboxPendingDir
}
