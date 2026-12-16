// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: parseManageJobBooleanArg  (minified: uht, daemon.pretty.js:66098)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseManageJobBooleanArg(argName, value) {
    if (!isBlankOrNullArgValue(value)) {
        if (typeof value == "boolean") return value;
        if (typeof value == "string") {
            let lowered = value.trim().toLowerCase();
            if (lowered === "true") return !0;
            if (lowered === "false") return !1
        }
        throw buildUninterpretableArgError(argName, value, "Send the boolean true or false.")
    }
}
