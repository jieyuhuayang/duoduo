// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS  (minified: Bbt, daemon.pretty.js:92052)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var TAILCAT_PINNED_VERSION = "v0.8.0",
    sRe = 1,
    DASHBOARD_SHARE_DEFAULT_TTL_MINUTES = 60,
    DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS = {
        owner: 2,
        public: 20
    },
    rRe = "https://dashboard.openduo.app/",
    iRe = 2 ** 31 - 1,
    DashboardShareError = class extends Error {},
    oRe = 6;
