// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: checkGrokAvailability  (minified: Gc, daemon.pretty.js:64803)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.7.1 (high): Availability is checked against the Grok CLI you already have installed, and it fails closed: asking for Grok when Grok is not usable gives you a clear error, never a silent fall back to Claude.
// changelog v0.9.0 (high): Both Grok release channels (2.x and 1.0.x) are accepted — availability checks only that `grok --version` answers.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function checkGrokAvailability(binary = "grok") {
    return probeRuntimeCliVersion({
        label: "Grok CLI",
        runtime: "grok",
        binary,
        installHint: "Install the grok CLI and run 'grok login'."
    })
}
