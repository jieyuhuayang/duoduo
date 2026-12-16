// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: drainRecordPath  (minified: fy, daemon.pretty.js:65812)
// name: INFERRED — upstream's own spelling, from the __export block of v0.2.0..v0.9.0, followed to this release by the release pairing (maps/historical_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function drainRecordPath(paths, sessionKey) {
    return H6.join(paths.usageDir, `${sanitizeDrainRecordSegment(sessionKey)}.jsonl`)
}
