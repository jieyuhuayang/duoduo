#!/usr/bin/env node
// Query the kernel index; with --body or --outline, read the code itself.
//
//   node card.mjs [options] <query>...
// queries
//   Sweep::next                       part of a function, type, static or module path (an exact or
//                                     suffix match wins over a substring match)
//   file:src/daemon/shares.rs         functions of, or referring to a line of, a source file
//   string:text                       functions and documents holding a string that contains the text
//   env:ALADUO_PORT                   the same, whole-name match
//   rpc:session.notify                functions holding the method name, and its access class
//   ext:rename                        functions that call an external (std, tokio, ...) whose path contains it
//   num:180000                        functions that use a number (indexed: multiples of 1000 or 1024)
// options
//   --outline     ordered calls, strings, numbers and branches of the code (needs the binary)
//   --body        annotated disassembly (needs the binary and objdump)
//   --inst <n>    which instance to print, as numbered on the card (default 0; `all`)
//   --all         do not leave out plumbing calls (allocation, drops, formatting)
//   --unwind      also show code that runs only while unwinding
//   --full        do not shorten strings        --docs <dir>  where to look for citations
//   --from <install>, --index <file>            other binary or index than the recorded ones
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { loadIndex } from "./lib/indexdb.mjs";
import { locate, defaultWhere, HERE } from "./lib/release.mjs";
import { buildModel, isNoise } from "./lib/model.mjs";
import { EXACT } from "./lib/analyse.mjs";

const VAL = new Set(["--from", "--inst", "--docs", "--index"]), opt = {}, queries = [];
for (let i = 2, a = process.argv; i < a.length; i++) { if (VAL.has(a[i])) opt[a[i].slice(2)] = a[++i]; else if (a[i].startsWith("--")) opt[a[i].slice(2)] = true; else queries.push(a[i]); }
if (!queries.length) { console.log(fs.readFileSync(new URL(import.meta.url), "utf8").split("\n").slice(1, 27).map(l => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(2); }
const db = loadIndex(opt.index), { F, S } = db;
const width = opt.full ? Infinity : 160;
const q = (s) => { const j = JSON.stringify(s); return j.length > width ? j.slice(0, width) + `… (${s.length} chars)` : j; };
const list = (title, l, max = opt.full || opt.all ? Infinity : 40) => { if (!l.length) return; console.log(`  ${title} (${l.length})`); for (const x of l.slice(0, max)) console.log("    " + x); if (l.length > max) console.log(`    … ${l.length - max} more (--full)`); };

// --- numbers ----------------------------------------------------------------
export function readable(v) {
  const a = Math.abs(v), out = [];
  const n = []; for (let x = a; Number.isInteger(x) && x >= 1; x = Math.floor(x / 256)) n.push(x % 256);
  if (n.length >= 2 && n.every(c => c >= 32 && c < 127)) return `'${String.fromCharCode(...n)}'`;
  if (Number.isInteger(a) && a >= 1000) {
    if (a % 1000 === 0) { const s = a / 1000; if (a <= 1e10) out.push(s % 86400 === 0 ? `${s / 86400} d if ms` : s % 3600 === 0 ? `${s / 3600} h if ms` : s % 60 === 0 ? `${s / 60} min if ms` : `${s} s if ms`); if (a % 1e6 === 0) out.push(`${a / 1e6} ms if ns`); }
    if (a % 1024 === 0 && a <= 2 ** 40) out.push(a % 1048576 === 0 ? `${a / 1048576} MiB` : `${a / 1024} KiB`);
  } else if (a >= 60 && a % 60 === 0) out.push(a % 86400 === 0 ? `${a / 86400} d if s` : a % 3600 === 0 ? `${a / 3600} h if s` : `${a / 60} min if s`);
  return out.join(", ");
}
const num = (v) => { const r = readable(v); return `${Number.isInteger(v) && Math.abs(v) > 2 ** 40 ? "0x" + BigInt.asUintN(64, BigInt(v)).toString(16) : v}${r ? ` (${r})` : ""}`; };

// --- the binary -------------------------------------------------------------
let model = null;
const M = () => (model ??= buildModel(locate(opt.from ?? defaultWhere(), { any: !!opt.index })));
function calleeText(v) {
  if (!v.to) return "<indirect: target not resolved>";
  if (v.to.ext) return v.to.ext;
  const w = M().who(v.to.va); if (!w) return "0x" + v.to.va.toString(16);
  if (w.cls === "drop") return `drop ${w.of ?? ""}`.trim();
  if (w.cls === "own") return w.path + (w.keys.length > 1 ? `   [identical code, or: ${w.keys.slice(1, 4).join(", ")}]` : "");
  return w.cls === "ext" ? w.path : `${w.via} [for ${w.key}]`;
}
const plumbing = (v) => v.t === "call" && v.to && (v.to.ext ? isNoise(v.to.ext) : (() => { const w = M().who(v.to.va); return !w || w.cls === "drop" || (w.cls === "ext" || w.cls === "type") && isNoise(w.cls === "ext" ? w.path : w.via); })());
const evText = (v) => {
  switch (v.t) {
    case "str": return `${EXACT.has(v.how) ? "" : "inexact "}${q(v.s)}  <${v.how}>`;
    case "call": return `${v.tail ? "tail-call" : "call"} ${calleeText(v)}`;
    case "ref": return `&${M().nameAt(v.va)}  <${v.how}>`;
    case "loc": return `@ ${v.file.replace(/^.*\/(library|index[^/]*)\//, "")}:${v.line}:${v.col}`;
    case "static": return `static ${M().objName(v.name)}`;
    case "num": return `${v.ctx} ${num(v.v)}`;
  }
};
function instances(key) {
  const g = M().groups.get(key); if (!g) return [];
  if (opt.inst === "all") return g; const i = +(opt.inst ?? 0); return g[i] ? [g[i]] : [];
}
function blocksOf(r) {
  const label = new Map(); let n = 0;
  for (const b of r.blocks) label.set(b.s, `L${n++}`);
  return label;
}
const CC = ["o", "no", "below", "above-or-equal", "equal", "not equal", "below-or-equal", "above", "s", "ns", "p", "np", "less", "greater-or-equal", "less-or-equal", "greater"];
function outline(key) {
  for (const inst of instances(key)) {
    const r = M().analysed(inst.va), label = blocksOf(r), byBlock = new Map(r.blocks.map(b => [b, []]));
    const at = (a) => r.blocks.find(b => r.ins[b.s].a <= a && a <= r.ins[b.e - 1].a);
    const dup = new Set();
    for (const v of r.ev) {
      if (v.cold && !opt.unwind) continue;
      if (!opt.all && (plumbing(v) || v.t === "ref" && isNoise(M().nameAt(v.va) ?? "") || v.t === "loc" && !/^(console\/)?src\//.test(v.file))) continue;
      if (v.t === "num" && !opt.all && (v.ctx !== "cmp" && v.ctx !== "float" && Math.abs(v.v) < 1000 || v.ctx === "cmp" && Math.abs(v.v) < 3 || Math.abs(v.v) > 2 ** 53 && !readable(v.v))) continue;
      const b = at(v.a); if (!b) continue; byBlock.get(b).push(v);
    }
    // inline string chunks are shown once, as the string
    for (const [b, l] of byBlock) if (l.some(v => v.t === "str" && v.how.startsWith("inline"))) byBlock.set(b, l.filter(v => v.t !== "num" || !/^'/.test(readable(v.v))));
    const live = (b) => (b.live || b.stray || opt.unwind);
    // a block that shows nothing and leads to one place is not a step
    const memo = new Map(); const skip = (b, d = 0) => { if (memo.has(b)) return memo.get(b); const z = skip1(b, d); if (d === 0) memo.set(b, z); return z; };
    const skip1 = (b, d) => { if (d > 12 || byBlock.get(b).length || !b.succ.length) return b; const t = new Set(b.succ.map(s => skip(s, d + 1))); return t.size === 1 ? [...t][0] : b; };
    console.log(`\n--- outline of ${key}${inst.label ? "  " + inst.label : ""}  0x${inst.va.toString(16)} +${inst.size}, ${r.stats.insns} instructions, ${r.blocks.length} blocks${opt.unwind ? "" : " (unwinding code left out)"}`);
    for (const b of r.blocks) {
      if (!live(b)) continue; const l = byBlock.get(b), x = r.ins[b.e - 1];
      if (!l.length && (skip(b) !== b || x.k !== "ret" && !b.succ.length)) continue;
      const parts = []; for (const v of l) { const t = evText(v), k = v.t + t; if (v.t !== "call" && dup.has(b.s + k)) continue; dup.add(b.s + k); parts.push("    " + t); }
      let end = "";
      if (x.k === "jcc" && skip(b.succ[0]) === skip(b.succ[1] ?? b.succ[0])) end = "-> " + label.get(skip(b.succ[0]).s);
      else if (x.k === "jcc") end = `${CC[x.cc]} -> ${label.get(skip(b.succ[0]).s) ?? "?"}, else ${label.get(skip(b.succ[1] ?? b.succ[0]).s)}`;
      else if (x.k === "ijmp" && x.tab) end = "switch -> " + [...new Set(b.succ.map(t => label.get(skip(t).s)))].join(" ");
      else if (x.k === "ret") end = "return"; else if (b.succ.length === 1 && b.succ[0].s !== b.e) end = "-> " + label.get(skip(b.succ[0]).s);
      if (!parts.length && x.k === "jcc" && !opt.all) { console.log(`  ${label.get(b.s)}: ${end}`); continue; }
      console.log(`  ${label.get(b.s)}:${parts.length ? "\n" + parts.join("\n") : ""}${end ? (parts.length ? "\n    " : " ") + end : ""}`);
    }
    for (const g of r.guesses) console.log(`  unresolved pointer at 0x${g.a.toString(16)}: starts ${q(g.s)} (length not established)`);
  }
}
function body(key) {
  for (const inst of instances(key)) {
    const m = M(), r = m.analysed(inst.va), label = blocksOf(r), ev = new Map(), known = new Map(r.ev.filter(v => v.t === "str" && v.va !== undefined).map(v => [v.va, v]));
    for (const v of r.ev) (ev.get(v.a) ?? ev.set(v.a, []).get(v.a)).push(v);
    const p = spawnSync("objdump", ["-d", "--no-show-raw-insn", "-M", "intel", `--start-address=${inst.va}`, `--stop-address=${inst.va + inst.size}`, m.elf.file], { encoding: "utf8", maxBuffer: 1 << 28 });
    if (p.error || p.status) { console.log("  --body needs objdump (binutils); use --outline"); return; }
    const text = new Map(); for (const l of p.stdout.split("\n")) { const x = /^ *([0-9a-f]+):\t(.*)$/.exec(l); if (x) text.set(parseInt(x[1], 16), x[2].replace(/\s+#.*$/, "").replace(/ <[^>]*>+$/, "").replace(/\s+/g, " ").trim()); }
    const cold = (b) => !b.live && !b.stray;
    console.log(`\n--- ${key}${inst.label ? "  " + inst.label : ""}  0x${inst.va.toString(16)} +${inst.size}${opt.unwind ? "" : "  (unwinding code left out; --unwind shows it)"}`);
    for (const b of r.blocks) {
      if (cold(b) && !opt.unwind) continue;
      console.log(`${label.get(b.s)}:${cold(b) ? "  ; unwinding" : ""}`);
      for (let j = b.s; j < b.e; j++) {
        const x = r.ins[j]; let t = text.get(x.a) ?? "?"; const notes = (ev.get(x.a) ?? []).map(v => (v.t === "num" ? (readable(v.v) ? num(v.v) : null) : v.t === "call" ? calleeText(v) : evText(v))).filter(Boolean);
        if (x.to !== null) { const k = r.at.get(x.to); t = t.split(" ")[0] + " " + (k !== undefined ? label.get(k) : v0(x.to)); }
        if (x.k === "ijmp" && x.tab) notes.push("switch: " + x.tab.to.map((v, i) => `${i}:${label.get(r.at.get(v))}`).join(" "));
        if (x.mem && x.mem.va && !notes.length) notes.push(known.has(x.mem.va) && x.k === "lea" ? evText(known.get(x.mem.va)) : dataNote(x.mem.va, x));
        console.log(`  ${x.a.toString(16)}  ${t}${notes.filter(Boolean).length ? "    ; " + notes.filter(Boolean).join("  |  ") : ""}`);
      }
    }
  }
  function v0(a) { return M().nameAt(a) ? "" : "0x" + a.toString(16); }
  function dataNote(va, x) {
    const an = M().an; const o = an.objectAt(va); if (o) return "static " + M().objName(o.name);
    const pr = M().elf.ptrAt(va); if (pr) return pr.s ?? (M().nameAt(pr.a) ?? "0x" + pr.a.toString(16));
    if (an.isRo(va)) { if (x.k === "xload" || x.k === "xcmp") { const b = M().elf.bytes(va, x.sz); const s = b.toString("latin1"); return /^[\x20-\x7e]+$/.test(s) ? "bytes " + JSON.stringify(s) : "bytes " + b.toString("hex"); } const b = M().elf.bytes(va, 24)?.toString("latin1") ?? ""; const s = /^[\x20-\x7e]+/.exec(b)?.[0] ?? ""; return s.length > 3 ? `rodata 0x${va.toString(16)} starts ${JSON.stringify(s)} (length not established here)` : `rodata 0x${va.toString(16)}`; }
    return "0x" + va.toString(16);
  }
}

// --- cards ------------------------------------------------------------------
const cites = (() => { let c = null; return (key) => { if (!c) { c = []; const d = opt.docs ?? path.join(HERE, "..", "..", "docs"); if (fs.existsSync(d)) for (const f of fs.readdirSync(d).filter(x => x.endsWith(".md"))) { let sec = ""; for (const l of fs.readFileSync(path.join(d, f), "utf8").split("\n")) { const h = /^#{2,3} (.*)/.exec(l); if (h) sec = h[1]; for (const x of l.matchAll(/`([^`]*\b(?:kernel|console)::[^`]*)`/g)) c.push([x[1], `${f} § ${sec}`]); } } } const p = db.plain(key); return [...new Set(c.filter(x => x[0] === key || x[0] === p).map(x => x[1]))]; }; })();
function card(key) {
  const e = F[key], s = S[key];
  if (e) {
    console.log(`\n== ${key}${e.type ? "   (type; generic code of other crates instantiated for it)" : ""}`);
    if (e.file) console.log(`  source ${e.file}`);
    if (s) console.log(`  a static of this name exists at ${s.at[0]} +${s.at[1]}; what is listed here is its initialiser`);
    if (e.lines) console.log("  lines referred to by panic locations (inlined callees included): " + Object.entries(e.lines).map(([f, l]) => `${f}:${l.join(",")}`).join("  "));
    e.at.slice(0, opt.full ? Infinity : 8).forEach((a, i) => console.log(`  [${i}] ${a[0]} +${a[1]}${a[2] ? "  " + a[2] : ""}`)); if (!opt.full && e.at.length > 8) console.log(`  … ${e.at.length - 8} more instances (--full)`);
    if (e.at.some(a => / ?=$/.test(a[2] ?? ""))) console.log("  (= : other functions have identical code and share the address)");
    list("callers", (db.callers.get(key) ?? []).map(([k, h]) => k + (h ? `   <${h}>` : "")));
    list("calls", (e.calls ?? []).concat((e.via ?? []).map(v => { const i = v.lastIndexOf(" -> "); return `${v.slice(i + 4)}   <via ${v.slice(0, i)}>`; }), (e.refs ?? []).map(r => { const i = r.indexOf(" "); return `${r.slice(i + 1)}   <${r.slice(0, i)}>`; })));
    list("calls one of several functions with identical code", e.oneOf ?? []);
    list("external calls", e.ext ?? []); list("statics", e.statics ?? []);
    list("strings", db.stringsOf(e).map(([t, h, id]) => (id ? `document ${id}  <${h}>` : `${EXACT.has(h) ? "" : "inexact "}${q(t)}  <${h}>`)));
    if (e.nums) console.log("  numbers " + e.nums.map(num).join("; "));
    if (e.indirect) console.log(`  indirect calls whose target is not resolved: ${e.indirect}`);
    if (e.unresolved) list("string pointers whose length is not established (first bytes)", e.unresolved.map(q));
  } else if (s) {
    console.log(`\n== static ${key}\n  ${s.at[0]} +${s.at[1]}`);
    list("strings", db.stringsOf(s).map(([t, h, id]) => (id ? `document ${id}  <${h}>` : `${q(t)}  <${h}>`))); list("functions", s.fns ?? []);
    list("used by", Object.entries(F).filter(([, f]) => f.statics?.includes(key)).map(([k]) => k));
  }
  list("cited in", cites(key));
}
const holders = (test) => { const out = []; for (const [k, e] of [...Object.entries(S), ...Object.entries(F)]) for (const [t, h, id] of db.stringsOf(e)) if (test(t, h)) out.push([k, t, h, id]); return out; };
const showHolders = (l, needle) => l.forEach(([k, t, h, id]) => { if (id) { const i = t.indexOf(needle); const ls = t.slice(0, i).split("\n").length; console.log(`  ${k}   document ${id}:${ls}  ${q(t.split("\n")[ls - 1].trim())}`); } else console.log(`  ${k}   ${EXACT.has(h) ? "" : "inexact "}${q(t)}  <${h}>`); });

for (const query of queries) {
  const m = /^(file|string|env|rpc|ext|num):(.*)$/s.exec(query);
  if (m) {
    const [, kind, v] = m; console.log(`\n## ${query}`);
    if (kind === "file") { const f = Object.keys(db.ix.files).filter(x => x === v || x.endsWith(v) || x.includes(v)); for (const x of f) { console.log(`  ${x}   (panic locations between lines ${db.ix.files[x].join(" and ")})`); for (const [k, e] of Object.entries(F)) if (e.file === x) console.log(`    ${k}${e.lines?.[x] ? "  lines " + e.lines[x].join(",") : ""}`); for (const [k, e] of Object.entries(F)) if (e.file !== x && e.lines?.[x]) console.log(`    (code of this file inlined in) ${k}  lines ${e.lines[x].join(",")}`); } if (!f.length) console.log("  no such source file in the index"); }
    else if (kind === "ext") { const re = new RegExp(`(^|::|<)${v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`); for (const [k, e] of Object.entries(F)) { const x = (e.ext ?? []).concat((e.via ?? []).map(z => z.replace(/ -> .*/, ""))).filter(z => re.test(z)); if (x.length) console.log(`  ${k}   ${[...new Set(x)].join(", ")}`); } }
    else if (kind === "num") { for (const [k, e] of Object.entries(F)) if (e.nums?.includes(+v)) console.log(`  ${k}`); }
    else if (kind === "string") showHolders(holders(t => t.includes(v)), v);
    else { const re = new RegExp(`(?<![A-Za-z0-9_.])${v.replace(/\./g, "\\.")}(?![A-Za-z0-9_])`); showHolders(holders(t => re.test(t)), v); if (kind === "rpc") { const p = path.join(db.docDir, "kernel.rpc.METHODS.json"); if (fs.existsSync(p)) console.log(`  access class in kernel::rpc::METHODS: ${JSON.parse(fs.readFileSync(p, "utf8"))[v] ?? "not listed"}`); } }
    continue;
  }
  const keys = Object.keys(F).concat(Object.keys(S)), exact = db.resolve(query);
  let hit = exact.kind === "function" || exact.kind === "static" || exact.kind === "ambiguous" ? exact.keys : [];
  if (!hit.length) hit = keys.filter(k => k === query || db.plain(k).endsWith("::" + query));
  if (!hit.length && (exact.kind === "type" || exact.kind === "module")) { console.log(`\n## ${exact.kind} ${query}`); for (const k of exact.keys.filter(k => F[k])) console.log(`  ${k}   ${F[k].at.reduce((a, b) => a + b[1], 0)} bytes`); continue; }
  if (!hit.length) { hit = keys.filter(k => k.includes(query)); const t = [...db.types].filter(k => k.endsWith("::" + query)); for (const x of t) if (!hit.includes(x)) console.log(`\n## type ${x}`); }
  if (!hit.length) { console.log(`\n## ${query}: nothing in the index`); process.exitCode = 1; continue; }
  if (hit.length > 6) { console.log(`\n## ${query}: ${hit.length} matches`); hit.slice(0, opt.full ? Infinity : 80).forEach(k => console.log("  " + k)); continue; }
  for (const k of hit) { if (opt.outline || opt.body) { if (!F[k]) card(k); else { if (opt.outline) outline(k); if (opt.body) body(k); } } else card(k); }
}
