// duoduo reconstruction — subsystem: 03-session-actor
// symbol: isMainSessionCandidate  (minified: jce, daemon.pretty.js:32806)
// name: INFERRED — upstream's own spelling, confirmed against the published source @openduo/protocol@0.8.6 main-session.ts (maps/published_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (medium): **Main session.** One channel session holds the alias `main`; Notify takes `main` as an explicit target and resolves it at each delivery.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isMainSessionCandidate(entry) {
    return classifySessionKey(entry.session_key) === "channel" && typeof entry.display_name == "string" && entry.display_name.trim() === Vn
}
