// The kernel takes over a HOME that v0.9.1 has used: a chat with history whose
// memory board holds a stand-alone HTML comment, which the two releases strip
// differently. Is the conversation resumed, and is the board reported as changed?
// The `old` column restarts v0.9.1 on its own HOME, for comparison.
import fs from "node:fs";
import path from "node:path";
import { Stub, until, sleep } from "./lib/claude-turns.mjs";
export default async function (d, { rels }) {
  if (!rels.old) return d.skip("the upgrade from v0.9.1", "no install of v0.9.1 given"); const put = (p, t) => { const f = path.join(d.home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
  put("aladuo/memory/CLAUDE.md", "# Board\n\n<!-- gone -->\n\n- line\n"); const s = new Stub(d), target = d.rel; d.rel = rels.old; await s.start(); const ch = await s.spawn("chat");
  await s.say(ch, "one"); await s.results(1); await until("the state", () => s.state(ch)?.sdk_session_id); await sleep(400); const before = s.state(ch);
  await d.stop(); d.rel = target; await s.start(); await s.say(ch, "two"); await s.results(2); await sleep(400); await s.say(ch, "three"); await s.results(3); await sleep(300);
  const p = s.prompts().map(x => x.text), after = s.state(ch); d.step("prompts", p); d.step("processes", s.runs().map(r => r.rows[0].argv.some(a => a.startsWith("--resume")) ? "resumed" : "new"));
  d.expect("the conversation goes on", s.runs().length === 2 && after.sdk_session_id === before.sdk_session_id); const told = p.filter(t => t.includes("<board-updated>")).length;
  d.expect(d.kind === "new" ? "after the upgrade the chat is told once that the board changed" : "v0.9.1 restarted: not told", told === (d.kind === "new" ? 1 : 0) && !p[2].includes("<board-updated>"));
}
