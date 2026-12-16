// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: ensureIngestChannelDescriptor  (minified: Lpe, daemon.pretty.js:88240)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.7.0 (maps/history_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function ensureIngestChannelDescriptor(e, t, n) {
    if (!(!n || Kot.has(t))) {
        if (t.toLowerCase() === qr) {
            logWarnMessage(`[gateway] refusing to auto-create a channel descriptor for reserved kind "${t}" (channel_id="${n}") — ${qr} names the global config file`);
            return
        }
        isValidChannelId(n) && await ipe(e, {
            channel_id: n,
            channel_kind: t
        })
    }
}
