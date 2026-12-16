// duoduo reconstruction — subsystem: 09-memory
// symbol: listKernelGitTrackedPaths  (minified: q_t, daemon.pretty.js:70875)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.5 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 0 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function listKernelGitTrackedPaths(memoryDir, relPaths) {
    try {
        let lsFilesResult = F_t("git", ["--literal-pathspecs", "ls-files", "-z", "--", ...relPaths], {
            cwd: memoryDir,
            encoding: "utf8",
            env: buildKernelGitEnv()
        });
        return lsFilesResult.error || lsFilesResult.status !== 0 ? new Set : new Set(lsFilesResult.stdout.split("\0").filter(line => line.length > 0))
    } catch {
        return new Set
    }
}
