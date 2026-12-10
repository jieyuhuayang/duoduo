// duoduo reconstruction — subsystem: 03-session-actor
// symbol: renderViewSessionDetail  (minified: pgt, daemon.pretty.js:67167)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.2 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// locals: 9 renamed — 3 from the code at the binding (rule), 6 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function renderViewSessionDetail(paths, sessionKey, getSessionStatus) {
    let sessionRuntimeState = await readSessionRuntimeState(paths, sessionKey),
        sessionMetaFile = await readSessionMetaFile(paths, sessionKey),
        sessionHash = hashSessionKey(sessionKey),
        ingressDir = XW.join(paths.varIngressDir, sessionHash);
    if (!sessionRuntimeState && !sessionMetaFile) {
        let archivedSessionDir = resolveArchivedSessionDir(paths, sessionKey),
            archivedExists = !1;
        try {
            await cgt.access(archivedSessionDir), archivedExists = !0
        } catch {}
        return archivedExists ? [`Session not found (archived): ${sessionKey}`, "", `The session has been archived to ${archivedSessionDir}. If you want to`, "resume it, restore the archived directory by hand (`mv` it", "back) and then issue a fresh ingress. Do NOT treat this key", "as a live session."].join(`
`) : [`Session not found: ${sessionKey}`, "", "No state.json, meta.md, or archive tombstone was found for", "this key. ViewSessions takes a session key, not a display-name alias; call it with no argument to see every active session with its key and alias."].join(`
`)
    }
    return ["Session Overview", `- session_key: ${sessionKey}`, `- kind: ${sessionMetaFile?.kind??dgt(sessionKey)}`, `- status: ${getSessionStatus?.(sessionKey)??sessionRuntimeState?.status??"unknown"}`, `- sdk_session_id: ${sessionRuntimeState?.sdk_session_id??"unknown"}`, `- cwd: ${sessionRuntimeState?.cwd??paths.workDir}`, `- workspace_rel: ${sessionMetaFile?.workspace_rel??"(default work root)"}`, "", "Filesystem Pointers", `- session_meta: ${resolveSessionMetaPath(paths,sessionKey)}`, `- session_state: ${resolveSessionStatePath(paths,sessionKey)}`, `- ingress_snapshots: ${ingressDir}`, `- jobs_active: ${XW.join(paths.jobsDir,"active")}`, `- jobs_archive: ${XW.join(paths.jobsDir,"archive")}`, `- channels_root: ${paths.channelsDir}`, "", "Suggested Next Steps", "- To inspect scheduled jobs, use ManageJob(list) or ManageJob(read)."].join(`
`)
}
