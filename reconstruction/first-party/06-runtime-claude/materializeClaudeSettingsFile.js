// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: materializeClaudeSettingsFile  (minified: Kke, daemon.pretty.js:67848)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.7.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 4 renamed — 1 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.7.0 (medium): A model served through a gateway can now declare its real context window, its own endpoint and credential, and tier aliases, so a session on that model is no longer capped by whatever window the runtime assumed.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function materializeClaudeSettingsFile(params) {
    let claudeSettingsEnvOverrides = buildClaudeSettingsEnvOverrides(params);
    if (!claudeSettingsEnvOverrides) return;
    agt();
    let settingsJson = ogt(claudeSettingsEnvOverrides),
        settingsPath = Jke.join(params.dir, sgt(settingsJson));
    return gW.has(settingsPath) || (await writeFileAtomic(settingsPath, settingsJson, {
        mode: 384
    }), await hW.chmod(settingsPath, 384), gW.add(settingsPath)), settingsPath
}
