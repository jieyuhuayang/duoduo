// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: splitListOutsideParens  (minified: lht, daemon.pretty.js:66110)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function splitListOutsideParens(e) {
    let t = [],
        n = 0,
        r = "";
    for (let i of e) i === "(" && (n += 1), i === ")" && n > 0 && (n -= 1), n === 0 && (i === "," || i === `
`) ? (t.push(r), r = "") : r += i;
    return t.push(r), t.map(i => i.trim()).filter(i => i.length > 0)
}
