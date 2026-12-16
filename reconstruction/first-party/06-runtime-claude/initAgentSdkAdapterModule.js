// duoduo reconstruction — subsystem: 06-runtime-claude
// symbol: initAgentSdkAdapterModule  (minified: ui, daemon.pretty.js:56954)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.5.10 — first release whose bundle holds this declaration; body changed in v0.6.0, v0.8.0, v0.8.2, v0.8.4, v0.8.9, v0.9.1 (maps/history_daemon.json)
// locals: 3 renamed — 0 from the code at the binding (rule), 3 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var CLAUDE_CORE_TOOLS, PARTITION_CORE_TOOLS, Rbe, Fct, zct, AgentSdkTurnInterruptedError, AgentSdkPromptNotAcceptedAbortError, Mc, Qf, Cbe, uH, Tbe, Gct, initAgentSdkAdapterModule = N(() => {
    "use strict";
    initLogLevelModule();
    initSkipToolModule();
    initCallerSessionEnvModule();
    initPackageRootModule();
    iH();
    nC();
    CLAUDE_CORE_TOOLS = ["Bash", "Read", "Write", "Edit", "Grep", "Glob", "Agent", "TaskStop", "Skill", "ToolSearch", "TaskCreate", "TaskGet", "TaskUpdate", "TaskList", "SendMessage"], PARTITION_CORE_TOOLS = ["Bash", "Read", "Write", "Edit", "Grep", "Glob"];
    Rbe = "Codebase and user instructions are shown below. Be sure to adhere to these instructions. IMPORTANT: These instructions OVERRIDE any default behavior and you MUST follow them exactly as written.", Fct = "The `[[slug]]` links in this board are dossier entry points, not footnotes. When a line's trigger fires in your current task and the inline summary is not enough to judge or act on that entity safely, read the linked dossier before committing — do not stitch a plausible judgment from the summary alone. Most turns resolve from the summary; expand only when it would otherwise leave you guessing on a consequential call.", zct = /\[\[[^\]]+\]\]/, AgentSdkTurnInterruptedError = class extends Error {
        constructor(message = "SDK turn interrupted during execution") {
            super(message), this.name = "AgentSdkTurnInterruptedError"
        }
    }, AgentSdkPromptNotAcceptedAbortError = class extends Error {
        reason;
        constructor(message = "SDK query aborted before the prompt was accepted", reason) {
            super(message), this.name = "AgentSdkPromptNotAcceptedAbortError", this.reason = reason
        }
    };
    Cbe = () => verifyClaudeCodeRuntimeAvailable(), uH = Cbe, Tbe = 5e3;
    Gct = 2147483647
});
