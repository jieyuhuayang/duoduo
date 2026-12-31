// One scripted stand-in for the five engine CLIs. Never talks to a model.
//   node 30_stub.cjs <claude|codex|grok|agy|pi> <record.jsonl> [the CLI's own arguments]
// Records argv, environment and every line it reads or writes; answers each
// protocol with the shortest turn that satisfies the daemon. Words in the user
// text choose the behaviour:
//   CALL:<tool>:<json>  call a duoduo tool first, through the engine's own route (repeatable)
//   WAIT                0.7 s before those calls
//   HANG                start the turn and never finish it (until cancelled)
//   FAIL:<text>         end the turn with that error
//   QUOTA<n>            report n percent of the five-hour quota used (claude, codex)
//   BATCH               wait, then report the end of a tool call to the hooks (claude)
//   DROP<n>             exit right after asking the daemon n things, 400 without n (claude, codex, grok)
//   GATES               ask the tool gate about the calls it should refuse (grok)
//   CRASH               exit with code 7 in the middle of the turn
const fs = require("node:fs"), http = require("node:http"), { spawn } = require("node:child_process"), rl = require("node:readline");
const [, , engine, file, ...argv] = process.argv;
const rec = (kind, v) => fs.appendFileSync(file, JSON.stringify({ engine, pid: process.pid, kind, v }) + "\n");
if (argv[0] === "--version") { rec("version", process.env); if (process.env.STUB_VERSION_HANG === engine) setInterval(() => {}, 1e3); else { console.log(`${engine} 9.9.9 (stub)`); process.exit(0); } }
else main();
function main() {
rec("start", { argv, cwd: process.cwd(), env: process.env });
for (const s of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(s, () => { rec("signal", s); process.exit(0); });
const out = (o) => { rec("out", o); process.stdout.write(JSON.stringify(o) + "\n"); };
const lines = rl.createInterface({ input: process.stdin }); lines.on("close", () => { rec("eof", null); process.exit(0); });
const SID = "11111111-2222-4333-8444-" + String(process.pid).padStart(12, "0");
let n = 0; const waiting = new Map(); const uuid = () => require("node:crypto").randomUUID();
const quota = (t) => { const m = /\bQUOTA(\d*)/.exec(t); return m && (+m[1] || 25) / 100; };
const RESET = Math.floor(Date.now() / 1e3) + 3600;
const plan = (t) => { t = t.replace(/<interrupted-context>[\s\S]*?<\/interrupted-context>/g, ""); return { calls: [...t.matchAll(/CALL:(\w+):(\{.*?\})(?=\s|$)/g)].map((c, i) => [c[1], JSON.parse(c[2]), i]), wait: () => new Promise(r => setTimeout(r, /\bWAIT\b/.test(t) ? 700 : 0)), hang: /\bHANG\b/.test(t), fail: /FAIL:(.*)/.exec(t)?.[1], crash: /\bCRASH\b/.test(t), drop: /\bDROP(\d*)/.test(t) ? +/\bDROP(\d*)/.exec(t)[1] || 400 : 0 }; };
const textOf = (c) => typeof c === "string" ? c : (c ?? []).map(b => b.text ?? "").join("\n");

// a stdio MCP server, as grok and agy start it
function bridge(label, spec) {
  const env = { ...process.env }; for (const e of spec.env ?? []) env[e.name] = e.value;
  const p = spawn(spec.command, spec.args ?? [], { env, stdio: ["pipe", "pipe", "pipe"] }); let id = 0; const w = new Map();
  p.stderr.on("data", d => rec("mcp-stderr " + label, String(d))); p.on("exit", (c, s) => rec("mcp-exit " + label, { c, s })); p.on("error", e => rec("mcp-error " + label, String(e)));
  rl.createInterface({ input: p.stdout }).on("line", l => { let m; try { m = JSON.parse(l); } catch { return rec("mcp-garbage", l); } w.get(m.id)?.(m); });
  const ask = (method, params) => new Promise(r => { const i = ++id; w.set(i, r); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: i, method, params }) + "\n"); });
  const ready = (async () => { rec("mcp-initialize " + label, await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "stub", version: "1" } })); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n"); const r = await ask("tools/list", {}); rec("tools " + label, r.result?.tools ?? r); return r.result?.tools?.map(t => t.name) ?? []; })();
  return { ready, call: (name, args, extra) => ask("tools/call", { name, arguments: args, ...extra }) };
}

if (engine === "claude") {
  const control = (request) => new Promise(r => { const id = "stub-" + ++n; waiting.set(id, r); out({ type: "control_request", request_id: id, request }); });
  const mcp = (method, params) => control({ subtype: "mcp_message", server_name: "aladuo", message: { jsonrpc: "2.0", id: ++n, method, params } });
  let listed, live = null, hooks = {}, set; const told = new Promise(r => { set = r; }); const model = argv.find(a => a.startsWith("--model="))?.slice(8) ?? "stub-model";
  const finish = (over = {}) => { const u = { input_tokens: 10, output_tokens: 5, cache_read_input_tokens: 100, cache_creation_input_tokens: 20 }; out({ type: "result", subtype: "success", is_error: false, duration_ms: 5, duration_api_ms: 4, num_turns: 1, result: live?.reply ?? "", session_id: SID, total_cost_usd: 0.01, usage: u, modelUsage: { [model]: { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 100, cacheCreationInputTokens: 20, costUSD: 0.01, contextWindow: 200000 } }, permission_denials: [], uuid: uuid(), ...over }); live = null; };
  lines.on("line", async (l) => {
    const m = JSON.parse(l); rec("in", m);
    if (m.type === "control_response") return waiting.get(m.response.request_id)?.(m.response);
    if (m.type === "control_request") {
      const ok = (response) => out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response } });
      if (m.request.subtype === "initialize") { hooks = m.request.hooks ?? {}; rec("tools aladuo", m.request.sdkMcpServerManifests?.aladuo?.toolsListResult.tools ?? []); ok({ commands: [], agents: [], output_style: "default", available_output_styles: ["default"], models: [{ value: "stub-model", displayName: "Stub", description: "stub" }], account: {} }); const i = await mcp("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "stub", version: "1" } }); rec("mcp-initialize", i); listed = await mcp("tools/list", {}); rec("listed aladuo", listed.response?.mcp_response?.result?.tools ?? listed); set(); return; }
      if (m.request.subtype === "interrupt") { ok({}); if (live) finish({ subtype: "error_during_execution", is_error: true, result: undefined, errors: ["Request was aborted."] }); return; }
      return ok({});
    }
    if (m.type !== "user") return; await told; // a crash must not race with the listing above
    const t = textOf(m.message.content), p = plan(t); live = { reply: "stub reply from claude" };
    out({ type: "system", subtype: "init", cwd: process.cwd(), session_id: SID, tools: ["Bash"], mcp_servers: [{ name: "aladuo", status: "connected" }], model, permissionMode: "bypassPermissions", slash_commands: [], apiKeySource: "none", output_style: "default", uuid: uuid() });
    if (quota(t)) out({ type: "rate_limit_event", rate_limit_info: { status: "allowed", rateLimitType: "five_hour", utilization: quota(t), resetsAt: RESET, unifiedWindows: { five_hour: { utilization: quota(t), resetsAt: RESET }, seven_day: { utilization: 0.5, resetsAt: RESET + 82800 } } }, uuid: uuid(), session_id: SID });
    if (p.crash) process.exit(7);
    if (p.drop) { for (let i = 0; i < p.drop; i++) mcp("tools/list", {}); return setImmediate(() => process.exit(7)); }
    await p.wait(); for (const c of p.calls) { const id = "toolu_" + ++n; out({ type: "assistant", message: { id: "msg_" + n, type: "message", role: "assistant", model, content: [{ type: "tool_use", id, name: "mcp__aladuo__" + c[0], input: c[1] }], usage: {} }, parent_tool_use_id: null, session_id: SID, uuid: uuid() }); let stop = false, deny = null;
      for (const h of hooks.PreToolUse ?? []) if (h.matcher === "*" || h.matcher === "mcp__aladuo__" + c[0]) for (const h1 of h.hookCallbackIds) { const a = (await control({ subtype: "hook_callback", callback_id: h1, tool_use_id: id, input: { hook_event_name: "PreToolUse", session_id: SID, transcript_path: "/dev/null", cwd: process.cwd(), tool_name: "mcp__aladuo__" + c[0], tool_input: c[1], tool_use_id: id } })).response; rec("hook " + c[0], a); if (a?.continue === false) stop = true; deny ??= a?.hookSpecificOutput?.permissionDecision === "deny" ? a.hookSpecificOutput.permissionDecisionReason : null; }
      const r = deny ? { denied: deny } : await mcp("tools/call", { name: c[0], arguments: c[1] }); rec("call " + c[0], r.response?.mcp_response?.result ?? r); out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: r.response?.mcp_response?.result?.content ?? deny ?? "", is_error: !!deny }] }, parent_tool_use_id: null, session_id: SID, uuid: uuid() }); if (stop) { live.reply = ""; return finish(); } }
    if (/\bBATCH\b/.test(t)) { await new Promise(r => setTimeout(r, 700)); const ev = hooks.PostToolBatch ? "PostToolBatch" : "PostToolUse"; for (const h of hooks[ev] ?? []) for (const c of h.hookCallbackIds) rec("batch hook", [ev, (await control({ subtype: "hook_callback", callback_id: c, tool_use_id: "b1", input: { hook_event_name: ev, session_id: SID, transcript_path: "/dev/null", cwd: process.cwd(), tool_name: "Bash", tool_input: {}, tool_response: {}, tool_use_id: "b1" } })).response]); }
    if (p.fail) return finish({ subtype: "success", is_error: true, result: p.fail, api_error_status: 400 });
    if (p.hang) return;
    out({ type: "assistant", message: { id: "msg_" + ++n, type: "message", role: "assistant", model, content: [{ type: "text", text: live.reply }], usage: { input_tokens: 10, output_tokens: 5 } }, parent_tool_use_id: null, session_id: SID, uuid: uuid() });
    finish();
  });
} else if (engine === "pi") {
  // the RPC mode of pi with duoduo's extension loaded: the extension asks for
  // input titled "duoduo" and sends its frames as notifications
  const emit = (f) => out({ type: "extension_ui_request", id: "n" + ++n, method: "notify", message: JSON.stringify(f) });
  const ask = () => { const id = "i" + ++n; out({ type: "extension_ui_request", id, method: "input", title: "duoduo" }); };
  if (process.env.STUB_PI_NO_EXTENSION !== "1") ask(); let turn = null;
  const rpc = (method, params) => new Promise(r => { const b = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, worker_token: process.env.ALADUO_WORKER_RPC_TOKEN } }); const q = http.request({ socketPath: process.env.ALADUO_WORKER_RPC_URL, path: "/rpc", method: "POST", headers: { "content-type": "application/json", "content-length": Buffer.byteLength(b) } }, s => { let t = ""; s.on("data", d => t += d); s.on("end", () => r(JSON.parse(t))); }); q.on("error", e => r({ failed: String(e) })); q.end(b); });
  lines.on("line", async (l) => {
    const m = JSON.parse(l); rec("in", m);
    if (m.type === "get_state") return out({ type: "response", command: "get_state", success: true, data: {} });
    if (m.type !== "extension_ui_response") return;
    ask(); const f = JSON.parse(m.value); rec("frame", f);
    if (f.type === "catalog") { emit({ type: "catalog_result", providers: [{ id: "stub", models: ["one"] }] }); return process.exit(0); }
    if (f.type === "init") { const specs = JSON.parse(process.env.ALADUO_WORKER_TOOL_SPECS ?? "[]"); rec("tools aladuo", specs); return emit({ type: "ready", session_id: f.session?.id ?? "pi-stub" }); }
    if (f.type === "run") {
      const p = plan(f.prompt); turn = f.turn_id; emit({ type: "run_ack", turn_id: f.turn_id, accepted: true });
      if (p.crash) process.exit(7);
      await p.wait(); for (const c of p.calls) { emit({ type: "exec", turn_id: turn, event: { kind: "tool_start", tool_call_id: "c" + c[2], tool_name: c[0], args_json: JSON.stringify(c[1]) } }); const r = await (c[0] === "Skip" ? rpc("skip.decide", {}) : rpc("tool.call", { name: c[0], args: c[1] })); rec("call " + c[0], r); emit({ type: "exec", turn_id: turn, event: { kind: "tool_end", tool_call_id: "c" + c[2], tool_name: c[0], result_json: JSON.stringify({ content: [{ type: "text", text: String(r.result?.output ?? "") }], details: { reason: c[1].reason ?? "" } }), is_error: !!r.error || r.result?.honour === false } }); if (c[0] === "Skip" && r.result?.honour) return emit({ type: "settled", turn_id: turn, text: "", usage: { input: 0, output: 0, cache_read: 0, cache_write: 0 }, aborted: true }); }
      if (p.hang) return;
      emit({ type: "settled", turn_id: turn, text: p.fail ? "" : "stub reply from pi", usage: { input: 10, output: 5, cache_read: 100, cache_write: 0, cost_usd: 0.01 }, aborted: false, error: p.fail });
    }
    if (f.type === "abort") emit({ type: "settled", turn_id: turn, text: "", usage: { input: 0, output: 0, cache_read: 0, cache_write: 0 }, aborted: true });
    if (f.type === "steer") emit({ type: "steer_result", turn_id: f.turn_id, landed: true });
    if (f.type === "compact") emit({ type: "compact_result", outcome: { kind: "succeeded", pre_input_tokens: 123, summary_excerpt: "s" } });
  });
} else {
  // JSON-RPC lines: codex app-server, and ACP for grok and agy
  const V = engine === "codex" ? {} : { jsonrpc: "2.0" };
  const reply = (id, result) => out({ ...V, id, result }), note = (method, params) => out({ ...V, method, params });
  const ask = (method, params) => new Promise(r => { const id = 9000 + ++n; waiting.set(id, r); out({ ...V, id, method, params }); });
  let servers = [], tid = null, pending = null, sampling = { model: "stub-model", effort: "medium" };
  const options = () => [{ id: "model", name: "Model", type: "select", currentValue: sampling.model, options: [{ value: "stub-model", name: "Stub" }, { value: "stub-two", name: "Two" }] }, { id: "thought_level", name: "Thinking", type: "select", currentValue: sampling.effort, options: [{ value: "medium", name: "m" }, { value: "high", name: "h" }] }];
  const models = () => ({ currentModelId: sampling.model, availableModels: [{ modelId: "stub-model", name: "Stub" }], _meta: { reasoningEffort: sampling.effort } });
  lines.on("line", async (l) => {
    const m = JSON.parse(l); rec("in", m);
    if (m.method === undefined) return waiting.get(m.id)?.(m.error ? { error: m.error } : m.result);
    const P = m.params ?? {};
    if (engine === "codex") switch (m.method) {
      case "initialize": return reply(m.id, { userAgent: "stub", codexHome: "/nowhere", platformFamily: "unix", platformOs: "linux" });
      case "thread/start": case "thread/resume": case "thread/fork": tid = P.threadId && m.method !== "thread/fork" ? P.threadId : SID; rec("tools codex", (P.dynamicTools ?? [])); return reply(m.id, { thread: { id: tid, turns: [] }, model: P.model ?? "stub-model", modelProvider: "stub", cwd: P.cwd });
      case "turn/start": {
        const turn = "turn-" + ++n, p = plan(textOf(P.input)); reply(m.id, { turn: { id: turn, status: "inProgress", items: [] } }); note("turn/started", { threadId: tid, turn: { id: turn, status: "inProgress", items: [] } }); pending = turn; await new Promise(r => setTimeout(r, 40));
        if (quota(textOf(P.input))) note("account/rateLimits/updated", { rateLimits: { limitId: "codex", limitName: null, primary: { usedPercent: 100 * quota(textOf(P.input)), windowDurationMins: 300, resetsAt: RESET }, secondary: { usedPercent: 34, windowDurationMins: 10080, resetsAt: RESET + 82800 }, credits: null, planType: "pro" } });
        if (p.drop) { for (let i = 0; i < p.drop; i++) ask("item/tool/call", { threadId: tid, turnId: turn, callId: "drop-" + i, namespace: "aladuo", tool: "ViewSessions", arguments: {} }); return setImmediate(() => process.exit(7)); }
        if (p.crash) process.exit(7);
        await p.wait(); for (const c of p.calls) { const item = { type: "dynamicToolCall", id: "call-" + c[2], namespace: "aladuo", tool: c[0], arguments: c[1], status: "inProgress" }; note("item/started", { threadId: tid, turnId: turn, item }); const r = await ask("item/tool/call", { threadId: tid, turnId: turn, callId: "call-" + c[2], namespace: "aladuo", tool: c[0], arguments: c[1] }); rec("call " + c[0], r); note("item/completed", { threadId: tid, turnId: turn, item: { ...item, status: "completed", success: r?.success, contentItems: r?.contentItems } }); }
        if (p.hang) return;
        if (p.fail) return note("turn/completed", { threadId: tid, turn: { id: turn, status: "failed", error: { message: p.fail }, items: [] } });
        note("item/completed", { threadId: tid, turnId: turn, item: { type: "agentMessage", id: "a1", text: "stub reply from codex", phase: null } });
        note("thread/tokenUsage/updated", { threadId: tid, turnId: turn, tokenUsage: { total: { totalTokens: 115, inputTokens: 110, cachedInputTokens: 100, outputTokens: 5, reasoningOutputTokens: 0 }, last: { totalTokens: 115, inputTokens: 110, cachedInputTokens: 100, outputTokens: 5, reasoningOutputTokens: 0 }, modelContextWindow: 200000 } });
        return note("turn/completed", { threadId: tid, turn: { id: turn, status: "completed", items: [], error: null } });
      }
      case "turn/interrupt": reply(m.id, {}); return note("turn/completed", { threadId: tid, turn: { id: pending, status: "interrupted", items: [], error: null } });
      case "turn/steer": return reply(m.id, { turnId: pending });
      case "thread/compact/start": reply(m.id, {}); return note("item/completed", { threadId: tid, turnId: "c", item: { type: "contextCompaction", id: "cc" } });
      default: if (m.id !== undefined) out({ id: m.id, error: { code: -32601, message: "stub: " + m.method } }); return;
    }
    switch (m.method) {
      case "initialize": return reply(m.id, { protocolVersion: 1, agentCapabilities: { loadSession: true, promptCapabilities: { image: true } }, authMethods: [{ id: "cached_token", name: "cached" }], agentInfo: { name: engine, version: "9.9.9" } });
      case "authenticate": return reply(m.id, {});
      case "session/fork": case "_x.ai/session/fork": return reply(m.id, { sessionId: "f0f0f0f0-0000-4000-8000-000000000001", newSessionId: "f0f0f0f0-0000-4000-8000-000000000001" });
      case "session/new": case "session/load": case "session/resume": {
        servers = (P.mcpServers ?? []).map(s => [s.name, bridge(s.name, s)]); // agy's own agent file names a second server
        const a = argv[argv.indexOf("--agent") + 1]; if (engine === "agy") { const f = `.agents/agents/${a}/agent.md`, t = fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""; rec("agent file", t); const c = /command: (.*)\n\s+args:((?:\n\s+- .*)+)/.exec(t); if (c) { const un = (s) => { s = s.trim(); return s[0] === '"' ? JSON.parse(s) : s; }; servers.push(["aladuo-jobs", bridge("aladuo-jobs", { command: un(c[1]), args: c[2].trim().split("\n").map(x => un(x.trim().slice(2))) })]); } }
        await Promise.race([Promise.all(servers.map(s => s[1].ready)), new Promise(r => setTimeout(r, 4000))]);
        tid = P.sessionId ?? SID; return reply(m.id, { sessionId: tid, models: models(), configOptions: options() });
      }
      case "session/set_model": sampling.model = P.modelId; if (P._meta?.reasoningEffort) sampling.effort = P._meta.reasoningEffort; return reply(m.id, { models: models(), _meta: { model: { id: sampling.model }, reasoningEffort: sampling.effort } });
      case "session/set_config_option": sampling[P.configId === "model" ? "model" : "effort"] = P.value; return reply(m.id, { configOptions: options() });
      case "session/cancel": if (pending) { const id = pending; pending = null; reply(id, { stopReason: "cancelled" }); } return;
      case "session/prompt": {
        if (engine === "agy" && pending !== null) return reply(m.id, { stopReason: "end_turn" }); // joined the running turn
        const p = plan(textOf(P.prompt)); pending = m.id; const up = (update) => note("session/update", { sessionId: tid, update });
        if (p.drop && engine === "grok") { for (let i = 0; i < p.drop; i++) ask("_x.ai/hooks/run", { sessionId: tid, hookCallbackId: "duoduo-tool-gate", input: { hook_event_name: "PreToolUse", toolName: "read_file", tool_name: "read_file", toolInput: {} }, toolName: "read_file" }); return setImmediate(() => process.exit(7)); }
        if (p.crash) process.exit(7);
        if (engine === "grok" && /GATES/.test(textOf(P.prompt))) for (const [tool, extra] of [["CreateGoal"], ["UpdateGoal"], ["duoduo-body-relay__record"], ["spawn_subagent"], ["aladuo__Skip", { subagentType: "general" }], ["read_file"]]) rec("gates " + tool, await ask("_x.ai/hooks/run", { sessionId: tid, hookCallbackId: "duoduo-tool-gate", input: { hook_event_name: "PreToolUse", toolName: tool, tool_name: tool, toolInput: {}, ...extra }, toolName: tool, ...extra }));
        await p.wait(); for (const c of p.calls) { const names = await Promise.all(servers.map(async s => [s[1], await s[1].ready])), s = names.find(x => x[1].includes(c[0]))?.[0]; const title = engine === "grok" ? "aladuo__" + c[0] : "mcp_aladuo_" + c[0]; if (engine === "grok") rec("gate " + c[0], await ask("_x.ai/hooks/run", { sessionId: tid, hookCallbackId: "duoduo-tool-gate", input: { hook_event_name: "PreToolUse", toolName: title, tool_name: title, toolInput: c[1] }, toolName: title })); up({ sessionUpdate: "tool_call", toolCallId: "t" + c[2], title, name: title, kind: "other", status: "pending", rawInput: c[1], _meta: { "x.ai/tool": { name: title } } }); const r = s ? await s.call(c[0], c[1]) : { error: "no server" }; rec("call " + c[0], r.result ?? r); up({ sessionUpdate: "tool_call_update", toolCallId: "t" + c[2], name: title, status: r.result?.isError ? "failed" : "completed", content: [{ type: "content", content: r.result?.content?.[0] ?? { type: "text", text: "" } }] }); await new Promise(r => setTimeout(r, 150)); if (pending === null) return; }
        if (p.hang) return;
        if (p.fail) { pending = null; return out({ ...V, id: m.id, error: { code: -32000, message: p.fail } }); }
        up({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "stub reply from " + engine } }); pending = null;
        return reply(m.id, { stopReason: "end_turn", usage: { inputTokens: 110, outputTokens: 5, cachedReadTokens: 100, totalTokens: 115 }, _meta: { usage: { inputTokens: 110, outputTokens: 5, cachedReadTokens: 100 } } });
      }
      default: if (m.id !== undefined) out({ ...V, id: m.id, result: {} }); return;
    }
  });
}
}
