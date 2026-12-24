// Models, effort, tool lists and model profiles from the config layers: what
// they become on each engine's command line, in its environment and frames.
import fs from "node:fs";
import { ENGINES, config, install, records, say, spawnChannel } from "./lib/engines.mjs";
import { sleep } from "./lib/daemon.mjs";
export default async function (d) {
  const engines = d.kind === "old" ? ENGINES.filter(e => e !== "pi") : ENGINES, env = install(d); fs.symlinkSync(env.CLAUDE_CODE_EXECUTABLE, d.bin + "/claude-by-name");
  await d.start({ CLAUDE_CODE_EXECUTABLE: d.kind === "old" ? env.CLAUDE_CODE_EXECUTABLE : "claude-by-name", ALADUO_PERMISSION_MODE: "plan", ALADUO_CODEX_SANDBOX: "read-only", CLAUDE_CODE_USE_BEDROCK: "", NODE_OPTIONS: "--no-warnings", CLAUDECODE: "1", DEBUG: "x" }); await sleep(300);
  config(d, "runtime", "---\nclaude:\n  model: glm-x\n  model_profiles:\n    glm-x:\n      max_context_tokens: 123456\n      base_url: http://127.0.0.1:9/glm\n      auth_token: sk-glm\n  model_aliases:\n    haiku: glm-small\ncodex:\n  model: codex-global\npi:\n  effort: low\n---\n");
  config(d, "scen", "---\nallowedTools:\n  - Bash(git status)\n  - mcp__other__Tool\ndisallowedTools:\n  - WebFetch\n  - mcp__bad\nclaude:\n  effort: high\n  tools:\n    - WebSearch\ncodex:\n  effort: high\ngrok:\n  model: grok-kind\n  effort: high\nagy:\n  model: stub-two\n  effort: high\npi:\n  model: stub/one\n---\n\nKIND PROMPT\n");
  await Promise.all(engines.map(async e => { await spawnChannel(d, e); await say(d, e, "hello"); }));
  for (const e of engines) {
    const r = records(d, e), s = r.find(x => x.kind === "start")?.v; d.expect(`${e} started`, !!s); d.step(`${e} argv`, s?.argv);
    if (e === "claude") { const has = (a) => s.argv.includes(a); d.expect("claude argv follows the configuration", has("--model=glm-x") && has("--effort=high") && has("--permission-mode=plan") && has("--disallowedTools=mcp__bad") && s.argv.some(a => /^--tools=.*SendMessage,WebSearch$/.test(a)) && s.argv.some(a => (d.kind === "new" ? /^--allowedTools=Bash\(git status\),mcp__other__Tool$/ : /^--allowedTools=mcp__aladuo__.*,Bash\(git status\),mcp__other__Tool$/).test(a))); d.expect("variables kept from claude", ["CLAUDECODE", "NODE_OPTIONS", "DEBUG"].every(n => !(n in s.env))); }
    if (e === "codex") d.expect("codex sandbox and model", /"sandbox":"read-only"/.test(JSON.stringify(r)) && /"model":"codex-global"/.test(JSON.stringify(r)));
    if (e === "pi") d.expect("pi excludes every disallowed tool", JSON.stringify(r.find(x => x.v?.type === "init").v.exclude_tools) === '["WebFetch","mcp__bad"]');
    if (e === "claude") { const f = s.argv.find(a => a.includes("claude-settings/")), p = f?.replace(/^--settings=/, ""); d.step("claude settings file", p && fs.existsSync(p) ? [p.replace(/\w{20,}\.json/, "<name>.json"), (fs.statSync(p).mode & 0o777).toString(8), JSON.parse(fs.readFileSync(p, "utf8"))] : null); d.step("claude environment", Object.fromEntries(["CLAUDECODE", "NODE_OPTIONS", "DEBUG", "ALADUO_PERMISSION_MODE", "CLAUDE_CODE_MAX_CONTEXT_TOKENS", "ANTHROPIC_BASE_URL", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_USE_BEDROCK"].map(n => [n, s.env[n] ?? null]))); }
    d.step(`${e} frames`, r.filter(x => (x.kind === "in" && x.v.method && x.v.method !== "initialize") || x.kind === "frame").map(x => JSON.parse(JSON.stringify(x.v, (k, v) => (typeof v === "string" && v.length > 300 ? `(${v.length} characters, KIND PROMPT ${v.includes("KIND PROMPT")})` : k === "dynamicTools" || k === "mcpServers" ? "(left out)" : v)))));
  }
}
