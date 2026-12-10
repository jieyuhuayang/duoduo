// duoduo reconstruction — subsystem: 02-gateway-rpc
// symbol: buildMainRoleContext  (minified: NAe, daemon.pretty.js:95914)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 6 renamed — 0 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (medium): The session is told when it becomes main and tells its owner in its own words.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildMainRoleContext(paths, bus, sessionIndex, finalSubscriberCount) {
    return {
        paths,
        sessionIndex,
        notify: (target, message) => deliverExternalSessionNotify(paths, bus, sessionIndex, {
            target,
            message,
            exact_key: !0,
            force: !0,
            source: "main-role"
        }, finalSubscriberCount)
    }
}
