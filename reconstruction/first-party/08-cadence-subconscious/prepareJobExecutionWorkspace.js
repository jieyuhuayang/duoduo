// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: prepareJobExecutionWorkspace  (minified: jSe, daemon.pretty.js:63132)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.0 (maps/history_daemon.json)
// locals: 10 renamed — 1 from the code at the binding (rule), 9 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function prepareJobExecutionWorkspace(paths, jobId, cwdRelText) {
    let runtimeWorkspaceDir = dW(paths, jobId);
    if (await ensureDirectoryExists(runtimeWorkspaceDir), !cwdRelText || !cwdRelText.trim()) {
        let systemWorkspace = {
            cwdRel: null,
            cwd: runtimeWorkspaceDir,
            runtimeWorkspaceDir,
            context: "system"
        };
        return await OSe(paths, jobId, systemWorkspace), systemWorkspace
    }
    let jobCwdRel = resolveJobCwdRel(paths, cwdRelText);
    if (!jobCwdRel) throw new Error(`Job ${jobId} has invalid cwd_rel path '${cwdRelText}': cwd_rel must name a directory inside the work directory ${paths.workDir}, and this one resolves outside it or to nothing. Nothing was created. Pass it relative to ${paths.workDir}, or omit it to run the job in its own private workspace.`);
    let cwdStat = await QA.stat(jobCwdRel.cwd).catch(() => null);
    if (!cwdStat || !cwdStat.isDirectory()) throw new Error(`Job ${jobId}: cwd_rel '${jobCwdRel.cwdRel}' does not exist. cwd_rel is relative to the work directory ${paths.workDir}, so it resolved to ${jobCwdRel.cwd}; a path that starts with the work directory's own name ('${Pp.basename(paths.workDir)}/') repeats it. Nothing was created. Pass the path of an existing project directory relative to ${paths.workDir}, or omit cwd_rel to run the job in its own private workspace, which persists across runs. If the job needs a new project directory, create it with a CLAUDE.md that describes the project first.`);
    let claudeMdPath = Pp.join(jobCwdRel.cwd, "CLAUDE.md"),
        claudeMdStat = await QA.stat(claudeMdPath).catch(() => null);
    if (!claudeMdStat || !claudeMdStat.isFile()) throw new Error(`Job ${jobId}: cwd_rel '${jobCwdRel.cwdRel}' (${jobCwdRel.cwd}) exists but is missing CLAUDE.md. A job's cwd_rel must be a project directory: its CLAUDE.md is the project context every run reads. Nothing was created. Add a CLAUDE.md there that describes the project, pass another directory (relative to the work directory ${paths.workDir}) that has one, or omit cwd_rel to run the job in its own private workspace.`);
    let workspaceInfo = {
        cwdRel: jobCwdRel.cwdRel,
        cwd: jobCwdRel.cwd,
        runtimeWorkspaceDir,
        context: "workspace"
    };
    return await OSe(paths, jobId, workspaceInfo), workspaceInfo
}
