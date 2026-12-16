// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: buildBaseInstructions  (minified: Qwe, daemon.pretty.js:63662)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.5.1, v0.9.1 (maps/history_daemon.json)
// locals: 2 renamed — 0 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (medium): feat(codex): Codex app-server adapter (Phase 1) for running job sessions on GPT-5.4
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildBaseInstructions(runnerSystemPrompt) {
    let sections = [];
    if (runnerSystemPrompt && sections.push(`## Runner System Prompt

${runnerSystemPrompt}`), sections.length !== 0) return ["<aladuo:system-context>", "The following is injected by the duoduo runtime. It is NOT part of the project codebase.", "", ...sections, "</aladuo:system-context>"].join(`
`)
}
