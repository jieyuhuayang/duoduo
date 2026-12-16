// duoduo reconstruction — subsystem: 04-cognition-prompt
// symbol: resolveRolePromptText  (minified: cH, daemon.pretty.js:56546)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.8.7 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 6 renamed — 2 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.7 (high): **Every channel session gets a role.** The session aliased `main` reads a short main-role text, every other channel session a member-role text.
// changelog v0.9.1 (high): Sessions on hosts that do not set `ALADUO_BOOTSTRAP_DIR` ran without the identity layer.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function resolveRolePromptText(role) {
    let optionalEnvString = normalizeOptionalEnvString(process.env.ALADUO_META_PROMPT_PATH),
        candidatePaths = [optionalEnvString ? Dg.join(Dg.dirname(optionalEnvString), "roles", `${role}.md`) : void 0, Dg.join(resolveRuntimePaths().bootstrapDir, "roles", `${role}.md`)].filter(path => !!path);
    for (let candidatePath of candidatePaths) try {
        if (!rC(candidatePath)) continue;
        let trimmed = sH(candidatePath, "utf8").trim();
        if (trimmed.length > 0) return trimmed
    } catch {}
}
