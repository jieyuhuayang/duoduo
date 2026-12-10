// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: isDashboardShareParams  (minified: qI, daemon.pretty.js:33104)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (medium): `duoduo dashboard share [--ttl <min>]` opens a temporary tunnel through tailcat to the daemon's read-only port and prints a browser link plus Feishu and Lark sidebar links
// changelog v0.8.10 (medium): `--max-viewers <n>` limits viewers at once
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function isDashboardShareParams(params) {
    if (params == null) return !0;
    if (!isRecord(params)) return !1;
    let isOptionalPositiveInt = value => value === void 0 || typeof value == "number" && Number.isSafeInteger(value) && value > 0;
    return isOptionalPositiveInt(params.ttl_minutes) && isOptionalPositiveInt(params.max_viewers)
}
