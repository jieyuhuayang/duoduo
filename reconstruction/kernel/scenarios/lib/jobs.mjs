// Shared by scenarios 40-49: a Claude Code stand-in that follows directives in
// its prompt (stubs/claude-directives.mjs), job files and partitions on disk.
import path from "node:path";
import { STUBS } from "./daemon.mjs";
import { events, exists, json, list, put, read, rows, until, waitFor } from "./state.mjs";
export { events, exists, json, list, put, read, until, waitFor };
export const stubEnv = { CLAUDE_CODE_EXECUTABLE: path.join(STUBS, "claude-directives.mjs") };
export const stub = (d) => rows(read(d, "stub.jsonl"));
export const job = (d, id, cron, body, extra = "", created = new Date().toISOString()) => put(d, `.aladuo/var/jobs/active/${id}.md`, `---\ntype: "job"\ncron: ${JSON.stringify(cron)}\ncreated_at: "${created}"\nowner_session: "cli:owner"\nruntime: claude\n${extra}---\n\n${body}\n`);
export const state = (d, id, where = "active") => json(d, `.aladuo/var/jobs/${where}/${id}.state.json`);
export const partition = (d, name, front, body = "Say hello.") => put(d, `aladuo/subconscious/${name}/CLAUDE.md`, `---\n${front}\n---\n\n${body}\n`);
export const brief = (e) => `${e.type} source=${e.source?.kind}:${e.source?.name} session=${e.session_key ?? "-"} ${JSON.stringify(e.payload)}`;
