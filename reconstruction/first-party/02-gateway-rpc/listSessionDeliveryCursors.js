// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: listSessionDeliveryCursors  (minified: Gwe, daemon.pretty.js:66274)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.8.10 (maps/history_daemon.json)
// locals: 11 renamed — 3 from the code at the binding (rule), 8 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function listSessionDeliveryCursors(paths, sessionKey, options) {
    let cursorsDir = Hwe.join(resolveSessionDir(paths, sessionKey), vpt),
        fileNames;
    try {
        fileNames = await Wwe.readdir(cursorsDir)
    } catch {
        return []
    }
    let cursors = [];
    for (let fileName of fileNames) {
        if (!fileName.endsWith(".json")) continue;
        let consumerId;
        try {
            let content = await Wwe.readFile(Hwe.join(cursorsDir, fileName), "utf8"),
                parsed = JSON.parse(content);
            if (typeof parsed.consumer_id != "string") continue;
            consumerId = parsed.consumer_id
        } catch {
            continue
        }
        let deliveryCursorWithTelemetry = await loadDeliveryCursorWithTelemetry(paths, sessionKey, consumerId, options);
        deliveryCursorWithTelemetry && cursors.push({
            consumerId,
            updatedAt: deliveryCursorWithTelemetry.updated_at,
            effective: xS(deliveryCursorWithTelemetry)
        })
    }
    return cursors
}
