// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: writeAgyAgentFiles  (minified: Tht, daemon.pretty.js:65888)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 1 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): Sessions run with code-owned agent allowlists that remove scheduling, workflow, swarm and self-defined subagent built-ins while keeping one shipped helper subagent; ... subagents cannot call `Skip`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function writeAgyAgentFiles(runtimeDir) {
    let agentsDir = Ty.join(resolveAgyRuntimeDir(runtimeDir), ".agents", "agents");
    try {
        await writeAgyAgentDefinitions(agentsDir), fO = void 0
    } catch (err) {
        fO = `agy is unavailable: duoduo could not write its agy agent files under ${agentsDir} (${err instanceof Error?err.message:String(err)}). Without them agy would run with every built-in tool. Fix the directory, then restart the daemon.`
    }
}
