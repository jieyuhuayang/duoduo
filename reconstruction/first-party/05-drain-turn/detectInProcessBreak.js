// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: detectInProcessBreak  (minified: $Se, daemon.pretty.js:65800)
// name: INFERRED — upstream's own spelling, from the __export block of v0.5.10..v0.9.0, followed to this release by the release pairing (maps/historical_daemon.json)
// since: v0.5.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function detectInProcessBreak(usage, skip) {
    if (!usage || skip) return !1;
    let cacheReadTokens = usage.cache_read_input_tokens ?? 0,
        cacheCreationTokens = usage.cache_creation_input_tokens ?? 0,
        cacheableTokens = cacheReadTokens + cacheCreationTokens;
    return cacheableTokens <= 0 ? !1 : cacheReadTokens / cacheableTokens < Umt
}
