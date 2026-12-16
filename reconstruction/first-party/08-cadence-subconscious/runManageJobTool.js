// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: runManageJobTool  (minified: HSe, daemon.pretty.js:66145)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.2.12, v0.4.0, v0.4.4, v0.4.5, v0.5.0, v0.5.4, v0.5.6, v0.6.2, v0.7.0, v0.7.1, v0.8.0, v0.8.1, v0.8.2, v0.8.3, v0.8.4, v0.9.0, v0.9.1 (maps/history_daemon.json)
// locals: 41 renamed — 16 from the code at the binding (rule), 25 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.4.4 (medium): Add `runtime` parameter to job definitions (`"claude"` | `"codex"`)
// changelog v0.4.5 (high): **`ManageJob(list)` improvements**: every entry now includes `session_key` (for notify routing) and `runtime` (claude/codex). Keepalive entries carry a `note` explaining the dormant-but-wakeable lifecycle.
// changelog v0.5.4 (high): `stateless` is rejected on keepalive jobs, whose whole point is a persistent lifecycle.
// changelog v0.8.3 (high): **`ManageJob` requires `action`.** A call without it used to be answered with the job list and no error
// changelog v0.9.1 (high): A `ManageJob` call that still passes it is refused with a message naming the argument.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function runManageJobTool(input, ctx) {
    let args = Object.fromEntries(Object.entries(input).filter(([, fieldValue]) => fieldValue !== null)),
        jobManager = new Mr(ctx.paths);
    await jobManager.init();
    try {
        let action = args.action;
        if (action == null) throw new Error("action is required: create | list | read");
        switch (args.action) {
            case "create": {
                if (ctx.sessionKey?.startsWith("job:") === !0) {
                    if (ctx.callerJobCron !== "keepalive") throw new Error(rht);
                    if (args.cron === "keepalive") throw new Error(iht)
                }
                let createArgs = args,
                    manageJobBooleanArg = parseManageJobBooleanArg("stateless", createArgs.stateless),
                    manageJobStringListArg = parseManageJobStringListArg("allowedTools", createArgs.allowedTools),
                    manageJobStringListArg2 = parseManageJobStringListArg("disallowedTools", createArgs.disallowedTools),
                    manageJobStringListArg3 = parseManageJobStringListArg("extra_tools", createArgs.extra_tools),
                    manageJobPromptMode = parseManageJobPromptMode(createArgs.prompt_mode);
                rejectAdditionalDirectoriesArg(createArgs.additionalDirectories);
                let missingFields = ["id", "cron", "instruction"].filter(fieldName => !args[fieldName]);
                if (missingFields.length > 0) throw new Error(`create is missing: ${missingFields.join(", ")}. Nothing was saved. Send the whole create call again with every argument, including the ones you already sent.`);
                if (manageJobBooleanArg === !0 && args.cron === "keepalive") throw new Error(G6);
                let runtimeCheck = validateRunnableRuntimeValue(args.runtime, "This job");
                if (!runtimeCheck.ok) throw new Error(runtimeCheck.reason);
                let runtime = runtimeCheck.runtime ?? ctx.callerRuntime ?? resolveDefaultRuntime(),
                    model = args.model;
                if (model === void 0 || model.trim().length === 0) throw new Error(tht);
                if (containsWhitespaceChar(model)) throw new Error(`Invalid model id: ${JSON.stringify(model)}. A model id must not contain whitespace.`);
                if (runtime === "pi" && !isProviderQualifiedModelId(model)) throw new Error(`Invalid pi model id: ${JSON.stringify(model)}. Pi model ids use the canonical "provider/modelId" form. List what this host serves with a pi channel session's \`/model\`, or \`duoduo session model <pi-channel-session>\`.`);
                let effort = args.effort;
                if (effort !== void 0 && !isEffortLevel(effort)) throw new Error(`Invalid effort: ${JSON.stringify(effort)}. Accepted values are ${Li.join(", ")}.`);
                let acceptance = args.acceptance;
                if (acceptance === void 0 || acceptance.trim().length === 0) throw new Error(nht);
                if (manageJobPromptMode !== void 0 && runtime === "codex") throw new Error(Jmt);
                if (isAgyPromptOverrideRefused(runtime, manageJobPromptMode)) throw new Error(Ua);
                if (runtime === "codex") {
                    let codexAvailability = await checkCodexAvailability();
                    if (!codexAvailability.ok) throw new Error(codexAvailability.reason)
                }
                if (runtime === "grok") {
                    let grokAvailability = await checkGrokAvailability();
                    if (!grokAvailability.ok) throw new Error(grokAvailability.reason)
                }
                if (runtime === "agy") {
                    let agyAvailability = await checkAgyAvailability();
                    if (!agyAvailability.ok) throw new Error(agyAvailability.reason)
                }
                let job = await jobManager.createJob(args.id, {
                        cron: args.cron,
                        owner_session: ctx.sessionKey,
                        cwd_rel: args.cwd_rel,
                        runtime,
                        stateless: manageJobBooleanArg,
                        model,
                        effort,
                        acceptance,
                        prompt_mode: manageJobPromptMode,
                        allowedTools: manageJobStringListArg,
                        disallowedTools: manageJobStringListArg2,
                        claudeTools: manageJobStringListArg3
                    }, args.instruction),
                    job2 = await jobManager.getJob(args.id),
                    resultText = `Job '${args.id}' created successfully. Scheduled: ${args.cron}, Runtime: ${runtime}, Model: ${model}, Reports to: ${ctx.sessionKey??"(no owner)"}, Session: ${job2?.session_key??"unknown"}, CWD: ${job2?.execution_cwd??"unknown"}`;
                if (job2) {
                    let cronUtcScheduleNote = renderCronUtcScheduleNote(job2);
                    cronUtcScheduleNote && (resultText += `
${cronUtcScheduleNote}`)
                }
                return job.staleSidecarQuarantined && (resultText += `
Warning: a stale state sidecar from a previous job with this id was found and quarantined at ${job.staleSidecarQuarantined}. The new job starts from fresh state (the old scheduling fields were not carried over).`), resultText += `
${Wmt}`, ctx.bus?.emit("job.created", {
                    jobId: args.id
                }), resultText
            }
            case "read": {
                if (!args.id) throw new Error("Missing required argument 'id' for 'read' action");
                let wakeRecord = await jobManager.getWakeRecord(args.id).catch(() => null);
                if (wakeRecord) return JSON.stringify({
                    id: wakeRecord.id,
                    type: "wake",
                    owner_session: wakeRecord.frontmatter.owner_session,
                    run_at: wakeRecord.state.run_at ?? null,
                    created_at: wakeRecord.frontmatter.created_at,
                    context: wakeRecord.context
                }, null, 2);
                let activeJob = await jobManager.classifyActiveJob(args.id);
                if (activeJob.kind === "invalid") return `Job '${args.id}': active job file exists but is invalid: ${activeJob.reason}`;
                if (activeJob.kind === "missing") {
                    let archivedJob = await jobManager.getArchivedJob(args.id);
                    if (!archivedJob) return `Job '${args.id}' not found.`;
                    let {
                        content,
                        ...archivedFields
                    } = redactJobModelProfileTokens(archivedJob);
                    return `[ARCHIVED] Job '${args.id}' is archived — it is no longer scheduled. To run it again, create a new job (same or new id) with the instruction below; it starts with fresh state and a fresh session, and the archived session is not restored.
` + JSON.stringify({
                        ...archivedFields,
                        archived: !0,
                        usage_ledger_path: drainRecordPath(ctx.paths, archivedJob.session_key),
                        instruction: content
                    }, null, 2)
                }
                let {
                    content,
                    ...jobFields
                } = redactJobModelProfileTokens(activeJob.job);
                return JSON.stringify({
                    ...jobFields,
                    usage_ledger_path: drainRecordPath(ctx.paths, activeJob.job.session_key),
                    instruction: content
                }, null, 2)
            }
            case "list": {
                let jobs = await jobManager.listJobs(),
                    wakeEntries = (await jobManager.listWakeRecords()).map(wakeRecord => ({
                        id: wakeRecord.id,
                        type: "wake",
                        owner_session: wakeRecord.frontmatter.owner_session,
                        run_at: wakeRecord.state.run_at ?? null,
                        created_at: wakeRecord.frontmatter.created_at
                    }));
                if (jobs.length === 0 && wakeEntries.length === 0) return "No active jobs found.";
                let jobEntries = jobs.map(job => {
                    let entry = {
                        id: job.id,
                        type: "job",
                        cron: job.frontmatter.cron,
                        runtime: job.frontmatter.runtime ?? "claude",
                        model: job.frontmatter.model,
                        effort: job.frontmatter.effort,
                        owner_session: job.frontmatter.owner_session,
                        job_file_path: job.path,
                        state_file_path: job.path.replace(/\.md$/, ".state.json"),
                        usage_ledger_path: drainRecordPath(ctx.paths, job.session_key),
                        execution_cwd: job.execution_cwd,
                        runtime_workspace_dir: job.runtime_workspace_dir,
                        last_scheduled_at: job.state.last_scheduled_at ?? null,
                        run_at: job.state.run_at ?? null,
                        last_run: job.state.last_run_at,
                        last_result: job.state.last_result,
                        session_key: job.session_key
                    };
                    return job.frontmatter.cron === "keepalive" && (entry.note = Hmt), entry
                });
                return JSON.stringify([...jobEntries, ...wakeEntries], null, 2)
            }
            default: {
                let action = args.action;
                throw action === "archive" ? new Error(oht) : action === "reschedule" ? new Error(sht) : new Error(`Unknown action: ${action??"unknown"}. ManageJob accepts create, list and read.`)
            }
        }
    } catch (err) {
        return logErrorMessage("[ManageJob] Tool execution failed", err), `Error: ${err instanceof Error?err.message:String(err)}`
    }
}
