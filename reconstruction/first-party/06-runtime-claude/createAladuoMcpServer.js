// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: createAladuoMcpServer  (minified: I_, daemon.pretty.js:82413)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.0, v0.4.0, v0.4.4, v0.5.2, v0.5.4, v0.8.0, v0.8.2, v0.8.7, v0.9.0 (maps/history_daemon.json)
// locals: 16 renamed — 0 from the code at the binding (rule), 16 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function createAladuoMcpServer(paths, options) {
    let isToolEnabled = toolName => !options.tools || options.tools.includes(toolName),
        server = new qD({
            name: "aladuo",
            version: "1.0.0"
        }, {
            capabilities: {
                tools: {}
            }
        }),
        toolMeta = Object.freeze({
            "anthropic/alwaysLoad": !0
        }),
        isJobSession = options.sessionContextKind === "job",
        isSystemSession = options.sessionContextKind === "meta" || options.sessionContextKind === "system";
    return !isSystemSession && isToolEnabled($y) && server.registerTool($y, {
        title: $y,
        description: isJobSession ? renderJobSessionToolDescription() : renderManageJobToolDescription(),
        inputSchema: isJobSession ? buildJobSessionInputSchema(options.callerRuntime) : buildManageJobInputSchema(options.callerRuntime),
        _meta: toolMeta
    }, async args => ({
        content: [{
            type: "text",
            text: await runManageJobTool(args, {
                paths,
                sessionKey: options.sessionKey,
                callerJobCron: options.callerJobCron,
                callerRuntime: options.callerRuntime,
                bus: options.bus
            })
        }]
    })), !isSystemSession && isToolEnabled(Ny) && server.registerTool(Ny, {
        title: Ny,
        description: isJobSession ? CO : PO,
        inputSchema: isJobSession ? AO : $O,
        _meta: toolMeta
    }, async args => ({
        content: [{
            type: "text",
            text: await runRemindDuoduoTool(args, {
                paths,
                sessionKey: options.sessionKey,
                sessionContextKind: options.sessionContextKind
            })
        }]
    })), isToolEnabled(Ay) && server.registerTool(Ay, {
        title: Ay,
        description: IO,
        inputSchema: TO,
        _meta: toolMeta
    }, async args => ({
        content: [{
            type: "text",
            text: await runViewSessionsTool(args, {
                paths,
                sessionKey: options.sessionKey,
                getSessionStatus: options.getSessionStatus,
                finalSubscriberCount: options.finalSubscriberCount
            })
        }]
    })), options.sessionContextKind === "foreground" && isToolEnabled(jy) && server.registerTool(jy, {
        title: jy,
        description: OO,
        inputSchema: NO,
        _meta: toolMeta
    }, async args => ({
        content: [{
            type: "text",
            text: await runQueueOutboundAttachmentTool(args, {
                paths,
                sessionKey: options.sessionKey
            })
        }]
    })), options.sessionContextKind === "foreground" && isToolEnabled(va) && server.registerTool(va, {
        title: va,
        description: e6,
        inputSchema: YC,
        _meta: toolMeta
    }, async (args, extra) => isAgySubagentToolCall(extra._meta) ? {
        content: [{
            type: "text",
            text: ZC
        }],
        isError: !0
    } : {
        content: [{
            type: "text",
            text: await runSkipTool(args, {
                paths,
                bus: options.bus,
                sessionKey: options.sessionKey
            })
        }]
    }), isToolEnabled(Uy) && server.registerTool(Uy, {
        title: Uy,
        description: renderNotifyToolDescription({
            sessionKey: options.sessionKey,
            sessionContextKind: options.sessionContextKind
        }),
        inputSchema: buildNotifyInputSchema({
            sessionKey: options.sessionKey,
            sessionContextKind: options.sessionContextKind
        }),
        _meta: toolMeta
    }, async args => {
        let resultText = await runNotifyTool(args, {
            paths,
            bus: options.bus,
            sessionKey: options.sessionKey,
            sessionContextKind: options.sessionContextKind,
            notifyDepth: options.notifyDepth,
            jobScheduleType: options.jobScheduleType,
            resolveMain: options.resolveMain,
            finalSubscriberCount: options.finalSubscriberCount
        });
        return resultText.startsWith("Error:") || options.onNotifyCalled?.(), {
            content: [{
                type: "text",
                text: resultText
            }]
        }
    }), {
        type: "sdk",
        name: "aladuo",
        instance: server
    }
}
