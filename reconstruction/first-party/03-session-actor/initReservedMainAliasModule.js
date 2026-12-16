// duoduo reconstruction — subsystem: 03-session-actor
// symbol: initReservedMainAliasModule  (minified: yr, daemon.pretty.js:37095)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.0, v0.5.10, v0.7.0, v0.8.7 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): A channel session can no longer take `main` as its display name any other way.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Nv, epe, SI, initReservedMainAliasModule = N(() => {
    "use strict";
    Nv = Hn(za(), 1);
    initChannelConfigFrontmatterModule();
    Pr();
    $r();
    Fi();
    initSessionLockAndArchivingModule();
    initLogLevelModule();
    ir();
    epe = null;
    SI = class extends Error {
        constructor(sessionKey) {
            super(`"${An}" is reserved for the main session and only session.set_alias may set or clear it (session ${sessionKey}).`), this.name = "ReservedMainAliasError"
        }
    }
});
