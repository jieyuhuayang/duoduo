// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: checkAgyAvailability  (minified: Kc, daemon.pretty.js:65356)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 1 renamed — 0 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Agy runtime (`runtime: agy`).** Google Antigravity CLI (`agy acp`) is auto-detected when `agy` is on the daemon's PATH and can be selected for channels, jobs, subconscious partitions, or `ALADUO_DEFAULT_RUNTIME=agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function checkAgyAvailability(binary = "agy") {
    return sO ? {
        ok: !1,
        reason: sO
    } : probeRuntimeCliVersion({
        label: "agy CLI",
        runtime: "agy",
        binary,
        installHint: "Install the Antigravity CLI and log in with 'agy'."
    })
}
