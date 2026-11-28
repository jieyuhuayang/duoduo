// duoduo reconstruction — subsystem: 07-runtime-codex
// symbol: generatePartitionCodexAgents  (minified: F_t, daemon.pretty.js:71077)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.5.3 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 21 renamed — 5 from the code at the binding (rule), 16 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function generatePartitionCodexAgents(partitionDir, options = {}) {
    let claudeAgentsDir = wa.join(partitionDir, ".claude", "agents"),
        codexAgentsDir = wa.join(partitionDir, ".codex", "agents"),
        result = {
            generated: [],
            skipped: [],
            removed: [],
            errors: []
        },
        existingTomlFiles = await z_t(codexAgentsDir),
        sourceFiles;
    try {
        sourceFiles = (await hu.readdir(claudeAgentsDir, {
            withFileTypes: !0
        })).filter(entry => entry.isFile() && entry.name.endsWith(".md")).map(entry => wa.join(claudeAgentsDir, entry.name))
    } catch (err) {
        if (err?.code === "ENOENT") {
            if (options.removeStale !== !1) {
                for (let stalePath of existingTomlFiles) await hu.rm(stalePath, {
                    force: !0
                }).catch(() => {}), result.removed.push(stalePath);
                await hu.rmdir(codexAgentsDir).catch(() => {})
            }
            return result
        }
        throw err
    }
    await hu.mkdir(codexAgentsDir, {
        recursive: !0
    });
    let expectedPaths = new Set;
    for (let sourcePath of sourceFiles) try {
        let content = await hu.readFile(sourcePath, "utf8"),
            agentMarkdown = parseAgentMarkdown(sourcePath, content),
            targetPath = wa.join(codexAgentsDir, `${agentMarkdown.name}.toml`),
            agentToml = renderAgentToml(agentMarkdown);
        expectedPaths.add(wa.resolve(targetPath));
        let existingToml = await hu.readFile(targetPath, "utf8").catch(() => {});
        if (existingToml !== void 0 && U_t(existingToml, agentToml)) {
            result.skipped.push({
                sourcePath,
                targetPath,
                agentName: agentMarkdown.name
            });
            continue
        }
        let tmpPath = `${targetPath}.tmp-${process.pid}-${Date.now()}`;
        await hu.writeFile(tmpPath, agentToml, "utf8"), await hu.rename(tmpPath, targetPath), result.generated.push({
            sourcePath,
            targetPath,
            agentName: agentMarkdown.name
        })
    } catch (err) {
        result.errors.push({
            path: sourcePath,
            reason: err instanceof Error ? err.message : String(err)
        })
    }
    if (options.removeStale !== !1)
        for (let existingPath of existingTomlFiles) expectedPaths.has(wa.resolve(existingPath)) || (await hu.rm(existingPath, {
            force: !0
        }).catch(() => {}), result.removed.push(existingPath));
    return result
}
