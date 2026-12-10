// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: writeAgyAgentDefinitions  (minified: Pht, daemon.pretty.js:65896)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): Sessions run with code-owned agent allowlists that remove scheduling, workflow, swarm and self-defined subagent built-ins while keeping one shipped helper subagent; ... subagents cannot call `Skip`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function writeAgyAgentDefinitions(agentsDir) {
    let sessionDir = Ty.join(agentsDir, formatAgyAgentName("session")),
        bridge = TW();
    await writeFileAtomic(Ty.join(sessionDir, "agent.md"), jW({
        name: formatAgyAgentName("session"),
        description: "duoduo channel, job and system session agent.",
        tools: vke,
        agents: [_ke],
        mcpServers: [{
            name: AGY_JOBS_SERVER_NAME,
            command: bridge.command,
            args: bridge.args
        }]
    })), await writeFileAtomic(Ty.join(sessionDir, _ke), jW({
        name: "helper",
        description: "General helper subagent for delegated tasks.",
        tools: Iht
    })), await writeFileAtomic(Ty.join(agentsDir, formatAgyAgentName("partition"), "agent.md"), jW({
        name: formatAgyAgentName("partition"),
        description: "duoduo subconscious partition agent.",
        tools: Rht
    }))
}
