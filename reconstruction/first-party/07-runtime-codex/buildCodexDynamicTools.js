// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: buildCodexDynamicTools  (minified: BD, daemon.pretty.js:82571)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.4.4 — first release whose bundle holds this declaration; body changed in v0.5.1, v0.5.4, v0.8.0, v0.8.2, v0.8.7, v0.9.0 (maps/history_daemon.json)
// locals: 18 renamed — 0 from the code at the binding (rule), 18 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (high): Dynamic tools bridge: aladuo MCP tools available to Codex sessions
// changelog v0.5.1 (high): Codex foreground: register missing tools (`Skip`, `QueueOutboundAttachment`)
// changelog v0.8.7 (medium): **Skip texts name what was withheld.** The Skip tool and the notice after a skipped turn now say that the turn's text reply was not delivered, rather than everything the turn did; tool calls before Skip, such as a `send`, still take effect.
// changelog v0.9.0 (medium): **Codex `Notify` loop guard reads live depth.** ... tool calls now read the current turn's depth each time.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function buildCodexDynamicTools(ctx) {
    let tools = [],
        isJob = ctx.sessionContextKind === "job",
        runtime = "codex",
        isMetaOrSystem = ctx.sessionContextKind === "meta" || ctx.sessionContextKind === "system";
    if (!isMetaOrSystem) {
        let jobInputSchema = isJob ? buildJobSessionInputSchema(runtime) : buildManageJobInputSchema(runtime);
        tools.push({
            name: $y,
            description: isJob ? renderJobSessionToolDescription() : renderManageJobToolDescription(),
            inputSchema: buildCodexStringInputSchema(jobInputSchema),
            handler: async input => {
                let output = await runManageJobTool(input, {
                    paths: ctx.paths,
                    sessionKey: ctx.sessionKey,
                    callerJobCron: ctx.callerJobCron,
                    callerRuntime: runtime,
                    bus: ctx.bus
                });
                return {
                    success: !output.startsWith("Error:"),
                    text: output
                }
            }
        })
    }
    return tools.push({
        name: Ay,
        description: IO,
        inputSchema: buildCodexStringInputSchema(TO),
        handler: async input => {
            let output = await runViewSessionsTool(input, {
                paths: ctx.paths,
                sessionKey: ctx.sessionKey,
                getSessionStatus: ctx.getSessionStatus,
                finalSubscriberCount: ctx.finalSubscriberCount
            });
            return {
                success: !output.startsWith("Error:"),
                text: output
            }
        }
    }), tools.push({
        name: Uy,
        description: renderNotifyToolDescription({
            sessionKey: ctx.sessionKey,
            sessionContextKind: ctx.sessionContextKind
        }),
        inputSchema: buildCodexStringInputSchema(buildNotifyInputSchema({
            sessionKey: ctx.sessionKey,
            sessionContextKind: ctx.sessionContextKind
        })),
        handler: async input => {
            let output = await runNotifyTool(input, {
                paths: ctx.paths,
                bus: ctx.bus,
                sessionKey: ctx.sessionKey,
                sessionContextKind: ctx.sessionContextKind,
                notifyDepth: ctx.getNotifyDepth?.() ?? 0,
                jobScheduleType: ctx.jobScheduleType,
                resolveMain: ctx.resolveMain,
                finalSubscriberCount: ctx.finalSubscriberCount
            });
            return output.startsWith("Error:") || ctx.onNotifyCalled?.(), {
                success: !output.startsWith("Error:"),
                text: output
            }
        }
    }), ctx.sessionContextKind === "foreground" && (tools.push({
        name: jy,
        description: OO,
        inputSchema: buildCodexStringInputSchema(NO),
        handler: async input => {
            let output = await runQueueOutboundAttachmentTool(input, {
                paths: ctx.paths,
                sessionKey: ctx.sessionKey
            });
            return {
                success: !output.startsWith("Error:"),
                text: output
            }
        }
    }), tools.push({
        name: va,
        description: Sve,
        inputSchema: buildCodexStringInputSchema(YC),
        handler: async input => {
            let output = await runSkipTool(input, {
                paths: ctx.paths,
                bus: ctx.bus,
                sessionKey: ctx.sessionKey
            });
            return {
                success: !output.startsWith("Error:"),
                text: output
            }
        }
    })), isMetaOrSystem || tools.push({
        name: Ny,
        description: isJob ? CO : PO,
        inputSchema: buildCodexStringInputSchema(isJob ? AO : $O),
        handler: async input => {
            let output = await runRemindDuoduoTool(input, {
                paths: ctx.paths,
                sessionKey: ctx.sessionKey,
                sessionContextKind: ctx.sessionContextKind
            });
            return {
                success: !output.startsWith("Error:"),
                text: output
            }
        }
    }), tools
}
