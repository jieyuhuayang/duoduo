#!/usr/bin/env node
// Check what the docs say about the Rust kernel against the committed index.
//
//   node verify_citations.mjs [--index <kernel_symbols.json>] [--list] [doc.md...]
//   without a doc: docs/*.md, CLAUDE.md and every .md under reconstruction/ except .build
//
// Forms (each inside one code span):
//   K  `kernel::daemon::cadence_selection::Sweep::next`
//        a function, type, static or module of crate duoduo_kernel (`kernel`) or
//        duoduo_console (`console`), written in full from the crate. A trait
//        method can be written T::method when only one trait of T has it, else
//        `<kernel::T as Trait>::method`.
//   F  `kernel:src/daemon/shares.rs`        a source file a panic location names.
//        No line number: lines belong to one build.
//   S  `"text"`（`kernel::path`）            string literals the function (closures
//        and inlined instances included), static, or any function of the type
//        holds; a module is refused, it would accept a string of any function in it. Several: `"a", "b"`. A text of 8 characters or more may be
//        part of a longer string. `"text…"` says "starts with", and is the only
//        form accepted for a string whose end was not established (`inline?`). A
//        fragment (`part?`) cannot be cited.
//        {} is a formatting argument, {{ a literal brace, as the card prints it.
//   D  `"fallback": 2220000`（`kernel::daemon::DISPLAY`）   any other text: it
//        must occur in a document (constant text of 1000+ characters) the
//        function or static holds, whitespace aside.
//   N  `const 60000`（`kernel::path`）      a number the function uses (indexed:
//        multiples of 1000 or 1024 from 1000 up).
// K names are checked wherever they stand: prose, tables, fences. A code span
// that is only the tail of an indexed path (`Sweep::next`) is refused: it names
// no single thing for certain and nothing would check it.
// Exit 1 on any unknown, ambiguous or refuted citation.
import fs from "node:fs";
import path from "node:path";
import { loadIndex } from "./lib/indexdb.mjs";
import { repoDocs } from "./lib/docs.mjs";

const SEG = "[A-Za-z_][A-Za-z0-9_]*";
const PATH = `(?:kernel|console)(?:::${SEG})+`;
const NAME = `<[^\`\\n]+ as ${SEG}>::${SEG}(?:::${SEG})*|${PATH}`;
const MIN_PART = 8;

export function checkDoc(text, db) {
  const out = [], ok = { name: 0, file: 0, string: 0, document: 0, number: 0 };
  const lineAt = (i) => text.slice(0, i).split("\n").length;
  const bad = (i, msg) => out.push({ line: lineAt(i), msg });
  // K: every full path
  const seen = new Set();
  for (const m of text.matchAll(new RegExp(`(?<![\\w:/<])(${NAME})`, "g"))) {
    if (m[1].startsWith("<") && !/^<+&?(kernel|console)::/.test(m[1])) continue;
    seen.add(m.index); const r = db.resolve(m[1]);
    if (r.error) bad(m.index, `${m[1]} ${r.error}`); else ok.name++;
  }
  // the same path written inside <...> of prose
  for (const m of text.matchAll(new RegExp(`(?<=[/<])(${PATH})`, "g"))) { if ([...seen].some(i => i < m.index && text.slice(i, m.index).length < 200 && !text.slice(i, m.index).includes("`") && !text.slice(i, m.index).includes("\n") && text[i] === "<")) continue; const r = db.resolve(m[1]); if (r.error && r.kind !== "ambiguous") bad(m.index, `${m[1]} ${r.error}`); else ok.name++; }
  // a crate path cut off or wrapped so that the pattern above cannot see all of it
  for (const m of text.matchAll(/`((?:duoduo_kernel|duoduo_console)::[^`\n]*)`/g)) bad(m.index, `${m[1]}: write the crate as kernel:: or console::`);
  for (const m of text.matchAll(/`((?:kernel|console)::[^`\n]*)`/g)) if (!new RegExp(`^(?:${PATH})(?:\\(\\))?$`).test(m[1])) bad(m.index, `${m[1]} is not a plain path (no generics, closures or arguments; a trait method is <T as Trait>::method)`);
  for (const m of text.matchAll(new RegExp(`\`(${SEG}(?:::${SEG})+)(?:\\(\\))?\``, "g"))) { if (/^(kernel|console|duoduo_kernel|duoduo_console)::/.test(m[1])) continue; const l = db.byTail(m[1]); if (l.length) bad(m.index, `${m[1]} is only the end of a path (${l.length === 1 ? l[0] : `${l.length} names, for example ${l[0]}`}); write the whole path`); }
  // F
  for (const m of text.matchAll(/`kernel:(?!:)([^`\n]*)`/g)) { const f = m[1]; if (/:\d+(-\d+)?$/.test(f)) bad(m.index, `kernel:${f}: line numbers belong to one build; cite the file or the function`); else if (!db.ix.files[f]) bad(m.index, `kernel:${f} is not a source file the binary names`); else ok.file++; }
  // S, D, N
  for (const m of text.matchAll(/`[（(]\s*`(kernel|console)`\s*[)）]/g)) bad(m.index, `text bound to the whole crate ${m[1]}; bind it to the function, type or static that holds it`);
  const cache = new Map();
  const held = (r) => { const k = r.keys.join("\n"); if (!cache.has(k)) cache.set(k, r.keys.flatMap(x => db.stringsOf(db.entry(x)))); return cache.get(k); };
  const span = "(?:``((?:[^`\\n]|`(?!`))+)``|`([^`\\n]+)`)";
  for (const m of text.matchAll(new RegExp(`${span}\\s*[（(]\\s*\`(${NAME})(?:\\(\\))?\`\\s*[)）]`, "g"))) {
    const code = (m[1] ?? m[2]).replace(/\\\|/g, "|").trim(), r = db.resolve(m[3]); if (r.error) continue; // reported as K
    if (new RegExp(`^(?:${NAME})$`).test(code)) continue; // two names side by side
    if (r.kind === "module") { bad(m.index, `${m[3]} is a module; bind the text to the function, type or static that holds it`); continue; }
    const strs = held(r), num = /^const (-?\d+(?:\.\d+)?)$/.exec(code);
    if (num) { const has = r.keys.some(k => db.F[k]?.nums?.includes(+num[1])); if (has) ok.number++; else bad(m.index, `${m[3]} does not use ${num[1]} (indexed: multiples of 1000 or 1024 from 1000 up)`); continue; }
    const lits = literals(code);
    if (!lits) {
      const want = squash(code), docs = strs.filter(s => s[2]);
      if (want.length >= 6 && docs.some(([t]) => squash(t).includes(want))) ok.document++;
      else bad(m.index, `\`${code}\`: neither string literals nor text of a document that ${m[3]} holds`);
      continue;
    }
    for (const lit of lits) {
      const open = lit.endsWith("…"), t = open ? lit.slice(0, -1) : lit;
      if (!t.length) { bad(m.index, `empty string bound to ${m[3]}`); continue; }
      let why = null, good = false;
      for (const [s, how] of strs) {
        if (how === "part?") { if (s.includes(t) || t.includes(s)) why ??= `is in ${m[3]} only as a fragment whose start and end were not established; it cannot be cited`; continue; }
        const exact = db.EXACT.has(how);
        if (open ? s.startsWith(t) : s === t || t.length >= MIN_PART && s.includes(t)) { if (exact || open) { good = true; break; } why = `is in ${m[3]} only as a string whose end was not established; write "${t}…"`; }
      }
      if (good) ok.string++; else bad(m.index, `"${lit}" ${why ?? `is not a string of ${m[3]}${t.length < MIN_PART ? " (texts under 8 characters must be the whole string)" : ""}`}`);
    }
  }
  return { errors: out.sort((a, b) => a.line - b.line), ok };
}
const squash = (s) => s.replace(/\s+/g, "");
// `"a"`, `"a", "b"` -> the literal values; null when it is anything else
function literals(code) {
  const out = []; let rest = code;
  for (;;) { const m = /^"((?:[^"\\]|\\.)*)"\s*(?:[,;、/|]\s*)?/.exec(rest); if (!m) return null; try { out.push(JSON.parse(`"${m[1]}"`)); } catch { return null; } rest = rest.slice(m[0].length); if (!rest) return out; }
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const a = process.argv.slice(2); let index; const i = a.indexOf("--index"); if (i >= 0) [, index] = a.splice(i, 2);
  const listing = a.includes("--list"), given = a.filter(x => x !== "--list"), docs = given.length ? given : repoDocs();
  const db = loadIndex(index); let bad = 0; const sum = {};
  for (const f of docs) {
    const r = checkDoc(fs.readFileSync(f, "utf8"), db); bad += r.errors.length;
    for (const [k, v] of Object.entries(r.ok)) sum[k] = (sum[k] ?? 0) + v;
    for (const e of r.errors) console.log(`FAIL ${path.relative(process.cwd(), f)}:${e.line}  ${e.msg}`);
    if (listing) console.log(`${path.basename(f)}: ${JSON.stringify(r.ok)}`);
  }
  console.log(`kernel citations (${db.ix.header.package}@${db.ix.header.version}): ${bad} bad; checked ${Object.entries(sum).map(([k, v]) => `${v} ${k}`).join(", ")} in ${docs.length} file(s)`);
  process.exit(bad ? 1 : 0);
}
