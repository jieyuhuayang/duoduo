// duoduo reconstruction — subsystem: 04-cognition-prompt
// symbol: resolveMetaPromptText  (minified: dS, daemon.pretty.js:56537)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.1 (high): Sessions on hosts that do not set `ALADUO_BOOTSTRAP_DIR` ran without the identity layer.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveMetaPromptText() {
    let candidatePaths = [normalizeOptionalEnvString(process.env.ALADUO_META_PROMPT_PATH), Dg.join(resolveRuntimePaths().bootstrapDir, "meta-prompt.md")].filter(path => !!path);
    for (let candidatePath of candidatePaths) try {
        if (!rC(candidatePath)) continue;
        let trimmed = sH(candidatePath, "utf8").trim();
        if (trimmed.length > 0) return trimmed
    } catch {}
}
