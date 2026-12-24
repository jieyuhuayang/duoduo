#!/usr/bin/env node
// Index of the first-party code of the Rust kernel, extracted from the binary.
//
//   node index.mjs [--from <install dir | binary>] --out <dir>     write the index to <dir>
//   node index.mjs [--from <...>] --check                          regenerate and compare with maps/
//   node index.mjs --from <...> --promote                          write maps/ (a new release: also --release)
//   node index.mjs --from <...> --promote --release                record this binary as the release, then index it
//
// Output: kernel_symbols.json (one function per line), documents/ (constant
// texts of 1000 characters or more that the code refers to), and, with
// --release, kernel_release.json. Same binary in, same bytes out.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { locate, defaultWhere, MAPS, PLATFORM } from "./lib/release.mjs";
import { buildModel, isNoise } from "./lib/model.mjs";
import { EXACT, HOW } from "./lib/analyse.mjs";

export const FORMAT = 2; // raise when the meaning of a field changes
const DOC_MIN = 1000;
const uniq = (a) => [...new Set(a)];
const sortObj = (o) => Object.fromEntries(Object.entries(o).sort((a, b) => (a[0] < b[0] ? -1 : 1)));

export function buildIndex(elf) {
  const m = buildModel(elf), { an } = m;
  // every source file named by a panic location anywhere in the binary
  const files = new Map();
  const RR = an.sections.RR;
  for (let p = RR.addr; p + 24 <= RR.addr + RR.size; p += 8) { const l = an.location(p); if (l && /^(src|console\/src)\//.test(l.file)) (files.get(l.file) ?? files.set(l.file, new Set()).get(l.file)).add(l.line); }
  // the module of a name, as a source file, when a panic location proves the file exists
  const fileOf = (key) => {
    const p = key.replace(/^<+&?(mut )?/, "").replace(/ as .*$/, "").split("::"), root = p.shift() === "console" ? "console/src" : "src";
    const mods = []; for (const s of p) { if (!/^[a-z_][a-z0-9_]*$/.test(s)) break; mods.push(s); }
    for (let n = mods.length; n > 0; n--) for (const f of [`${root}/${mods.slice(0, n).join("/")}.rs`, `${root}/${mods.slice(0, n).join("/")}/mod.rs`]) if (files.has(f)) return n >= mods.length - 1 ? f : null;
    return null;
  };
  const docs = new Map(); // text -> {id, by:Set}
  const docId = (text, by) => { let d = docs.get(text); if (!d) docs.set(text, d = { by: new Set() }); d.by.add(by); return d; };
  const strOut = (s, how, by) => { if (s.length < DOC_MIN) return [s, how]; const d = docId(s, by); return [d, how]; };

  const count = { functions: 0, instances: 0, bytes: 0, instructions: 0, unresolvedJumps: 0, unreachedBlocks: 0, callsDirect: 0, callsIndirect: 0, strings: Object.fromEntries(Object.keys(HOW).map(h => [h, 0])), unresolvedPointers: 0 };
  const instSeen = new Set(), out = {}, types = {};
  for (const key of [...m.groups.keys()].sort()) {
    const g = m.groups.get(key), typeOnly = g.every(i => i.cls === "type");
    const e = { file: fileOf(key), at: [], lines: {}, calls: [], via: [], refs: [], oneOf: [], ext: [], strings: [], nums: [], statics: [], indirect: 0, unresolved: [] };
    const strs = new Map();
    for (const inst of g) {
      const r = m.analysed(inst.va), first = !instSeen.has(inst.va); instSeen.add(inst.va);
      e.at.push(["0x" + inst.va.toString(16), inst.size, ...(inst.label || inst.folded ? [inst.label + (inst.folded ? " =" : "")] : [])]);
      if (first) { count.instances++; count.bytes += inst.size; count.instructions += r.stats.insns; count.unresolvedJumps += r.stats.badJumps; count.unreachedBlocks += r.stats.stray; count.unresolvedPointers += r.guesses.length; }
      for (const q of r.guesses) e.unresolved.push(q.s.slice(0, 40));
      for (const v of r.ev) {
        if (v.t === "str") {
          if (first) count.strings[v.how]++;
          const old = strs.get(v.s); if (!old || !EXACT.has(old) && (EXACT.has(v.how) || old === "part?")) strs.set(v.s, v.how);
        } else if (v.t === "loc") { if (files.has(v.file)) (e.lines[v.file] ??= []).push(v.line); }
        else if (v.t === "static") { const n = m.objName(v.name); if (/^(kernel|console)::/.test(n)) e.statics.push(n); }
        else if (v.t === "num") { const a = Math.abs(v.v); if (a >= 1000 && a <= 1e13 && Number.isInteger(a) && (a % 1000 === 0 || a % 1024 === 0 && a <= 2 ** 40) && !ascii(a)) e.nums.push(v.v); }
        else if (v.t === "call" || v.t === "ref") {
          if (v.cold) continue; // cleanup code run while unwinding
          if (v.t === "call" && first) v.to ? count.callsDirect++ : count.callsIndirect++;
          if (v.t === "call" && !v.to) { e.indirect++; continue; }
          const va = v.t === "ref" ? v.va : v.to.va, w = va !== undefined ? m.who(va) : null, name = v.to?.ext ?? w?.path ?? null;
          if (!w) { if (name && !isNoise(name)) e.ext.push(name); continue; }
          if (w.cls === "drop") continue;
          if (w.cls !== "ext" && w.keys.length > 1) { if (!w.keys.includes(key) && !(w.cls === "type" && isNoise(w.via))) e.oneOf.push(w.keys.join(" | ")); continue; } // identical code behind one address: which name was meant is not known
          if (w.cls === "own") { if (w.key !== key) (v.t === "ref" ? e.refs : e.calls).push(v.t === "ref" ? `${v.how} ${w.key}` : w.key); }
          else if (w.cls === "ext") { if (!isNoise(w.path) && v.t === "call") e.ext.push(w.path); }
          else { const ex = w.via; if (w.key !== key && !(isNoise(ex) && w.cls === "type")) e.via.push(`${ex} -> ${w.key}`); else if (!isNoise(ex) && v.t === "call") e.ext.push(ex); }
        }
      }
    }
    e.strings = [...strs].map(([s, h]) => strOut(s, h, key));
    for (const f of Object.keys(e.lines)) e.lines[f] = uniq(e.lines[f]).sort((a, b) => a - b);
    for (const k of ["calls", "via", "refs", "oneOf", "ext", "nums", "statics", "unresolved"]) e[k] = uniq(e[k]);
    e.lines = sortObj(e.lines);
    if (typeOnly && !e.strings.length && !e.calls.length && !e.via.length && !e.refs.length && !e.oneOf.length) { types[key] = 1; continue; }
    for (const k of Object.keys(e)) if (e[k] === null || e[k] === 0 || typeof e[k] === "object" && !Object.keys(e[k]).length) delete e[k];
    if (typeOnly) e.type = true; else count.functions++;
    out[key] = e;
  }
  // first-party statics: what their initial value refers to
  const statics = {};
  for (const o of an.objects) {
    const n = m.objName(o.name); if (!/^(kernel|console)::/.test(n)) continue;
    const w = an.inS(an.sections.BS, o.addr) ? { strs: [], fns: [] } : an.walk(o.addr, o.addr + o.size, { strs: [], fns: [] });
    const s = { at: ["0x" + o.addr.toString(16), o.size] };
    if (w.strs.length) s.strings = w.strs.map(x => strOut(x.s, "table", n));
    const f = uniq(w.fns.map(v => m.who(v)).filter(Boolean).map(x => x.cls !== "ext" && x.keys.length > 1 ? "" : x.cls === "own" ? x.key : x.cls === "ext" ? x.path : `${x.via} -> ${x.key}`)).filter(x => x && !isNoise(x)); if (f.length) s.fns = f;
    statics[n] = s;
  }
  // documents: named after the first static or function (alphabetically) that holds them
  const documents = {}, used = new Set();
  for (const [text, d] of [...docs].sort((a, b) => (([...a[1].by].sort()[0] + a[0]) < ([...b[1].by].sort()[0] + b[0]) ? -1 : 1))) {
    const by = [...d.by].sort(); const owner = by.find(b => statics[b]) ?? by[0];
    const base = owner.replace(/[<>&]/g, "").replace(/ as /g, ".").replace(/::/g, "."), ext = /^\s*[{[]/.test(text) ? "json" : /^<!DOCTYPE/i.test(text) ? "html" : "txt";
    let id = `${base}.${ext}`; for (let i = 2; used.has(id); i++) id = `${base}.${i}.${ext}`; used.add(id);
    d.id = id; documents[id] = { chars: text.length, sha256: crypto.createHash("sha256").update(text).digest("hex"), by, text };
  }
  const link = (l) => l.map(([s, h]) => (typeof s === "string" ? [s, h] : ["@document " + s.id, h]));
  for (const e of [...Object.values(out), ...Object.values(statics)]) if (e.strings) e.strings = link(e.strings);
  const types2 = m.types.filter(t => !out[t]);
  const total = Object.values(count.strings).reduce((a, b) => a + b, 0), inexact = count.strings["inline?"] + count.strings["part?"];
  const pct = (a, b) => (b ? +(100 * a / b).toFixed(2) : 0);
  // the decoders know this toolchain's layouts (format templates, panic
  // locations, v0 names); a release built with another one must not pass quietly
  const need = { arg: 1000, fmt: 300, inline: 500, table: 100 };
  const odd = Object.entries(need).filter(([k, n]) => count.strings[k] < n).map(([k, n]) => `${count.strings[k]} ${k} strings (expected at least ${n})`);
  if (count.functions < 1000) odd.push(`${count.functions} functions`); if (!files.size) odd.push("no panic locations");
  if ((count.unresolvedJumps + count.unreachedBlocks) > count.instances * 0.02) odd.push(`${count.unresolvedJumps} unresolved jumps, ${count.unreachedBlocks} unreached blocks`);
  if (odd.length) throw new Error(`this binary does not look like the ones the extractor was written for: ${odd.join("; ")}. Read lib/analyse.mjs (template, location) against the new toolchain first.`);
  const comment = elf.comment.find(c => /^rustc/.test(c)) ?? null;
  const header = {
    format: FORMAT, package: elf.pkgName, version: elf.version, platform: PLATFORM, sha256: elf.sha256, buildId: elf.buildId,
    toolchain: { rustc: comment, linker: (elf.comment.find(c => /^Linker/.test(c)) ?? "").replace(/^Linker: /, "").replace(/ \(.*/, "") },
    counts: { ...count, statics: Object.keys(statics).length, types: m.types.length, documents: Object.keys(documents).length, dropGlueLeftOut: m.drops, sourceFiles: files.size },
    share: {
      functionsWithSourceFile: pct(Object.values(out).filter(e => !e.type && (e.file || e.lines)).length, count.functions),
      stringsWithProvenLength: pct(total - inexact, total),
      stringPointersWithoutLength: pct(count.unresolvedPointers, count.unresolvedPointers + total),
      indirectCalls: pct(count.callsIndirect, count.callsIndirect + count.callsDirect),
    },
    how: HOW,
  };
  return { header, files: Object.fromEntries([...files].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([f, l]) => [f, [Math.min(...l), Math.max(...l)]])), functions: out, statics: sortObj(statics), types: types2, documents };
}
const ascii = (v) => { let n = 0; for (; v >= 1; v = Math.floor(v / 256), n++) { const c = v % 256; if (c < 32 || c > 126) return false; } return n >= 2; };

// the dashboard page is also shipped as a plain file (bootstrap/dashboard.html;
// check.sh compares the hashes), so its text is not kept a second time
const kept = (id) => !id.endsWith(".html");

// the files an index consists of: name -> text
export function serialise(ix) {
  const line = (o) => Object.entries(o).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`).join(",\n");
  const docs = Object.fromEntries(Object.entries(ix.documents).map(([id, d]) => [id, { chars: d.chars, sha256: d.sha256, by: d.by, ...(kept(id) ? {} : { textOmitted: true }) }]));
  const main = `{"header":${JSON.stringify(ix.header, null, 1)},\n"files":{\n${line(ix.files)}\n},\n"documents":{\n${line(docs)}\n},\n"statics":{\n${line(ix.statics)}\n},\n"types":${JSON.stringify(ix.types).replace(/","/g, '",\n"')},\n"functions":{\n${line(ix.functions)}\n}}\n`;
  const r = { "kernel_symbols.json": main };
  for (const [id, d] of Object.entries(ix.documents)) if (kept(id)) r["documents/" + id] = d.text.endsWith("\n") ? d.text : d.text + "\n";
  return r;
}

if (import.meta.url === new URL(process.argv[1], "file:").href) {
  const arg = (n) => { const i = process.argv.indexOf(n); return i < 0 ? null : process.argv[i + 1]; }, has = (n) => process.argv.includes(n);
  const promote = has("--promote"), check = has("--check"), dir = arg("--out");
  if (!promote && !check && !dir) { console.error("usage: node index.mjs [--from <install>] --out <dir> | --check | --promote [--release]"); process.exit(2); }
  try {
    const elf = locate(arg("--from") ?? defaultWhere(), { any: has("--release") || !!dir && has("--any") });
    const files = serialise(buildIndex(elf));
    if (has("--release")) files["kernel_release.json"] = JSON.stringify({ package: elf.pkgName, version: elf.version, platform: PLATFORM, sha256: elf.sha256, buildId: elf.buildId, size: elf.buf.length }, null, 2) + "\n";
    if (check) {
      const bad = [];
      for (const [f, t] of Object.entries(files)) { const p = path.join(MAPS, f), have = fs.existsSync(p) ? fs.readFileSync(p, "utf8") : null; if (have !== t) { let why = "missing"; if (have !== null) { const a = have.split("\n"), b = t.split("\n"); const i = a.findIndex((l, k) => l !== b[k]); why = `differs from line ${i + 1}: committed ${JSON.stringify((a[i] ?? "").slice(0, 100))}, generated ${JSON.stringify((b[i] ?? "").slice(0, 100))}`; } bad.push(`${f}: ${why}`); } }
      const dd = path.join(MAPS, "documents"); if (fs.existsSync(dd)) for (const f of fs.readdirSync(dd)) if (!files["documents/" + f]) bad.push(`documents/${f}: not generated from this binary`);
      if (bad.length) { console.error(bad.slice(0, 20).join("\n")); console.error(`index: ${bad.length} file(s) differ`); process.exit(1); }
      console.log(`index: committed maps equal what ${elf.pkgName}@${elf.version} generates (${Object.keys(files).length} files)`);
    } else {
      const to = promote ? MAPS : path.resolve(dir);
      fs.rmSync(path.join(to, "documents"), { recursive: true, force: true }); fs.mkdirSync(path.join(to, "documents"), { recursive: true });
      for (const [f, t] of Object.entries(files)) fs.writeFileSync(path.join(to, f), t);
      const h = JSON.parse(files["kernel_symbols.json"]).header; console.log(JSON.stringify({ to, bytes: files["kernel_symbols.json"].length, counts: h.counts, share: h.share }, null, 1));
    }
  } catch (e) { console.error("index: " + (e.stack && !/not the binary|no duoduo-kernel|only x86/.test(e.message) ? e.stack : e.message)); process.exit(1); }
}
