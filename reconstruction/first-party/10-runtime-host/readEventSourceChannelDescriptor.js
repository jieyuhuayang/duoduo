// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: readEventSourceChannelDescriptor  (minified: spe, daemon.pretty.js:37314)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function readEventSourceChannelDescriptor(paths, event) {
    let {
        source
    } = event, channelId;
    if (source.channel_id) channelId = source.channel_id;
    else return source.kind === "rpc" || source.kind === "ws", null;
    return channelId ? readChannelDescriptor(paths, channelId) : null
}
