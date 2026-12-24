// The memory check on one fixture directory: every ticket it writes, whether it
// touches the directory, what a second beat does, and what is withdrawn.
import crypto from "node:crypto";
import { sleep } from "./lib/daemon.mjs";
import { events, list, partition, put, read, until } from "./lib/jobs.mjs";
import { fixture } from "./lib/memory-fixture.mjs";
import fs from "node:fs";
export default async function (d) {
  fixture(d); await d.start({ ALADUO_CADENCE_INTERVAL_MS: "2500", CLAUDE_CODE_EXECUTABLE: "/nonexistent/claude" }); // no engine: partitions are refused, tickets stay
  const inboxes = () => Object.fromEntries(list(d, ".aladuo/var/subconscious").flatMap(p => list(d, `.aladuo/var/subconscious/${p}/inbox`).map(f => [`${p}/${f}`, read(d, `.aladuo/var/subconscious/${p}/inbox/${f}`)])));
  const tree = () => { const h = crypto.createHash("sha256"), walk = (p) => { for (const f of list(d, p)) { const q = `${p}/${f}`; if (fs.statSync(`${d.home}/${q}`).isDirectory()) walk(q); else h.update(q + "\0" + read(d, q) + fs.statSync(`${d.home}/${q}`).mtimeMs); } }; walk("aladuo/memory"); return h.digest("hex"); };
  const before = tree(), ticks = () => events(d).filter(e => e.type === "system.cadence_tick").length;
  await until("the first beat", () => ticks() >= 1); await sleep(1200); const one = inboxes();
  d.step("tickets", Object.keys(one).join("\n")); for (const [k, v] of Object.entries(one)) d.step(`ticket ${k}`, v);
  const kinds = ["scan-gap", "activation-report", "claude-compress", "claude-flatten", "claude-lint", "entity-converge-unwired", "fold-gap", "merge-twin", "orphan-islands", "orphan-newborn-newborn-topic", "lesson-long", "old-pattern"]; d.expect("each of the twelve signals writes its ticket", kinds.every(k => Object.keys(one).some(f => f.endsWith(`/${k}.md.pending`))));
  d.step("handed spans", read(d, ".aladuo/var/memory/gap-handed-days.txt")); d.step("telemetry", list(d, ".aladuo/var/telemetry").filter(f => /jsonl$/.test(f)).map(f => read(d, `.aladuo/var/telemetry/${f}`)).join("").split("\n").filter(l => /memory_activation/.test(l)).slice(0, 1).join("\n"));
  d.expect("the check does not touch the memory directory", tree() === before);
  d.expect("the check flag is off", (await d.result("tcp", "system.status", {})).memory_check.check_enabled === false);
  const mark = "aladuo-marker\n", kept = ".aladuo/var/subconscious/intuition-weaver/inbox/claude-lint.md.pending"; put(d, kept, mark); put(d, ".aladuo/var/subconscious/intuition-weaver/inbox/own-note.pending", "mine\n"); fs.rmSync(`${d.home}/.aladuo/var/subconscious/gradient-distiller/inbox/scan-gap.md.pending`);
  // repair the headings: that ticket has to be withdrawn
  put(d, "aladuo/memory/CLAUDE.md", read(d, "aladuo/memory/CLAUDE.md").replace("# A heading\n", "").replace("## Second\n", "")); const t = ticks(); await until("two more beats", () => ticks() >= t + 2); await sleep(1200); const two = inboxes();
  d.step("tickets after the headings are gone and scan-gap is acknowledged", Object.keys(two).join("\n")); d.step("the next scan-gap ticket", two["gradient-distiller/scan-gap.md.pending"] ?? "none"); d.step("handed spans at the end", read(d, ".aladuo/var/memory/gap-handed-days.txt"));
  d.expect("a pending ticket is not overwritten", read(d, kept) === mark); d.expect("a ticket no longer due is withdrawn", !("intuition-weaver/claude-flatten.md.pending" in two)); d.expect("files the partition put there stay", "intuition-weaver/own-note.pending" in two);
}
