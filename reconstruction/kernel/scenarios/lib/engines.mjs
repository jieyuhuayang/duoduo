// Shared by scenarios 30-39: put stand-ins for the five engine CLIs
// (stubs/engines.cjs) on the isolated PATH, give a session one message at a time,
// read back what the stand-ins recorded.
import fs from "node:fs";
import path from "node:path";
import { STUBS } from "./daemon.mjs";
import { events, outbox, rows, waitFor } from "./state.mjs";
export { events, outbox, waitFor };
export const ENGINES = ["claude", "codex", "grok", "agy", "pi"];
const STUB = path.join(STUBS, "engines.cjs");
export function install(d, engines = ENGINES) {
  d.recdir = path.join(d.home, "rec"); fs.mkdirSync(d.recdir, { recursive: true });
  for (const e of engines) { const f = path.join(e === "claude" ? d.recdir : d.bin, e === "claude" ? "claude-stub" : e); fs.writeFileSync(f, `#!/bin/sh\nexec "${process.execPath}" "${STUB}" ${e} "${path.join(d.recdir, e + ".jsonl")}" "$@"\n`, { mode: 0o755 }); }
  return engines.includes("claude") ? { CLAUDE_CODE_EXECUTABLE: path.join(d.recdir, "claude-stub") } : {};
}
export const records = (d, e) => { const f = path.join(d.recdir, e + ".jsonl"); return fs.existsSync(f) ? rows(fs.readFileSync(f, "utf8")) : []; };
export const uninstall = (d, e) => fs.rmSync(e === "claude" ? path.join(d.recdir, "claude-stub") : path.join(d.bin, e));
export const config = (d, name, text) => { const f = path.join(d.home, "aladuo/config", name + ".md"); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); };
export const spawnChannel = (d, e, extra = {}) => d.rpc("sock", "channel.spawn", { channel_kind: "scen", channel_id: "scen-" + e, runtime: e, cwd_abs: d.work, session_key: `scen:${e}`, ...extra });
let k = 0;
// send one message, wait for one more outbox record of the session -> that record (null: none came)
export async function say(d, e, text, { wait = true, ms } = {}) {
  const sk = `scen:${e}`, before = new Set(outbox(d, sk).map(o => o.id));
  const r = await d.rpc("sock", "channel.ingress", { session_key: sk, channel_id: "scen-" + e, source_kind: "scen", text, idempotency_key: "k" + ++k });
  if (r.error || r.failed) return { refused: r }; if (!wait) return r;
  return waitFor(() => outbox(d, sk).find(o => !before.has(o.id)), ms);
}
// environment of a child against the daemon's: what was added, changed, removed
export function envDelta(d, child, base) { const o = {}; for (const [n, v] of Object.entries(child)) if (base[n] !== v) o["+" + n] = v; for (const n of Object.keys(base)) if (!(n in child)) o["-" + n] = base[n]; return Object.fromEntries(Object.entries(o).sort()); }
// a bootstrap directory whose only background partitions are ours: {name: frontmatter lines}
export function bootstrap(d, partitions) {
  const to = path.join(d.home, "boot"); fs.cpSync(path.resolve(d.rel, "../../bootstrap"), to, { recursive: true }); const sub = path.join(to, "subconscious");
  for (const e of fs.readdirSync(sub, { withFileTypes: true })) if (e.isDirectory()) fs.rmSync(path.join(sub, e.name), { recursive: true });
  for (const [n, fm] of Object.entries(partitions)) { fs.mkdirSync(path.join(sub, n)); fs.writeFileSync(path.join(sub, n, "CLAUDE.md"), `---\nschedule:\n  enabled: true\n  cooldown_ticks: 0\n  max_duration_ms: 20000\n${fm}---\n\n# ${n}\n\nBODY OF ${n}\n`); }
  return { ALADUO_BOOTSTRAP_DIR: to };
}
// what a stub was offered: one entry per process, by server; codex wraps its tools in a namespace
export const tools = (d, e) => { const o = {}; for (const r of records(d, e)) if (r.kind.startsWith("tools ")) (o[r.pid] ??= {})[r.kind.slice(6)] = r.v.flatMap(t => t.tools ?? [t]); return o; };
