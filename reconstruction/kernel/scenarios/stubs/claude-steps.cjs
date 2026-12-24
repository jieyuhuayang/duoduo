#!/usr/bin/env node
// A stand-in for the Claude Code executable: speaks stream-json on stdin/stdout,
// reaches no model and reads no login. Both releases run it through
// CLAUDE_CODE_EXECUTABLE. Everything it receives (argv, env, every stdin
// frame) and what it does is appended to $HOME/stub/<n>-<pid>.jsonl.
//
// A user message may carry a script: `DO(step; step; ...)`, the last one in the
// message wins. A message containing SLOWINIT is accepted 0.9 s late. Steps:
// `sleep <ms>`, `wait <name>` (until $HOME/stub/go-<name> exists), `text <words>`, `batch` (one Bash call: PreToolUse/PostToolUse/
// PostToolBatch hooks; text a hook adds is remembered), `skip` (the Skip tool,
// honouring a denial), `skipquiet` (no PostToolBatch after a denial), `read` (as `batch`, by a subagent), `call <tool> <base64
// JSON>` (a tool of the aladuo server), `echo` (answer with the
// text that was joined), `crash`, `crashfresh
// <name>` (only the first time), `bg <name>` (a
// background task whose own turn waits for go-<name>; `bgskip <name>`: that turn
// calls Skip; `bglate <name>`: the same, opened only once the next user message
// has been written to the engine), `compact` (an automatic
// compaction), `noresult`, `maxturns`,
// `apierror` (results that report an error). Without a script: "ok".
const fs = require("node:fs"), path = require("node:path"), crypto = require("node:crypto");
if (process.argv.includes("--version")) { console.log("2.1.354 (Claude Code)"); process.exit(0); }
const dir = path.join(process.env.HOME, "stub"); fs.mkdirSync(dir, { recursive: true });
const n = fs.readdirSync(dir).filter(f => f.endsWith(".jsonl")).length, file = path.join(dir, `${String(n).padStart(2, "0")}-${process.pid}.jsonl`);
const t0 = Date.now(), log = (o) => fs.appendFileSync(file, JSON.stringify({ t: Date.now() - t0, at: Date.now(), ...o }) + "\n"); const out = (o) => process.stdout.write(JSON.stringify(o) + "\n");
const env = {}; for (const k of Object.keys(process.env).sort()) env[k] = k === "ANTHROPIC_API_KEY" ? "<key>" : process.env[k];
log({ ev: "start", argv: process.argv.slice(2), env, cwd: process.cwd() });
const ri = process.argv.findIndex(a => a === "--resume" || a.startsWith("--resume=")), resume = ri < 0 ? null : process.argv[ri].includes("=") ? process.argv[ri].slice(9) : process.argv[ri + 1];
const session_id = resume ?? crypto.randomUUID(); log({ ev: "session", id: session_id }); const tag = () => ({ session_id, uuid: crypto.randomUUID() });
const usage = { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 100, cache_read_input_tokens: 1000 }, model = "claude-stub"; let hooks = {}, cost = 0, seq = 0;
const waiting = new Map(), queue = []; let task = null, busy = false, joined = [], ended = false;
const ask = (request) => new Promise(ok => { const id = `stub-${++seq}`; waiting.set(id, ok); out({ type: "control_request", request_id: id, request }); });
const hook = async (event, tool, input) => { const got = []; for (const m of hooks[event] ?? []) if (!m.matcher || m.matcher === "*" || new RegExp(`^(?:${m.matcher})$`).test(tool)) for (const id of m.hookCallbackIds) { const r = await ask({ subtype: "hook_callback", callback_id: id, input: { hook_event_name: event, session_id, transcript_path: path.join(dir, "transcript.jsonl"), cwd: process.cwd(), tool_name: tool, tool_use_id: "toolu_stub", tool_input: {}, ...input }, tool_use_id: "toolu_stub" }); log({ ev: "hook", event, id, answer: r }); got.push(r?.response ?? r); } return got; };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const assistant = (content, parent = null) => out({ type: "assistant", message: { id: "msg_" + crypto.randomUUID().slice(0, 8), type: "message", role: "assistant", model, content, stop_reason: null, usage }, parent_tool_use_id: parent, ...tag() });
async function tool(sub) {
  const id = "toolu_" + crypto.randomUUID().slice(0, 8), who = sub ? { agent_id: "agent-1", agent_type: "general" } : {}; assistant([{ type: "tool_use", id, name: "Bash", input: { command: "true" } }], sub ? "toolu_parent" : null);
  await hook("PreToolUse", "Bash", who); const a = await hook("PostToolUse", "Bash", { ...who, tool_response: "ok" }); const b = await hook("PostToolBatch", "Bash", { ...who, tool_calls: [{ tool_name: "Bash", tool_use_id: id, tool_input: {}, tool_response: "ok" }] });
  out({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content: "ok" }] }, parent_tool_use_id: sub ? "toolu_parent" : null, ...tag() });
  take([...a, ...b]);
}
function take(answers) { for (const r of answers) { const c = r?.hookSpecificOutput?.additionalContext; if (c) { joined.push(c); log({ ev: "joined", text: c }); } } }
async function call(name, args) { const r = await ask({ subtype: "mcp_message", server_name: "aladuo", message: { jsonrpc: "2.0", id: ++seq, method: "tools/call", params: { name, arguments: args } } }); log({ ev: "called", name, answer: r }); }
async function skip(quiet = false) {
  const id = "toolu_" + crypto.randomUUID().slice(0, 8); assistant([{ type: "tool_use", id, name: "mcp__aladuo__Skip", input: { reason: "nothing to say" } }]);
  const pre = await hook("PreToolUse", "mcp__aladuo__Skip", { tool_input: { reason: "nothing to say" } }); const denied = pre.find(r => r?.hookSpecificOutput?.permissionDecision === "deny");
  if (denied) { log({ ev: "skip-denied", reason: denied.hookSpecificOutput.permissionDecisionReason }); if (!quiet) take(await hook("PostToolBatch", "mcp__aladuo__Skip", {})); return false; }
  const r = await ask({ subtype: "mcp_message", server_name: "aladuo", message: { jsonrpc: "2.0", id: ++seq, method: "tools/call", params: { name: "Skip", arguments: { reason: "nothing to say" } } } }); log({ ev: "skip-called", answer: r });
  const stopped = pre.find(x => x?.continue === false); if (stopped) log({ ev: "skip-stop", reason: stopped.stopReason ?? null });
  return !!stopped;
}
async function turn(frame) {
  busy = true; const c = frame.message.content, text = typeof c === "string" ? c : c.filter(b => b.type === "text").map(b => b.text).join("\n"); joined = [];
  if (text.includes("SLOWINIT")) { log({ ev: "step", op: "slowinit" }); await sleep(900); }
  const uuids = frame.uuid ? { user_message_uuid: frame.uuid, user_message_uuids: [frame.uuid] } : {}; if (frame.uuid) out({ type: "command_lifecycle", command_uuid: frame.uuid, state: "started", ...tag() });
  out({ type: "system", subtype: "init", cwd: process.cwd(), tools: [], mcp_servers: [], model, permissionMode: "bypassPermissions", slash_commands: [], apiKeySource: "none", output_style: "default", ...uuids, ...tag() });
  const all = [...text.matchAll(/DO\(([^)]*)\)/g)]; let answer = "ok", stop = false, bad = false;
  for (const s of all.length ? all.at(-1)[1].split(";") : []) {
    const [op, ...rest] = s.trim().split(" "), arg = rest.join(" "); log({ ev: "step", op, arg });
    if (op === "sleep") await sleep(+arg); else if (op === "wait") while (!fs.existsSync(path.join(dir, "go-" + arg))) await sleep(20);
    else if (op === "text") answer = arg; else if (op === "batch") await tool(false); else if (op === "read") await tool(true); else if (op === "call") await call(rest[0], JSON.parse(Buffer.from(rest[1], "base64").toString())); else if (op === "skip" || op === "skipquiet") { if (await skip(op === "skipquiet")) { stop = true; break; } }
    else if (op === "echo") answer = joined.length ? "joined: " + joined.join(" ").replace(/DO\([^)]*\)/g, "").replace(/\s+/g, " ").trim().slice(0, 200) : "nothing joined"; else if (op === "crash" || op === "crashfresh") { if (op === "crash" || !fs.existsSync(path.join(dir, "crashed-" + arg))) { fs.writeFileSync(path.join(dir, "crashed-" + arg), ""); process.stderr.write("stub crash\n"); process.exit(7); } } else if (op === "compact") { const pc = await hook("PreCompact", "", { trigger: "auto" }); log({ ev: "precompact", answer: pc }); out({ type: "system", subtype: "compact_boundary", compact_metadata: { trigger: "auto", pre_tokens: 150000, post_tokens: 9000 }, ...tag() }); } else if (op === "bg" || op === "bgskip" || op === "bglate") task = { name: arg, skips: op !== "bg", late: op === "bglate" }; else if (op === "noresult") bad = "error_during_execution"; else if (op === "maxturns") bad = "error_max_turns"; else if (op === "apierror") bad = "success";
  }
  if (bad === "success") answer = "API Error: 500 stub backend"; if (!stop && (!bad || bad === "success")) assistant([{ type: "text", text: answer }]); cost += 0.01;
  out({ type: "result", subtype: bad || "success", is_error: !!bad, duration_ms: 1, duration_api_ms: 1, num_turns: 1, ...(bad && bad !== "success" ? { errors: ["stub error"] } : { result: stop ? "" : answer }), stop_reason: "end_turn", total_cost_usd: cost, usage, modelUsage: { [model]: { inputTokens: 10, outputTokens: 5, cacheReadInputTokens: 1000, cacheCreationInputTokens: 100, costUSD: cost } }, permission_denials: [], ...uuids, ...tag() });
  if (frame.uuid) out({ type: "command_lifecycle", command_uuid: frame.uuid, state: "completed", ...tag() }); log({ ev: "result", answer, stop, bad }); busy = false; next();
}
// a background task ends after the turn: Claude Code reports it and opens a turn of its own
async function own({ name, skips }) {
  busy = true; joined = []; out({ type: "system", subtype: "task_notification", task_id: "task-1", status: "completed", summary: "background task done", output_file: "/dev/null", ...tag() });
  out({ type: "system", subtype: "init", cwd: process.cwd(), tools: [], mcp_servers: [], model, permissionMode: "bypassPermissions", slash_commands: [], apiKeySource: "none", output_style: "default", ...tag() }); log({ ev: "own turn", name });
  while (!fs.existsSync(path.join(dir, "go-" + name))) await sleep(20); if (skips && await skip()) { out({ type: "result", subtype: "success", is_error: false, duration_ms: 1, duration_api_ms: 1, num_turns: 1, result: "", stop_reason: "end_turn", total_cost_usd: cost, usage, modelUsage: {}, permission_denials: [], origin: { kind: "task-notification" }, ...tag() }); log({ ev: "own result", answer: "", stop: true }); busy = false; return next(); } await tool(false); const answer = "task report" + (joined.length ? "; joined: " + joined.join(" ") : ""); assistant([{ type: "text", text: answer }]); cost += 0.01;
  out({ type: "result", subtype: "success", is_error: false, duration_ms: 1, duration_api_ms: 1, num_turns: 1, result: answer, stop_reason: "end_turn", total_cost_usd: cost, usage, modelUsage: {}, permission_denials: [], origin: { kind: "task-notification" }, ...tag() }); log({ ev: "own result", answer }); busy = false; next();
}
function next() { if (busy) return; if (task && (!task.late || queue.length)) { const t = task; task = null; return void own(t); } const f = queue.shift(); if (f) turn(f); else if (ended) { log({ ev: "eof" }); process.exit(0); } }
let buf = ""; process.stdin.setEncoding("utf8");
process.stdin.on("data", d => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) frame(JSON.parse(l)); } });
process.stdin.on("end", () => { ended = true; log({ ev: "stdin closed" }); next(); });
process.on("SIGTERM", () => { log({ ev: "SIGTERM", busy }); process.exit(143); });
function frame(f) {
  log({ ev: "in", frame: f });
  if (f.type === "control_response") { const id = f.response?.request_id, ok = waiting.get(id); waiting.delete(id); return ok?.(f.response.response); }
  if (f.type === "control_request") {
    const r = f.request; if (r.subtype === "initialize") hooks = r.hooks ?? {};
    const answer = r.subtype === "initialize" ? { commands: [], output_style: "default", available_output_styles: ["default"], models: [{ value: "default", displayName: "Default", description: "" }], account: {} } : r.subtype === "get_context_usage" ? { totalTokens: 1115, maxTokens: 200000, categories: [] } : {};
    return out({ type: "control_response", response: { subtype: "success", request_id: f.request_id, response: answer } });
  }
  if (f.type === "user") { queue.push(f); next(); }
}
