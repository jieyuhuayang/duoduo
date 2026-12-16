// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: checkCodexAvailability  (minified: Wc, daemon.pretty.js:63612)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.8.9, v0.9.1 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (high): Preflight check for codex CLI availability
// changelog v0.8.9 (high): A codex that is installed counts as available; one that is not signed in reports its own authentication error on the first turn.
// changelog v0.9.1 (medium): A codex probe that timed out was reported as "not installed".
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function checkCodexAvailability(codexBinary = "codex") {
    return probeRuntimeCliVersion({
        label: "Codex CLI",
        runtime: "codex",
        binary: codexBinary,
        installHint: "Install it from https://github.com/openai/codex and run 'codex login'."
    })
}
