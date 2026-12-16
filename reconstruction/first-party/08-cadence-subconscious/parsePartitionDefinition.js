// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: parsePartitionDefinition  (minified: Zgt, daemon.pretty.js:68555)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.3, v0.5.10, v0.7.0, v0.7.1, v0.8.0, v0.8.4, v0.9.1 (maps/history_daemon.json)
// locals: 17 renamed — 5 from the code at the binding (rule), 12 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.8.4 (high): In job frontmatter the job fails, and in partition frontmatter the partition is skipped.
// changelog v0.9.1 (high): A subconscious partition without `cooldown_ticks` is no longer scheduled. ... `[playlist] Partition "<name>" has no schedule.cooldown_ticks, so it is not scheduled`
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function parsePartitionDefinition(name, dir, claudeMdPath) {
    try {
        let content = await ll.readFile(claudeMdPath, "utf8"),
            parsed = (0, fEe.default)(content, Or),
            schedule = parsed.data?.schedule ?? {},
            cooldownTicks = schedule.cooldown_ticks ?? void 0;
        cooldownTicks === void 0 && logWarnMessage(`[playlist] Partition "${name}" has no schedule.cooldown_ticks, so it is not scheduled. Add cooldown_ticks to its CLAUDE.md frontmatter to schedule it.`);
        let scheduleConfig = {
                enabled: (schedule.enabled ?? dEe.enabled) && cooldownTicks !== void 0,
                cooldown_ticks: cooldownTicks,
                max_duration_ms: schedule.max_duration_ms ?? dEe.max_duration_ms
            },
            runtimeCheck = validateRunnableRuntimeValue(parsed.data?.runtime, `Partition "${name}"`),
            runtime = runtimeCheck.ok ? runtimeCheck.runtime : void 0,
            runtimeRefusal = runtimeCheck.ok ? void 0 : runtimeCheck.reason;
        runtimeRefusal && logWarnMessage(`[playlist] ${runtimeRefusal}`);
        let {
            claudeTools
        } = parseClaudeFrontmatterBlock(parsed.data ?? {}), promptMode = normalizePromptMode(parsed.data?.prompt_mode), rawModel = parsed.data?.model, model;
        typeof rawModel == "string" && rawModel.trim().length > 0 ? model = rawModel.trim() : rawModel !== void 0 && logDebugMessage(`[playlist] partition '${name}' has invalid model frontmatter; ignoring it`, {
            rawModel
        });
        let rawEffort = parsed.data?.effort,
            effort;
        return typeof rawEffort == "string" && isEffortLevel(rawEffort) ? effort = rawEffort : rawEffort !== void 0 && logDebugMessage(`[playlist] partition '${name}' has invalid effort frontmatter; ignoring it`, {
            rawEffort
        }), {
            name,
            dir,
            claudeMdPath,
            schedule: scheduleConfig,
            promptContent: parsed.content.trim(),
            runtime,
            runtimeRefusal,
            claudeTools,
            prompt_mode: promptMode,
            model,
            effort
        }
    } catch {
        return null
    }
}
