// duoduo reconstruction — subsystem: 03-session-actor
// symbol: resolveMainSession  (minified: Dv, daemon.pretty.js:32810)
// name: INFERRED — upstream's own spelling, confirmed against the published source @openduo/protocol@0.8.6 main-session.ts (maps/published_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): **Main session.** One channel session holds the alias `main`; Notify takes `main` as an explicit target and resolves it at each delivery.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveMainSession(entries) {
    let candidateKeys = new Set;
    for (let entry of entries) isMainSessionCandidate(entry) && candidateKeys.add(entry.session_key);
    let sortedKeys = [...candidateKeys].sort();
    return sortedKeys.length === 0 ? {
        state: "absent"
    } : sortedKeys.length === 1 ? {
        state: "held",
        session_key: sortedKeys[0]
    } : {
        state: "ambiguous",
        candidates: sortedKeys
    }
}
