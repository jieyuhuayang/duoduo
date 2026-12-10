// duoduo reconstruction — subsystem: 00-daemon-entry
// symbol: registerSessionMcpRoute  (minified: TIe, daemon.pretty.js:94368)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 7 renamed — 0 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (medium): **Grok runtime over standard MCP and client hook enforcement.** Grok tools now run through a per-session MCP endpoint on the daemon's unix socket instead of the removed x.ai reverse channel
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function registerSessionMcpRoute(app, mcpRegistry) {
    app.post("/mcp", async (request, reply) => {
        let createServer = mcpRegistry.resolve(HSt(request.headers.authorization));
        if (!createServer) return reply.code(401).send();
        let mcpServer = createServer(),
            transport = new tD({
                sessionIdGenerator: void 0,
                enableJsonResponse: !0
            });
        reply.hijack(), reply.raw.on("close", () => {
            transport.close(), mcpServer.close()
        }), await mcpServer.connect(transport), await transport.handleRequest(request.raw, reply.raw, request.body)
    })
}
