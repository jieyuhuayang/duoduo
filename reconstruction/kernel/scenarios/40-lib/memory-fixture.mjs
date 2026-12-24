// One memory directory that trips every memory check, plus an event log for the
// gap check and the activation report. Paths in the log are absolute, as the
// engines record them.
import { put } from "./helper.mjs";
const H = 3600e3, D = 24 * H, day = (ms) => new Date(ms).toISOString().slice(0, 10);
export function fixture(d) {
  const old = 10 * D, m = "aladuo/memory", mem = `${d.home}/aladuo/memory`, now = Date.now();
  const board = ["# A heading", "- wired lesson [[lesson-wired]]", "- both kinds [[twin]] and [[old-pattern]]", "- weak one [[weak-pattern]] and [[doomed-pattern]]", "- entity [[acme]] and [[messy]]", "- missing [[ghost]] [[ghost]] [[a/b]]", "- odd [[ spaced ]] [[]] [[half]", "```", "# fenced, not a heading", "```", "## Second", "- long " + "x".repeat(260)];
  for (let i = 0; i < 100; i++) board.push(`- filler ${i}`);
  put(d, `${m}/CLAUDE.md`, board.join("\n") + "\n", old);
  const node = (kind, name, body, age = old) => put(d, `${m}/${kind}/${name}.md`, body, age), good = "## Condition\nwhen\n\n## Procedure\ndo\n";
  node("topics", "lesson-wired", `# Lesson: wired\n\n${good}\nsee [[lesson-second]]\n`); node("topics", "lesson-second", `# Lesson: second\n\n${good}`);
  node("topics", "twin", "# Pattern: twin\n\n**type**: behavioral\n\nold text\n"); node("entities", "twin", "# Twin\n\n## What it is now\n\n## Relationship\n\n## Open variables\n");
  for (const [n, s, w, v] of [["old-pattern", 1, 4, "KEEP"], ["weak-pattern", 0, 5, "REWRITE"], ["doomed-pattern", 0, 9, "REMOVE"]]) { node("topics", n, `# Pattern: ${n}\n\n**type**: behavioral pattern\n\ntext\n`); node("effectiveness", n, `# ${n}\n\nTrajectory: WEAKENING\nSTRENGTHENING=${s} NEUTRAL=2 WEAKENING=${w}\n\nUpdater guidance:\n- ${v}: because\n`); }
  node("effectiveness", "twin", "# twin\n\nTrajectory: STRENGTHENING\nSTRENGTHENING=3 NEUTRAL=0 WEAKENING=0\n\nBoard guidance:\n- KEEP\n");
  node("entities", "acme", "# Acme\n\n## What it is now\nx\n\n## Relationship / stance\ny\n\n## Open variables\nz\n"); node("entities", "messy", "# Messy\n\n2026-01-02 a\n2026-02-03 b\n20260304 c\n2025-01-01 d\n\nsee [[island]]\n"); node("entities", "unwired", "# Unwired\n\n2026-01-02\n\n" + "line\n".repeat(300) + "see [[island-far]]\n");
  node("topics", "lesson-long", `# Lesson: long\n\n${good}\n## History\n${"x\n".repeat(230)}`); node("topics", "groove-refs", `# Groove: refs\n\n${good}\n## References\na\n\n## Log\nb\n`);
  node("topics", "island-far", "# Island\n"); node("topics", "stale-a", "# Stale\n"); node("topics", "stale-b", "# Stale\n"); node("topics", "self-link", "# Self\n[[self-link]]\n");
  node("topics", "newborn-topic", "# New\n", 2 * H); node("topics", "lesson-newborn", `# Lesson: newborn\n\n${good}`, 47 * H); node("topics", "just-stale", "# Edge\n", 49 * H);
  put(d, `${m}/fragments/${day(now - 6 * D)}/f1.md`, "---\nclaude_md_ref: none\n---\n", H);
  const ev = (at, type, source, payload, session_key = "scen:a") => JSON.stringify({ id: `evt_${at}`, ts: new Date(at).toISOString(), type, source, session_key, payload }), log = {};
  const add = (at, ...r) => (log[day(at)] ??= []).push(ev(at, ...r)), chan = { kind: "channel", name: "scen" }, run = { kind: "runner", name: "runner" }, tool = (at, tool_name, input_summary) => add(at, "agent.tool_use", run, { tool_name, input_summary });
  const noon = (n) => Date.parse(day(now - n * D) + "T12:00:00.000Z");
  for (const n of [5, 3, 2]) { add(noon(n) + 60e3, "channel.message", chan, { text: "hi" }); add(noon(n) + H, "channel.message", chan, { text: "again" }); add(noon(n) + 5 * H, "job.complete", { kind: "job", name: "j" }, { job_id: "j" }); }
  tool(noon(5) + 70e3, "Read", `{"file_path":"${mem}/topics/lesson-wired.md"}`); tool(noon(3) + 70e3, "Read", `{"file_path":"${mem}/topics/lesson-wired.md"}`); tool(noon(3) + 80e3, "Bash", `cat ${mem}/topics/island-far.md '${mem}/entities/acme.md'`); tool(noon(3) + 90e3, "Read", `{"file_path":"${mem}/topics/lesson-newborn.md"}`); tool(noon(2) + 70e3, "Edit", `{"file_path":"${mem}/entities/acme.md"}`); tool(noon(2) + 71e3, "write_file", `{"file_path":"${mem}/entities/acme.md"}`);
  add(noon(2) + 72e3, "agent.tool_use", { kind: "meta", name: "subconscious:x" }, { tool_name: "Read", input_summary: `${mem}/topics/stale-a.md` });
  for (const [k, v] of Object.entries(log)) put(d, `.aladuo/var/events/${k}.jsonl`, v.join("\n") + "\n", D);
}
