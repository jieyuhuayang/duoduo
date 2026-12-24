// The documents that may cite the kernel, and where in them a citation stands.
import fs from "node:fs";
import path from "node:path";
import { HERE } from "./release.mjs";

const ROOT = path.resolve(HERE, "../..");
const walk = (d, deep) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => {
  const p = path.join(d, e.name);
  if (e.isDirectory()) return deep && e.name !== ".build" && e.name !== "node_modules" ? walk(p, deep) : [];
  return e.name.endsWith(".md") ? [p] : [];
});
// docs/*.md, CLAUDE.md, and every .md under reconstruction/ except build output
export const repoDocs = () => [...walk(path.join(ROOT, "docs"), false), path.join(ROOT, "CLAUDE.md"), ...walk(path.join(ROOT, "reconstruction"), true)].sort();
// files as given; a directory stands for the .md files in it
export const expand = (list) => list.flatMap(x => (fs.statSync(x).isDirectory() ? walk(x, false).sort() : [x]));
export const shown = (f) => { const r = path.relative(ROOT, path.resolve(f)); return r.startsWith("..") ? f : r; };

// lines -> paragraphs: { from, to, section, text }; a table row and a list item count as one each, a fence as a whole
export function paragraphs(text) {
  const out = [], lines = text.split("\n"); let section = "", cur = null, fence = false;
  const end = () => { if (cur) out.push(cur); cur = null; };
  lines.forEach((l, i) => {
    const mark = /^\s*(```|~~~)/.test(l);
    if (!fence && /^#{1,6} /.test(l)) { end(); section = l.replace(/^#+ /, ""); out.push({ from: i + 1, to: i + 1, section, text: l }); return; }
    if (!fence && !l.trim()) return end();
    if (!fence && /^\s*(\||[-*] |\d+\. )/.test(l)) end();
    cur ??= { from: i + 1, to: i + 1, section, text: "" }; cur.to = i + 1; cur.text += (cur.text ? "\n" : "") + l;
    if (mark) fence = !fence;
  });
  end(); return out;
}
