// Shared by scenarios 40-49: files, the event log, the stub engine's log, waiting.
import fs from "node:fs";
import path from "node:path";
import { sleep } from "../lib.mjs";
export const STUB = path.join(path.dirname(new URL(import.meta.url).pathname), "claude-stub.mjs");
export const stubEnv = { CLAUDE_CODE_EXECUTABLE: STUB };
export const read = (d, p) => { try { return fs.readFileSync(path.join(d.home, p), "utf8"); } catch { return null; } };
export const json = (d, p) => { try { return JSON.parse(read(d, p)); } catch { return null; } };
export const exists = (d, p) => fs.existsSync(path.join(d.home, p));
export const put = (d, p, text, ageMs) => { const f = path.join(d.home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); if (ageMs !== undefined) { const t = (Date.now() - ageMs) / 1000; fs.utimesSync(f, t, t); } return f; };
export const list = (d, p) => { try { return fs.readdirSync(path.join(d.home, p)).sort(); } catch { return []; } };
export function events(d) { const dir = path.join(d.home, ".aladuo/var/events"), out = []; for (const f of list(d, ".aladuo/var/events").filter(x => /^\d{4}-.*\.jsonl$/.test(x))) for (const l of fs.readFileSync(path.join(dir, f), "utf8").split("\n")) if (l) try { out.push(JSON.parse(l)); } catch { /* half a line */ } return out; }
export const stub = (d) => (read(d, "stub.jsonl") ?? "").split("\n").filter(Boolean).map(l => JSON.parse(l));
export async function until(what, f, ms = 20000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) throw new Error(`waited ${ms} ms for ${what}`); await sleep(50); } }
export const job = (d, id, cron, body, extra = "", created = new Date().toISOString()) => put(d, `.aladuo/var/jobs/active/${id}.md`, `---\ntype: "job"\ncron: ${JSON.stringify(cron)}\ncreated_at: "${created}"\nowner_session: "cli:owner"\nruntime: claude\n${extra}---\n\n${body}\n`);
export const state = (d, id, where = "active") => json(d, `.aladuo/var/jobs/${where}/${id}.state.json`);
export const partition = (d, name, front, body = "Say hello.") => put(d, `aladuo/subconscious/${name}/CLAUDE.md`, `---\n${front}\n---\n\n${body}\n`);
export const brief = (e) => `${e.type} source=${e.source?.kind}:${e.source?.name} session=${e.session_key ?? "-"} ${JSON.stringify(e.payload)}`;
