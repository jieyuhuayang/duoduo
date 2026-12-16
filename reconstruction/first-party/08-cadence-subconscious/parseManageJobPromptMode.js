// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: parseManageJobPromptMode  (minified: cht, daemon.pretty.js:66139)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseManageJobPromptMode(value) {
    if (!lO(value)) {
        if (value === "append" || value === "override") return value;
        throw K6("prompt_mode", value, 'Send "append" or "override", or leave it out.')
    }
}
