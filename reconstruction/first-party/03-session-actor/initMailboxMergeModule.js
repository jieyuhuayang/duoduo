// duoduo reconstruction — subsystem: 03-session-actor
// symbol: initMailboxMergeModule  (minified: yf, daemon.pretty.js:34255)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.6 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var rI, Ftt, hce, initMailboxMergeModule = N(() => {
    "use strict";
    $r();
    Pr();
    pq();
    initLogLevelModule();
    Fi();
    initSessionLockAndArchivingModule();
    mce();
    Fi();
    rI = class extends Error {
        cause;
        constructor(cause) {
            super(`mailbox merge top-level inbox read failed: ${cause instanceof Error?cause.message:String(cause)}`), this.name = "MailboxMergeReadError", this.cause = cause
        }
    };
    Ftt = 16, hce = 0
});
