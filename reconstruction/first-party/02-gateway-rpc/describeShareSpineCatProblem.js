// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: describeShareSpineCatProblem  (minified: PRe, daemon.pretty.js:92796)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 5 renamed — 0 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (medium): On an owner link a session's card opens a history drawer that reads its spine one UTC day at a time; a public link has no drawer.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function describeShareSpineCatProblem(params) {
    if (isRecord(params) && Object.hasOwn(params, "show")) {
        if (!vG(params.show) || !vG(params.date) || params.json !== !0) return `${IRe} Nothing was read.`;
        let extraShowKey = Object.keys(params).find(showKey => !Svt.includes(showKey));
        return extraShowKey === void 0 ? null : `${IRe} "${extraShowKey}" is not accepted beside "show". Nothing was read.`
    }
    if (!isRecord(params) || !vG(params.session) || params.json !== !0) return `${RRe} Nothing was read.`;
    let extraKey = Object.keys(params).find(paramKey => !TRe.includes(paramKey));
    return extraKey === void 0 ? null : `${RRe} "${extraKey}" is not accepted here. Nothing was read.`
}
