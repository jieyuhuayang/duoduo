// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: renderDashboardShareNotice  (minified: pEe, daemon.pretty.js:91613)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.10 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.10 (high): wrong PINs lock the link; the main session is told of lockouts and new viewers.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function renderDashboardShareNotice(notice) {
    let shareLabel = `a ${notice.kind} dashboard share of this host`,
        dueSuffix = notice.expires_at ? ` (due to end at ${notice.expires_at})` : "";
    switch (notice.event) {
        case "pin_lockout":
            return [`Five wrong PINs were entered on the link of ${shareLabel}${dueSuffix}, so the daemon ended the share.`, "The link and its PIN no longer work. Nothing else on the host changed.", "It may have been someone guessing the PIN, or someone who has the link mistyping it.", "Tell the owner in your own words that the share was ended and why.", "If they still want to share, start a new share: it gets a new link and a new PIN."].join(`
`);
        case "tunnel_lost":
            return [`The tunnel of ${shareLabel}${dueSuffix} stopped while the share was still live.`, "The daemon closed the share and removed its socket, so the link no longer reaches the host.", "The tunnel process may still be running without its watcher: check this host for leftover `tailcat serve` processes and end any that no running share owns.", "Tell the owner in your own words that the share stopped early, and start a new share if they still want one."].join(`
`);
        case "probe":
            return [`A request on the link of ${shareLabel}${dueSuffix} asked for something the public view never serves.`, "The daemon refused it and answered nothing; the share is still live.", "Tell the owner in your own words. If they did not expect this, stop the share with `duoduo dashboard share --stop`."].join(`
`)
    }
}
