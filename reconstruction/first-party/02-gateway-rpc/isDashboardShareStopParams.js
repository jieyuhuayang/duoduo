// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: isDashboardShareStopParams  (minified: Bq, daemon.pretty.js:33100)
// name: INFERRED — upstream's own spelling, confirmed against the published source @openduo/protocol@0.8.10 dashboard.ts (maps/published_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (high): `--stop [--owner | --public]` ends all shares or one kind.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isDashboardShareStopParams(params) {
    return params == null ? !0 : isRecord(params) ? params.kind === void 0 || params.kind === "owner" || params.kind === "public" : !1
}
