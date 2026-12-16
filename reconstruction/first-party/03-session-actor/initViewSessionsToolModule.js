// duoduo reconstruction — subsystem: 03-session-actor
// symbol: initViewSessionsToolModule  (minified: iW, daemon.pretty.js:66945)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// changelog v0.8.2 (high): `ManageSession` is now `ViewSessions`.
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var lke, cke, dke, fke, initViewSessionsToolModule = N(() => {
    "use strict";
    Qu();
    initLogLevelModule();
    initReservedMainAliasModule();
    _O();
    Fi();
    Ks();
    initJobManagerModule();
    lke = "ViewSessions", cke = "mcp__aladuo__ViewSessions", dke = "Call it with no argument to list every active session, your own marked (you): that is how you find a Notify target or your own session key.", fke = {
        session_key: _t.string().describe("Pass a session key to inspect that one session: its status, cwd and the filesystem paths behind it.").optional()
    }
});
