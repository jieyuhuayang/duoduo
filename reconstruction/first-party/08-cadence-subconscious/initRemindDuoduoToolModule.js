// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: initRemindDuoduoToolModule  (minified: pk, daemon.pretty.js:67243)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// changelog v0.8.2 (high): `Wake` is now `RemindDuoduo`
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Ny, Wke, PO, $O, CO, AO, initRemindDuoduoToolModule = $(() => {
    "use strict";
    Zc();
    initLogLevelModule();
    initJobManagerModule();
    Ny = "RemindDuoduo", Wke = "mcp__aladuo__RemindDuoduo", PO = "Schedule one future turn of this session. Write `context` for a turn that remembers nothing: why you must return, the first action, and where the current evidence lives.", $O = {
        when: $t.string(),
        context: $t.string()
    }, CO = "Give this job one more run at `when` (`@in 30m`, or a future ISO timestamp with an explicit\nzone). Call it before this run ends.", AO = {
        when: $t.string()
    }
});
