// Stale, git-tracked orphans with the forget flags off, then on: what the daemon
// removes. Then the CLI's `memory reclaim` on the same directory.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { events, list, partition, put, read, until } from "./40-lib/helper.mjs";
import { fixture } from "./40-lib/memory-fixture.mjs";
import { sleep } from "./lib.mjs";
export default async function (d) {
  fixture(d); partition(d, "pattern-tracker", "schedule:\n  enabled: true\n  cooldown_ticks: 1"); const env = { ALADUO_CADENCE_INTERVAL_MS: "1500", CLAUDE_CODE_EXECUTABLE: "/nonexistent/claude" }, topics = () => list(d, "aladuo/memory/topics");
  const ticks = () => events(d).filter(e => e.type === "system.cadence_tick").length, beats = async (n) => { const t = ticks(); await until(`${n} beats`, () => ticks() >= t + n); await sleep(500); };
  const flags = async () => { const m = (await d.rpc("tcp", "system.status", {})).result.memory_check; return { check_enabled: m.check_enabled, forget_enabled: m.forget_enabled }; };
  await d.start(env); put(d, "aladuo/memory/topics/stale-untracked-2.md", "# Stale, never committed\n", 240 * 3600e3); const git = (...a) => spawnSync("git", ["-C", path.join(d.home, "aladuo"), ...a], { encoding: "utf8", env: { PATH: process.env.PATH, HOME: d.home, GIT_CONFIG_NOSYSTEM: "1" } }).stdout; const all = topics();
  const inbox = () => list(d, ".aladuo/var/subconscious/pattern-tracker/inbox").filter(f => /pending$/.test(f));
  await beats(2); d.step("flags off", await flags()); d.step("tickets for a partition without a contract, flags off", inbox().length); d.expect("nothing is removed with the flags off", topics().length === all.length); await d.stop(); d.dead = false;
  await d.start({ ...env, ALADUO_EXP_MEMORY_FORGET: "1" }); await beats(2); d.step("forget without check", await flags()); d.expect("nothing is removed without the check flag", topics().length === all.length); await d.stop(); d.dead = false;
  await d.start({ ...env, ALADUO_EXP_MEMORY_FORGET: "1", ALADUO_EXP_MEMORY_CHECK: "1" }); await beats(3); d.step("both flags on", await flags()); d.step("tickets for a partition without a contract, check on", inbox().join("\n")); d.expect("the check flag lets a partition without a contract receive tickets", inbox().length > 0);
  const gone = all.filter(f => !topics().includes(f)); d.step("removed with both flags on", gone.join("\n") || "nothing"); d.step("git status of memory/topics", git("status", "--short", "--", "memory/topics"));
  d.expect(d.kind === "new" ? "the kernel removes nothing although it reports forget_enabled" : "v0.9.1 removes the tracked stale nodes", d.kind === "new" ? gone.length === 0 && (await flags()).forget_enabled : gone.length > 0 && !gone.includes("stale-untracked-2.md"));
  await d.stop();
  const reclaim = (extra = {}) => spawnSync(process.execPath, [path.join(d.rel, "cli.js"), "memory", "reclaim", "--tag=scenario", "--plain"], { cwd: d.work, encoding: "utf8", timeout: 20000, env: { PATH: d.bin, HOME: d.home, TZ: "UTC", ALADUO_PORT: String(d.port), ALADUO_BOOTSTRAP_DIR: path.resolve(d.rel, "../../bootstrap"), ...extra } }), r = reclaim();
  d.step("duoduo memory reclaim", { status: r.status, stdout: r.stdout, stderr: r.stderr.slice(0, 600) }); d.step("removed after reclaim", all.filter(f => !topics().includes(f)).join("\n") || "nothing"); d.expect("the CLI still removes tracked stale nodes", !topics().includes("stale-a.md")); d.expect("an untracked node stays", topics().includes("stale-untracked-2.md"));
  // without the check flag the CLI spares nodes whose producing partition has no contract; with it they go too
  const spared = topics(); const r2 = reclaim({ ALADUO_EXP_MEMORY_CHECK: "1" }); d.step("reclaim again with the check flag", { status: r2.status, stdout: r2.stdout }); d.step("removed by the second reclaim", spared.filter(f => !topics().includes(f)).join("\n") || "nothing"); d.expect("in the end the tracked stale nodes are gone, the untracked one is not", !["groove-refs.md", "lesson-long.md", "just-stale.md", "self-link.md", "stale-a.md", "stale-b.md"].some(f => topics().includes(f)) && topics().includes("stale-untracked-2.md"));
}
