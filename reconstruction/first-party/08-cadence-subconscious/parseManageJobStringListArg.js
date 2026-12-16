// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: parseManageJobStringListArg  (minified: J6, daemon.pretty.js:66119)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 7 renamed — 0 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseManageJobStringListArg(argName, value) {
    let isStringArray = candidate => Array.isArray(candidate) && candidate.every(element => typeof element == "string"),
        makeError = () => buildUninterpretableArgError(argName, value, 'Send a JSON array of strings, such as ["Read", "Bash(git diff:*)"].');
    if (!isBlankOrNullArgValue(value)) {
        if (isStringArray(value)) return value;
        if (typeof value != "string") throw makeError();
        if (value.trim().startsWith("[")) {
            let parsedList;
            try {
                parsedList = JSON.parse(value)
            } catch {
                throw makeError()
            }
            if (!isStringArray(parsedList)) throw makeError();
            return parsedList
        }
        return splitListOutsideParens(value)
    }
}
