// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: prepareJobExecutionWorkspace  (minified: Fwe, daemon.pretty.js:62702)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 8 renamed — 1 from the code at the binding (rule), 7 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function prepareJobExecutionWorkspace(paths, jobId, cwdRelText) {
    let systemWorkspace = Mwe(paths, jobId);
    if (await ensureDirectoryExists(systemWorkspace), !cwdRelText || !cwdRelText.trim()) return {
        cwdRel: null,
        cwd: systemWorkspace,
        runtimeWorkspaceDir: systemWorkspace,
        context: "system"
    };
    let jobCwdRel = resolveJobCwdRel(paths, cwdRelText);
    if (!jobCwdRel) throw new Error(`Job ${jobId} has invalid cwd_rel path '${cwdRelText}': cwd_rel must name a directory inside the work directory ${paths.workDir}, and this one resolves outside it or to nothing. Nothing was created. Pass it relative to ${paths.workDir}, or omit it to run the job in its own private workspace.`);
    let cwdStat = await WC.stat(jobCwdRel.cwd).catch(() => null);
    if (!cwdStat || !cwdStat.isDirectory()) throw new Error(`Job ${jobId}: cwd_rel '${jobCwdRel.cwdRel}' does not exist. cwd_rel is relative to the work directory ${paths.workDir}, so it resolved to ${jobCwdRel.cwd}; a path that starts with the work directory's own name ('${Yg.basename(paths.workDir)}/') repeats it. Nothing was created. Pass the path of an existing project directory relative to ${paths.workDir}, or omit cwd_rel to run the job in its own private workspace, which persists across runs. If the job needs a new project directory, create it with a CLAUDE.md that describes the project first.`);
    let claudeMdPath = Yg.join(jobCwdRel.cwd, "CLAUDE.md"),
        claudeMdStat = await WC.stat(claudeMdPath).catch(() => null);
    if (!claudeMdStat || !claudeMdStat.isFile()) throw new Error(`Job ${jobId}: cwd_rel '${jobCwdRel.cwdRel}' (${jobCwdRel.cwd}) exists but is missing CLAUDE.md. A job's cwd_rel must be a project directory: its CLAUDE.md is the project context every run reads. Nothing was created. Add a CLAUDE.md there that describes the project, pass another directory (relative to the work directory ${paths.workDir}) that has one, or omit cwd_rel to run the job in its own private workspace.`);
    return {
        cwdRel: jobCwdRel.cwdRel,
        cwd: jobCwdRel.cwd,
        runtimeWorkspaceDir: systemWorkspace,
        context: "workspace"
    }
}
