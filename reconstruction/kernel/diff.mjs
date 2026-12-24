#!/usr/bin/env node
// What changed between two kernel releases, function by function.
//   node diff.mjs <old> <new> [--out <report.md>] [--json <o.json>] [--docs [<file or dir>...]] [--only <text>]
// <old>, <new>: an index directory (holding kernel_symbols.json) or an install
// that holds the binary (it is indexed on the fly). `maps` stands for the
// committed index. Addresses are ignored. A changed size alone is weak
// evidence: the compiler may inline differently; the report keeps such
// functions apart from those whose strings, callees or numbers changed, and marks
// NEW / GONE the strings that appeared in or left the whole binary.
// --docs puts first what the release means for the docs (lib/docimpact.mjs): citations
// it refutes, and per changed, removed or added function the paragraphs that cite it.
// Without a value: docs/*.md, CLAUDE.md and reconstruction/**/*.md. Put it last.
import fs from "node:fs";
import path from "node:path";
import { MAPS, locate } from "./lib/release.mjs";
import { loadIndex } from "./lib/indexdb.mjs";
import { buildIndex, serialise } from "./index.mjs";
import { expand, repoDocs } from "./lib/docs.mjs";
import { docImpact, renderImpact } from "./lib/docimpact.mjs";

const a = process.argv.slice(2), opt = {}; const pos = [];
for (let i = 0; i < a.length; i++) if (a[i] === "--docs") { opt.docs = []; while (a[i + 1] && !a[i + 1].startsWith("--")) opt.docs.push(a[++i]); } else if (a[i].startsWith("--")) opt[a[i].slice(2)] = a[++i]; else pos.push(a[i]);
if (pos.length !== 2) { console.error("usage: node diff.mjs <old> <new> [--out report.md] [--json o.json] [--only text] [--docs [file or dir...]]"); process.exit(2); }
function open(where) {
  if (where === "maps") return loadIndex();
  const f = path.join(where, "kernel_symbols.json"); if (fs.existsSync(f)) return loadIndex(f);
  const dir = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "kernel-index-")); fs.mkdirSync(path.join(dir, "documents")); process.on("exit", () => fs.rmSync(dir, { recursive: true, force: true }));
  for (const [n, t] of Object.entries(serialise(buildIndex(locate(where, { any: true }))))) fs.writeFileSync(path.join(dir, n), t);
  const db = loadIndex(path.join(dir, "kernel_symbols.json")); for (const k of Object.keys(db.F)) db.stringsOf(db.F[k]); return db;
}
const O = open(pos[0]), N = open(pos[1]), only = opt.only;
const minus = (x = [], y = []) => { const s = new Set(y); return x.filter(v => !s.has(v)); };
const size = (e) => e.at.reduce((s, i) => s + i[1], 0), text = (e) => (e?.strings ?? []).map(s => s[0]);
const keep = (k) => !only || k.includes(only), kO = Object.keys(O.F).filter(keep), kN = Object.keys(N.F).filter(keep);
const added = kN.filter(k => !O.F[k]), removed = kO.filter(k => !N.F[k]), changed = [], sized = [];
for (const k of kO) if (N.F[k]) {
  const x = O.F[k], y = N.F[k], d = { key: k, size: [size(x), size(y)] };
  for (const f of ["calls", "via", "refs", "oneOf", "ext", "nums", "statics"]) { const p = minus(y[f], x[f]), m = minus(x[f], y[f]); if (p.length || m.length) d[f] = { "+": p, "-": m }; }
  const p = minus(text(y), text(x)), m = minus(text(x), text(y)); if (p.length || m.length) d.strings = { "+": p, "-": m };
  if (Object.keys(d).length > 2) changed.push(d); else if (d.size[0] !== d.size[1]) sized.push(d);
}
// a removed and an added function holding the same distinctive strings: probably moved or renamed
const moved = [], taken = new Set();
for (const r of removed) { const s = text(O.F[r]).filter(t => t.length >= 6); if (!s.length) continue; let best = null; for (const n of added) { if (taken.has(n)) continue; const t = new Set(text(N.F[n])), h = s.filter(q => t.has(q)).length, score = h / Math.max(s.length, [...t].filter(q => q.length >= 6).length); if (score >= 0.6 && (!best || score > best[1])) best = [n, score]; } if (best) { taken.add(best[0]); moved.push([r, best[0], +best[1].toFixed(2)]); } }
const docs = []; const dO = O.ix.documents, dN = N.ix.documents;
for (const k of new Set([...Object.keys(dO), ...Object.keys(dN)])) if (dO[k]?.sha256 !== dN[k]?.sha256) docs.push(`${k}: ${!dO[k] ? "added" : !dN[k] ? "removed" : `${dO[k].chars} -> ${dN[k].chars} characters`}`);
const all = (db) => new Set([...Object.values(db.F), ...Object.values(db.S)].flatMap(text)), sO = all(O), sN = all(N);
const strNew = [...sN].filter(s => !sO.has(s)), strGone = [...sO].filter(s => !sN.has(s)), fNew = minus(Object.keys(N.ix.files), Object.keys(O.ix.files)), fGone = minus(Object.keys(O.ix.files), Object.keys(N.ix.files));
const q = (s) => { const j = JSON.stringify(s); return j.length > 140 ? j.slice(0, 140) + "…" : j; };
const isNew = new Set([...strNew, ...strGone]); // a string that only moved between functions is usually inlining
const weight = (d) => (d.strings ? [...d.strings["+"], ...d.strings["-"]].reduce((n, t) => n + (isNew.has(t) ? 20 : 1), 0) : 0) + (d.nums ? 3 : 0) + (d.calls ? d.calls["+"].length + d.calls["-"].length : 0);
changed.sort((x, y) => weight(y) - weight(x) || (x.key < y.key ? -1 : 1)); sized.sort((x, y) => Math.abs(y.size[1] - y.size[0]) - Math.abs(x.size[1] - x.size[0]) || (x.key < y.key ? -1 : 1));
const h = (db) => `${db.ix.header.package}@${db.ix.header.version}`, sec = (t, l) => (l.length ? `\n## ${t} (${l.length})\n\n${l.join("\n")}\n` : "");
let md = `# ${h(O)} -> ${h(N)}\n\n${added.length} functions added, ${removed.length} removed (${moved.length} of them probably moved or renamed), ${changed.length} with changed strings, callees or numbers, ${sized.length} with a changed size only.\n`;
// one function in a few lines: what a reader of a paragraph about it has to compare
const byKey = new Map(changed.map(d => [d.key, d])), some = (l, n) => l.slice(0, n).join("; ") + (l.length > n ? `; and ${l.length - n} more` : "");
const say = (k) => { const d = byKey.get(k), own = d ?? (N.F[k] ? { strings: { "+": text(N.F[k]), "-": [] } } : O.F[k] ? { strings: { "+": [], "-": text(O.F[k]) } } : {}), news = ["+", "-"].flatMap(s => (own.strings?.[s] ?? []).filter(t => isNew.has(t)).map(t => (s === "+" ? "NEW " : "GONE ") + q(t)));
  const rest = d ? ["strings", "nums", "calls", "ext"].filter(f => d[f]).map(f => `${f} +${d[f]["+"].length} -${d[f]["-"].length}`).join(", ") : ""; return { weight: d ? weight(d) : news.length * 20, news: some(news, 4), text: [some(news, 6), rest].filter(Boolean).map(l => "    " + l).join("\n") }; };
const impact = opt.docs ? docImpact(opt.docs.length ? expand(opt.docs) : repoDocs(), O, N, { changed, sized, removed, added, moved }) : null;
if (impact) md += renderImpact(impact, say) || "\nNo citation in the docs is touched.\n";
md += sec("Constant documents", docs.map(x => "- " + x)) + sec("Source files added", fNew.map(x => "- " + x)) + sec("Source files no longer named", fGone.map(x => "- " + x));
md += sec("Probably moved or renamed", moved.map(([x, y, s]) => `- ${x} -> ${y} (shared strings ${s})`)) + sec("Added", minus(added, moved.map(m => m[1])).map(k => `- ${k} (${size(N.F[k])} bytes)`)) + sec("Removed", minus(removed, moved.map(m => m[0])).map(k => `- ${k} (${size(O.F[k])} bytes)`));
md += sec("Changed", changed.map(d => `### ${d.key} (${d.size[0]} -> ${d.size[1]} bytes)\n` + ["strings", "nums", "calls", "via", "refs", "oneOf", "ext", "statics"].filter(f => d[f]).flatMap(f => ["+", "-"].flatMap(s => d[f][s].map(v => `${s} ${f === "strings" ? (isNew.has(v) ? (s === "+" ? "NEW " : "GONE ") : "") + q(v) : `${f} ${v}`}`))).map(l => "    " + l).join("\n") + "\n"));
md += sec("Changed size only", sized.map(d => `- ${d.key} (${d.size[0]} -> ${d.size[1]})`)) + sec("Strings new in the binary", strNew.map(s => "- " + q(s))) + sec("Strings gone", strGone.map(s => "- " + q(s)));
if (opt.json) fs.writeFileSync(opt.json, JSON.stringify({ old: h(O), new: h(N), added, removed, moved, changed, sized, documents: docs, stringsAdded: strNew, stringsRemoved: strGone, ...(impact ? { docs: { refuted: impact.refuted, cited: Object.fromEntries([...impact.hit].map(([k, m]) => [k, { status: impact.status.get(k), at: [...m.values()].map(({ file, from, section, why }) => ({ file, line: from, section, why })) }])), uncited: impact.uncited } } : {}) }, null, 1));
if (opt.out) { fs.writeFileSync(opt.out, md); console.log(md.split("\n")[2] + (impact ? `\ndocs: ${impact.refuted.length} citations refuted, ${impact.hit.size} changed functions cited or adjacent to a citation` : "") + `\nreport: ${opt.out}`); } else process.stdout.write(md);
