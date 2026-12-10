// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: parseAgyConfigOptions  (minified: LW, daemon.pretty.js:65941)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 9 renamed — 0 from the code at the binding (rule), 9 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Unsupported stored effort levels no longer block turns.** On Grok and Agy, when a session's stored effort level is not offered by the runtime, the turn runs at the runtime's own default and the session is told once per model and level.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseAgyConfigOptions(response) {
    let result = coerceToPlainObject(response.result),
        configOptions = Array.isArray(result.configOptions) ? result.configOptions : [],
        parsed = {};
    for (let optionEntry of configOptions) {
        let option = coerceToPlainObject(optionEntry),
            currentValue = typeof option.currentValue == "string" ? option.currentValue : void 0;
        option.id === "model" && (parsed.model = currentValue), option.id === "thought_level" && (parsed.thoughtLevel = currentValue, parsed.offeredLevels = (Array.isArray(option.options) ? option.options : []).map(choice => coerceToPlainObject(choice).value).filter(value => typeof value == "string"))
    }
    return parsed
}
