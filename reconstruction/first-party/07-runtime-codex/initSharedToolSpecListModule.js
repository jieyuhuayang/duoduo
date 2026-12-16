// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: initSharedToolSpecListModule  (minified: VS, daemon.pretty.js:67711)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 24 renamed — 0 from the code at the binding (rule), 24 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var wO, qke, Bke, Vke, Xht, initSharedToolSpecListModule = N(() => {
    "use strict";
    Qu();
    initManageJobToolModule();
    initViewSessionsToolModule();
    initQueueOutboundAttachmentModule();
    initNotifyToolModule();
    initSkipToolModule();
    initRemindDuoduoToolModule();
    wO = isJobSession => isJobSession.sessionContextKind === "job", qke = isNotMetaOrSystem => isNotMetaOrSystem.sessionContextKind !== "meta" && isNotMetaOrSystem.sessionContextKind !== "system", Bke = isForeground => isForeground.sessionContextKind === "foreground", Vke = notifyContext => ({
        sessionKey: notifyContext.sessionKey,
        sessionContextKind: notifyContext.sessionContextKind
    }), Xht = [{
        name: jSe,
        offered: qke,
        description: manageJobDescContext => wO(manageJobDescContext) ? renderJobSessionToolDescription() : renderManageJobToolDescription(),
        shape: manageJobShapeContext => wO(manageJobShapeContext) ? buildJobSessionInputSchema(manageJobShapeContext.callerRuntime) : buildManageJobInputSchema(manageJobShapeContext.callerRuntime),
        call: (manageJobInput, manageJobContext) => runManageJobTool(manageJobInput, {
            paths: manageJobContext.paths,
            sessionKey: manageJobContext.sessionKey,
            callerJobCron: manageJobContext.callerJobCron,
            callerRuntime: manageJobContext.callerRuntime,
            bus: manageJobContext.bus
        })
    }, {
        name: Dke,
        offered: qke,
        description: remindDescContext => wO(remindDescContext) ? Fke : jke,
        shape: remindShapeContext => wO(remindShapeContext) ? zke : Lke,
        call: (remindInput, remindContext) => runRemindDuoduoTool(remindInput, remindContext)
    }, {
        name: lke,
        offered: () => !0,
        description: () => dke,
        shape: () => fke,
        call: (viewSessionsInput, viewSessionsContext) => runViewSessionsTool(viewSessionsInput, viewSessionsContext)
    }, {
        name: hke,
        offered: Bke,
        description: () => yke,
        shape: () => _ke,
        call: (attachmentInput, attachmentContext) => runQueueOutboundAttachmentTool(attachmentInput, attachmentContext)
    }, {
        name: el,
        offered: Bke,
        description: skipDescContext => skipDescContext.callerRuntime === "codex" ? vbe : nH,
        shape: () => wbe,
        call: (skipInput, skipContext) => runSkipTool(skipInput, skipContext)
    }, {
        name: Rke,
        offered: () => !0,
        description: notifyDescContext => renderNotifyToolDescription(Vke(notifyDescContext)),
        shape: notifyShapeContext => buildNotifyInputSchema(Vke(notifyShapeContext)),
        call: async (notifyInput, notifyToolContext) => {
            let notifyResult = await runNotifyTool(notifyInput, {
                paths: notifyToolContext.paths,
                bus: notifyToolContext.bus,
                sessionKey: notifyToolContext.sessionKey,
                sessionContextKind: notifyToolContext.sessionContextKind,
                notifyDepth: notifyToolContext.getNotifyDepth?.() ?? 0,
                jobScheduleType: notifyToolContext.jobScheduleType,
                resolveMain: notifyToolContext.resolveMain,
                finalSubscriberCount: notifyToolContext.finalSubscriberCount
            });
            return isToolErrorResultText(notifyResult) || notifyToolContext.onNotifyCalled?.(), notifyResult
        }
    }]
});
