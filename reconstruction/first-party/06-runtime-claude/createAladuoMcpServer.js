// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: createAladuoMcpServer  (minified: Qy, daemon.pretty.js:81473)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 10 renamed — 3 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createAladuoMcpServer(paths, options) {
    let {
        tools,
        ...rest
    } = options, server = new EN({
        name: "aladuo",
        version: "1.0.0"
    }, {
        capabilities: {
            tools: {}
        }
    }), toolMeta = Object.freeze({
        "anthropic/alwaysLoad": !0
    }), offeredToolSpecs = listOfferedToolSpecs({
        ...rest,
        paths
    }, tools);
    for (let toolSpec of offeredToolSpecs) server.registerTool(toolSpec.name, {
        title: toolSpec.name,
        description: toolSpec.description,
        inputSchema: toolSpec.shape,
        _meta: toolMeta
    }, async (toolArgs, extra) => toolSpec.name === el && isAgySubagentToolCall(extra._meta) ? {
        content: [{
            type: "text",
            text: YP
        }],
        isError: !0
    } : {
        content: [{
            type: "text",
            text: await toolSpec.call(toolArgs)
        }]
    });
    return {
        type: "sdk",
        name: "aladuo",
        instance: server
    }
}
