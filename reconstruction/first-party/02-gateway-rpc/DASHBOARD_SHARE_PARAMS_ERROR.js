// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: DASHBOARD_SHARE_PARAMS_ERROR  (minified: e$e, daemon.pretty.js:93228)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Ixt = new Set(["rpc", "ws"]),
    QPe = new Set(["system.status", "usage.get", "job.list", "spine.tail", "spine.activity", "system.runtime.info", "system.config"]),
    DASHBOARD_SHARE_PARAMS_ERROR = "Invalid params: ttl_minutes and max_viewers must each be a positive integer when given",
    READ_ONLY_METHOD_ERROR = {
        code: -32601,
        message: "Method not available on read-only endpoint"
    },
    Txt = new Set(["/healthz", "/readyz", "/dashboard"]);
