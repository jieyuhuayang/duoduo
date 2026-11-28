// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: createShareRequestCoalescer  (minified: IA, daemon.pretty.js:91934)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 10 renamed — 1 from the code at the binding (rule), 9 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createShareRequestCoalescer() {
    let queueTail = Promise.resolve(),
        map = new Map;
    return (requestKey, waiter, runRequest) => {
        let pending = map.get(requestKey);
        if (pending) return pending.waiters.push(waiter), pending.run;
        let waiters = [waiter],
            run = queueTail.then(() => new Promise(resolveTick => setImmediate(resolveTick))).then(() => waiters.some(candidate => candidate.live() && candidate.connected()) ? runRequest() : Iyt);
        return queueTail = run.catch(() => {}), map.set(requestKey, {
            run,
            waiters
        }), run.finally(() => map.delete(requestKey)).catch(() => {}), run
    }
}
