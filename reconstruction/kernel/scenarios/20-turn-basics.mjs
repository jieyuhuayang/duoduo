// A normal turn, on a scripted Claude: argv, environment, the initialize request
// (system prompt, hooks), the user message, the answer and the state file.
import { Stub, until, sleep } from "./lib/claude-turns.mjs";
export default async function (d) {
  const s = new Stub(d); await s.start(); const ch = await s.spawn("basic");
  await s.say(ch, "hello DO(text first)", { display_name: "Room" }); await s.results(1); await until("an outbox record", () => s.outbox(ch).length >= 1);
  await s.say(ch, "again DO(batch; text second)"); await s.results(2); await until("second record", () => s.outbox(ch).length >= 2); await sleep(300);
  const start = s.rows("start"); d.expect("one process serves two turns", start.length === 1);
  d.step("argv", start[0].argv); d.step("environment", start[0].env);
  const inputs = s.rows("in").map(x => x.frame); const init = inputs.find(f => f.type === "control_request" && f.request.subtype === "initialize").request;
  for (const [k, v] of Object.entries(init)) d.step(`initialize ${k}`, v);
  const isNew = d.kind === "new"; d.expect("the hooks registered", Object.keys(init.hooks).sort().join() === (isNew ? "PostToolBatch,PreCompact,PreToolUse" : "PostToolUse,PreToolUse")); d.expect("--allowedTools for duoduo's own tools", start[0].argv.some(a => a.startsWith("--allowedTools=")) === !isNew); d.expect("NoDefaultCurrentDirectoryInExePath in the environment", ("NoDefaultCurrentDirectoryInExePath" in start[0].env) === !isNew);
  d.step("control requests", inputs.filter(f => f.type === "control_request").map(f => f.request.subtype));
  d.step("context usage request", inputs.find(f => f.request?.subtype === "get_context_usage")?.request);
  d.step("prompts", s.prompts().map(p => p.text)); d.step("hooks", s.rows("hook").map(h => [h.event, h.id, h.answer]));
  d.expect("both answers reach the outbox, each for its message", s.outbox(ch).map(o => o.payload.text).join() === "first,second" && new Set(s.outbox(ch).map(o => o.in_reply_to_event_id)).size === 2); d.expect("the prompts are the texts as sent", s.prompts().map(p => p.text).join("|") === "hello DO(text first)|again DO(batch; text second)");
  d.step("outbox", s.outbox(ch)); d.step("state", s.state(ch)); d.step("events", s.events().map(e => e.type));
}
