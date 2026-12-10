// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: groupNotifyTargetCandidates  (minified: nJ, daemon.pretty.js:67723)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.4.0, v0.5.0, v0.6.2 (maps/history_daemon.json)
// locals: 20 renamed — 0 from the code at the binding (rule), 20 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.5.0 (medium): Notify "target not found" error now matches candidates scope-aware (session_key prefix + channel kind)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function groupNotifyTargetCandidates(target, sessionStates, displayNames, sessionDetails) {
    let entries = Cgt(sessionStates, displayNames, sessionDetails),
        targetIsForeground = target ? hk(target) : !0,
        nearMisses = target ? Ngt(target, entries) : [],
        closest = nearMisses.filter(match => hk(match.entry.session_key) === targetIsForeground),
        crossClassNearMisses = nearMisses.filter(match => hk(match.entry.session_key) !== targetIsForeground),
        matchedKeys = new Set([...closest.map(match => match.entry.session_key), ...crossClassNearMisses.map(match => match.entry.session_key)]),
        remaining = entries.filter(entry => !matchedKeys.has(entry.session_key)),
        otherForeground = Yke(remaining.filter(entry => hk(entry.session_key))).slice(0, 3),
        backgroundPeers = Yke(remaining.filter(entry => !hk(entry.session_key))).slice(0, 2);
    return {
        closest,
        crossClassNearMisses,
        otherForeground,
        backgroundPeers
    }
}
