// duoduo reconstruction — subsystem: 08-cadence-subconscious
// symbol: initManageJobToolModule  (minified: sk, daemon.pretty.js:66550)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in v0.8.1, v0.8.2, v0.8.3, v0.9.0 (maps/history_daemon.json)
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Nht, Dht, $y, Eke, VW, Mht, jht, Lht, Rke, Uht, qht, Hht, Vht, Wht, Jht, Ght, Kht, initManageJobToolModule = $(() => {
    "use strict";
    initJobManagerModule();
    initJobScheduleModule();
    gW();
    yW();
    initLogLevelModule();
    initCodexAppServerModule();
    initGrokAcpRuntimeModule();
    initAgyAcpRuntimeModule();
    initChannelConfigFrontmatterModule();
    initRuntimeValidationModule();
    initDrainRecordModule();
    CT();
    initAgentSdkAdapterModule();
    Zc();
    vr();
    Nht = `Keepalive job. After its initial run, the session stays dormant. Send a
Notify to the session_key above to wake it and continue the conversation.
You can also edit the job file directly to update the mission — the
change will take effect on the next run. Archive explicitly when done.`, Dht = "Delivery: a success waits in your inbox for your next turn, and nothing gives you a turn on its own; unless this job's instruction tells it to call Notify, the result reaches you only when someone next messages you. A failed run wakes you; a run cut off by a restart that will run again does not. The job is already dispatched, so do not promise to follow up unprompted.", $y = "ManageJob", Eke = "mcp__aladuo__ManageJob", VW = ["stateless: true is valid on any schedule EXCEPT keepalive — use it on a", "recurring job (standard cron or @every) or a re-armed once/@in chain.", `This job's schedule is "keepalive", which spawns one long-lived session and`, "keeps it alive for follow-up messages — its continuity comes from that single", "session's own thread, not from cross-run resume, so there is nothing for", '"stateless" to suppress. Applying it would make every follow-up message start a', "fresh thread (the session would forget the previous message). Remove", "`stateless` from this job, or convert the schedule to a recurring cron / @every", "if you intended a periodic stateless job."].join(`
`), Mht = ['prompt_mode does not apply to the codex runtime, and this job sets runtime: "codex".', "The setting is consumed by the claude, grok, and pi runtimes; on codex it is a no-op.", 'Drop `prompt_mode`, or switch the job to runtime: "claude", "grok", or "pi".'].join(`
`), jht = "Create and inspect background jobs that run on a schedule.";
    Lht = "Inspect jobs.";
    Rke = {
        action: $t.enum(["create", "list", "read"]).describe(`- create: register a new job
- list: show all active jobs with status
- read: show a job's definition, instruction, and last outcome`),
        id: $t.string().describe("Job identifier, used verbatim as the job's filename. Required for create and read.").optional(),
        cron: $t.string().describe(`- 'once': run once on the next scan, then archive
- '@in <duration>': run once after a delay (e.g. '@in 30m'), then archive
- 'keepalive': run once, then stay dormant so you can follow up with it
- '@every <duration>': repeat on a fixed interval (e.g. '@every 1h')
- standard cron expression: run at fixed calendar times, evaluated in UTC (e.g. '0 9 * * 1-5'). Convert local times to UTC; when that moves a run across midnight, shift the day-of-week field with it (local Tue-Sat 07:30 at UTC+8 is '30 23 * * 1-5').`).optional(),
        instruction: $t.string().describe("Markdown describing the job's mission — what it does, how it decides, what it writes. The job sees none of this conversation. If a person needs the result as soon as a run finishes, say here that the job must call Notify with the result.").optional(),
        cwd_rel: $t.string().describe("Working directory for the job, relative to the workspace root. If omitted, the job runs in a private workspace that persists across runs.").optional(),
        stateless: $t.boolean().describe("When true, each run starts fresh instead of resuming the prior run. Use it on recurring jobs whose state already lives in files, to stop the context growing every run.").optional(),
        model: $t.string().describe("Required on create. The model id this job runs on: a cheap model for steps you already specified, a large-context model for long refactors or debugging, a flagship model for open-ended research, design and writing. `duoduo session model <session-key>` lists what this host can serve.").optional(),
        effort: $t.enum(Xi).describe("Omit it to inherit the host's configured per-runtime default (`<runtime>.effort`).").optional(),
        acceptance: $t.string().describe("How this job is judged done: conditions someone can check, such as a file that must exist or a command that must exit clean, not an aspiration.").optional(),
        prompt_mode: $t.enum(["append", "override"]).describe(`- 'append' (default): keeps the runtime coding preset.
- 'override': drops it, for a job whose work is not software engineering.`).optional(),
        allowedTools: $t.array($t.string()).describe("Tools whose permission prompts are auto-approved for this job.").optional(),
        disallowedTools: $t.array($t.string()).describe("MCP tools this job may not call, written as 'mcp__server__Tool' or 'mcp__server'.").optional(),
        additionalDirectories: $t.array($t.string()).describe("Extra directories this job may read and write.").optional(),
        extra_tools: $t.array($t.string()).describe("Built-in tools to add to the job's standard set. Claude runtime only.").optional()
    };
    Uht = {
        claude: "Claude Code",
        codex: "Codex, GPT",
        grok: "Grok",
        agy: "Google Antigravity",
        pi: "the embedded Pi SDK"
    };
    qht = Rke;
    Hht = ["model is required on create — name the model this job should run on.", "", "Creation stops here rather than falling back to a host default. That pause", "is the point: host defaults vary and on some hosts are the most expensive", "model available, so inheriting one is a spend decision made by accident.", "", "Match the model to the shape of the work:", "- Steps you already specified (run commands, verify against a checklist,", "  move files) — a cheap/fast model. The value is in your instruction, not in", "  the worker's judgment.", "- Multi-file refactor or sustained multi-step debugging — a large-context", "  model.", "- Judgment your instruction cannot encode (open-ended research, design,", "  writing) — a flagship model.", "", "Valid ids differ per host and per runtime. `duoduo session model", "<session-key>` lists what this host can serve."].join(`
`), Vht = ["acceptance is required on create — write down how this job is judged done.", "", "Conditions someone can check, not an aspiration: the file that must exist,", "the command that must exit clean, the question that must be answered, the", "state the repository must be in.", "", "If you cannot write it, the job is not specified yet — that is the finding,", "not an obstacle. Fix the instruction rather than sending a worker to guess.", "", "It bounds the work in both directions: not done until these hold, and", "anything they do not ask for is out of scope."].join(`
`), Wht = ["ManageJob(create) is not available to this job. Creating jobs belongs to a", "foreground session, or to a cron='keepalive' job — a keepalive job is a", "long-lived stand-in for a foreground session and decides for itself. Your", "schedule is not keepalive, so you are an executor, not a dispatcher.", "", "What to do instead: call Notify to this job's owner, say what job you wanted", "to create and why the work needs its own session, and let the owner decide.", "A Notify with no target reaches the owner.", "", "list and read are unaffected. And if what you actually need is to run again", "later, call RemindDuoduo with '@in <duration>' — that re-arms YOU, creates", "nothing, and is the sanctioned way to keep a one-shot chain alive."].join(`
`), Jht = ["A keepalive job may create jobs, but not another keepalive job.", "", "Keepalive sessions never end on their own, so a keepalive that spawns", "keepalives leaks live sessions with no bound — and each child would inherit", "the same right.", "", "Dispatch the work as 'once' (or '@in <duration>' / a recurring schedule) and", "have it report back to you: its result reaches you as its owner. That is the", "leader-and-workers shape, and it is what keepalive's dispatch right is for."].join(`
`), Ght = ["ManageJob has no 'archive' action. Ending a job is an operator verb now, and", "it lives in the shell:", "", "  duoduo job archive <id>                     stop future scheduling; a run", "                                              already in progress finishes", '  duoduo job interrupt <id> -r "<reason>"     ask the run in progress to end', "", "ManageJob keeps create, list and read."].join(`
`), Kht = ["ManageJob has no 'reschedule' action.", "", "To give a job one more run, call RemindDuoduo: from inside the job it takes", "only `when` and re-arms that job, and from a shell it is", "`duoduo job reschedule <id> <when>`.", "", "ManageJob keeps create, list and read."].join(`
`)
});
