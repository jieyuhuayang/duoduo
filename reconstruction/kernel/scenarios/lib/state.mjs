// What a daemon has written so far, and waiting for it to write more. Every
// reader may be called while the daemon runs: a file that is gone again, or
// whose last line is still being written, is not an error.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { sleep } from "./daemon.mjs";
export { sleep };
// wait for something that must come: throws when it does not
export async function until(what, f, ms = 20000) { const v = await waitFor(f, ms); if (!v) throw new Error(`waited ${ms} ms for ${what}`); return v; }
// wait for something that may not come -> its value, or null
export async function waitFor(f, ms = 10000) { const end = Date.now() + ms; for (;;) { const v = await f(); if (v) return v; if (Date.now() > end) return null; await sleep(50); } }

export const readText = (file) => { try { return fs.readFileSync(file, "utf8"); } catch { return null; } };
// the same by a path relative to the scenario's HOME
export const read = (d, p) => readText(path.join(d.home, p));
export const json = (d, p) => { try { return JSON.parse(read(d, p)); } catch { return null; } };
export const exists = (d, p) => fs.existsSync(path.join(d.home, p));
export const list = (d, p) => { try { return fs.readdirSync(path.join(d.home, p)).sort(); } catch { return []; } };
// write a file, optionally with a modification time `ageMs` ago
export const put = (d, p, text, ageMs) => { const f = path.join(d.home, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); if (ageMs !== undefined) { const t = (Date.now() - ageMs) / 1000; fs.utimesSync(f, t, t); } return f; };

// the rows of a JSON-lines file: complete lines that parse
export const rows = (text) => (text ?? "").split("\n").slice(0, -1).flatMap(l => { try { return [JSON.parse(l)]; } catch { return []; } });
// the event log, oldest first
export const events = (d) => list(d, ".aladuo/var/events").filter(f => /^\d{4}-.*\.jsonl$/.test(f)).flatMap(f => rows(read(d, `.aladuo/var/events/${f}`)));
// outbox records, oldest first, of one session or of all
export function outbox(d, session) {
  const out = [], walk = (p) => { let es; try { es = fs.readdirSync(p, { withFileTypes: true }); } catch { return; } for (const e of es) { const q = path.join(p, e.name); if (e.isDirectory()) walk(q); else if (e.name.endsWith(".json")) try { const o = JSON.parse(fs.readFileSync(q, "utf8")); if (!session || o.session_key === session) out.push(o); } catch { /* being written */ } } };
  walk(path.join(d.home, ".aladuo/var/outbox")); const at = (o) => o.created_at ?? o.ts; return out.sort((a, b) => (at(a) < at(b) ? -1 : 1));
}
export const sessionDir = (d, key) => path.join(d.home, ".aladuo/var/sessions", crypto.createHash("sha256").update(key).digest("hex"));
export const sessionState = (d, key) => { try { return JSON.parse(readText(path.join(sessionDir(d, key), "state.json"))); } catch { return null; } };
