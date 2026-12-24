// Which paragraphs of the docs a new kernel release puts in doubt.
//   refuted  citations that do not hold in the new index
//   hit      per changed or removed function: the paragraphs that cite it, the
//            static or the type it belongs to; per added function: those that cite its
//            type, or a function that now calls it
//   uncited  changed, removed and added functions no paragraph is about
import fs from "node:fs";
import { checkDoc } from "../verify_citations.mjs";
import { paragraphs, shown } from "./docs.mjs";

const NAME = /(?<![\w:/<])(<+&?(?:mut )?(?:kernel|console)::[^`\n]+? as \w+>(?:::\w+)+|(?:kernel|console)(?:::\w+)+)/g;
export function docImpact(files, O, N, { changed, sized, removed, added, moved }) {
  const status = new Map([...sized.map(d => [d.key, "size only"]), ...changed.map(d => [d.key, "changed"]), ...removed.map(k => [k, "removed"]), ...added.map(k => [k, "added"])]);
  const names = new Map(moved.map(([a, b]) => [a, b])), callers = new Map();
  for (const k of added) for (const [c] of N.callers.get(k) ?? []) if (O.F[c]) (callers.get(c) ?? callers.set(c, []).get(c)).push(k);
  const members = (type) => [...status.keys()].filter(k => (status.get(k) === "added" ? N : O).plain(k).startsWith(type + "::"));
  const refuted = [], hit = new Map(), add = (k, p, why) => { const m = hit.get(k) ?? hit.set(k, new Map()).get(k), at = `${p.file}:${p.from}`; if (!m.has(at) || why === "cited") m.set(at, { ...p, why }); };
  for (const f of files) {
    const text = fs.readFileSync(f, "utf8"), ps = paragraphs(text), file = shown(f);
    const before = new Set(checkDoc(text, O).errors.map(e => e.line + e.msg)); // wrong already, not because of the release
    for (const e of checkDoc(text, N).errors) if (!before.has(e.line + e.msg)) refuted.push({ file, ...e });
    for (const p of ps) for (const name of new Set([...p.text.matchAll(NAME)].map(m => m[1]))) {
      const r = O.resolve(name), q = { file, from: p.from, section: p.section, text: p.text };
      if (r.kind === "function") { const k = r.keys[0]; if (status.has(k)) add(k, q, "cited"); for (const c of callers.get(k) ?? []) add(c, q, `called by the cited ${k}`); }
      else if (r.kind === "type") for (const k of members(name)) add(k, q, `member of the cited type ${name}`);
      else if (r.kind === "static" && JSON.stringify(O.S[name]) !== JSON.stringify(N.S[name] ?? null)) { const strs = (db) => db.stringsOf(db.S[name]).map(s => s[0]).sort().join("\0"); if (strs(O) !== strs(N)) { status.set(name, "static changed"); add(name, q, "cited"); } }
    }
  }
  return { refuted, hit, status, names, uncited: [...status.keys()].filter(k => !hit.has(k)) };
}
const cut = (t, n) => { const s = t.replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n) + "…" : s; };
export function renderImpact({ refuted, hit, status, names, uncited }, say) {
  const order = ["removed", "changed", "static changed", "added", "size only"], keys = [...hit.keys()].sort((a, b) => order.indexOf(status.get(a)) - order.indexOf(status.get(b)) || say(b).weight - say(a).weight || (a < b ? -1 : 1));
  const direct = (k) => [...hit.get(k).values()].some(p => p.why === "cited"), out = [];
  const put = (t, l) => { if (l.length) out.push(`\n## ${t} (${l.length})\n\n${l.join("\n")}\n`); };
  put("Docs: citations the new binary refutes", refuted.map(e => `- ${e.file}:${e.line} ${e.msg}`));
  const block = (k) => `### ${k} (${status.get(k)}${names.has(k) ? `, probably now ${names.get(k)}` : ""})\n${say(k).text ? say(k).text + "\n" : ""}${[...hit.get(k).values()].map(p => `- ${p.file}:${p.from}${p.section ? ` [${p.section}]` : ""}${p.why === "cited" ? "" : ` (${p.why})`}: ${cut(p.text, 120)}`).join("\n")}\n`;
  const strong = keys.filter(k => status.get(k) !== "size only");
  put("Docs: paragraphs that cite a changed or removed function", strong.filter(direct).map(block)); put("Docs: paragraphs on a type or caller whose functions changed", strong.filter(k => !direct(k)).map(block));
  put("Docs: paragraphs that cite a function whose size alone changed", keys.filter(k => status.get(k) === "size only").map(k => `- ${k}: ${[...new Set([...hit.get(k).values()].map(p => `${p.file}:${p.from}`))].join(", ")}`));
  put("Changed, removed or added functions with a string that is new or gone, cited nowhere", uncited.filter(k => say(k).news).sort((a, b) => say(b).weight - say(a).weight).map(k => `- ${k} (${status.get(k)}): ${say(k).news}`));
  return out.join("");
}
