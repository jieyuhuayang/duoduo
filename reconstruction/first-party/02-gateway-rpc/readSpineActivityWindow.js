// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: readSpineActivityWindow  (minified: REe, daemon.pretty.js:91959)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 8 renamed — 1 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): The signal strip is replaced by one lane per actor that moved in the last 15 minutes or hour
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function readSpineActivityWindow(paths, window, now = new Date) {
    let fromMs = now.getTime() - Cyt[window],
        date = new Date(fromMs),
        todayDay = now.toISOString().slice(0, 10),
        fromDay = date.toISOString().slice(0, 10),
        events = [];
    return !await wEe(paths, `${todayDay}.jsonl`, fromMs, events) && fromDay !== todayDay && await wEe(paths, `${fromDay}.jsonl`, fromMs, events), {
        from: date.toISOString(),
        to: now.toISOString(),
        events: events.reverse()
    }
}
