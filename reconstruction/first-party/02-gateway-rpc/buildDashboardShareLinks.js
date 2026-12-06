// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: buildDashboardShareLinks  (minified: ryt, daemon.pretty.js:91413)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.9 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.9 (high): `duoduo dashboard share [--ttl <min>]` opens a temporary tunnel through tailcat to the daemon's read-only port and prints a browser link plus Feishu and Lark sidebar links
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildDashboardShareLinks(webUrl) {
    let encodedUrl = encodeURIComponent(webUrl);
    return {
        web: webUrl,
        feishu: `https://applink.feishu.cn/client/web_url/open?mode=sidebar-semi&url=${encodedUrl}`,
        lark: `https://applink.larksuite.com/client/web_url/open?mode=sidebar-semi&url=${encodedUrl}`
    }
}
