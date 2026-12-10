// duoduo reconstruction — subsystem: 03-session-actor
// symbol: initViewSessionsToolModule  (minified: fk, daemon.pretty.js:67197)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// changelog v0.8.2 (high): `ManageSession` is now `ViewSessions`.
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Ay, Vke, IO, TO, initViewSessionsToolModule = $(() => {
    "use strict";
    Zc();
    initLogLevelModule();
    initReservedMainAliasModule();
    RO();
    ii();
    ga();
    initJobManagerModule();
    Ay = "ViewSessions", Vke = "mcp__aladuo__ViewSessions", IO = "Call it with no argument to list every active session, your own marked (you): that is how you find a Notify target or your own session key.", TO = {
        session_key: $t.string().describe("Pass a session key to inspect that one session: its status, cwd and the filesystem paths behind it.").optional()
    }
});
