// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: buildCodexDynamicTools  (minified: RN, daemon.pretty.js:81520)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (high): Dynamic tools bridge: aladuo MCP tools available to Codex sessions
// changelog v0.5.1 (high): Codex foreground: register missing tools (`Skip`, `QueueOutboundAttachment`)
// changelog v0.8.7 (medium): **Skip texts name what was withheld.** The Skip tool and the notice after a skipped turn now say that the turn's text reply was not delivered, rather than everything the turn did; tool calls before Skip, such as a `send`, still take effect.
// changelog v0.9.0 (medium): **Codex `Notify` loop guard reads live depth.** ... tool calls now read the current turn's depth each time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildCodexDynamicTools(context) {
    return listOfferedToolSpecs({
        ...context,
        callerRuntime: "codex"
    }).map(spec => ({
        name: spec.name,
        description: spec.description,
        inputSchema: buildToolInputJsonSchema(spec.shape),
        handler: async toolInput => {
            let callResult = await spec.call(toolInput);
            return {
                success: !isToolErrorResultText(callResult),
                text: callResult
            }
        }
    }))
}
