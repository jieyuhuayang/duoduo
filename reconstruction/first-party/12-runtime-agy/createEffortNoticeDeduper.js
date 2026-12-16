// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: createEffortNoticeDeduper  (minified: Hwe, daemon.pretty.js:63493)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 1 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Unsupported stored effort levels no longer block turns.** On Grok and Agy, when a session's stored effort level is not offered by the runtime, the turn runs at the runtime's own default and the session is told once per model and level.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createEffortNoticeDeduper() {
    let lastKey;
    return {
        take: notice => {
            let serialized = JSON.stringify([notice.model ?? null, notice.requested]);
            if (serialized !== lastKey) return lastKey = serialized, renderEffortNoticeText(notice)
        },
        clear: () => {
            lastKey = void 0
        }
    }
}
