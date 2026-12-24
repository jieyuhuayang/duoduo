// The committed index, loaded for queries: inverse edges, short-name lookup.
import fs from "node:fs";
import path from "node:path";
import { MAPS } from "./release.mjs";
import { EXACT } from "./analyse.mjs";

export function loadIndex(file = path.join(MAPS, "kernel_symbols.json")) {
  const ix = JSON.parse(fs.readFileSync(file, "utf8")), docDir = path.join(path.dirname(file), "documents");
  const F = ix.functions, S = ix.statics, types = new Set(ix.types);
  // every string of an entry with its text resolved -> [text, how, documentId?]
  const stringsOf = (e) => (e?.strings ?? []).map(([s, h]) => { if (!s.startsWith("@document ")) return [s, h, null]; const id = s.slice(10), p = path.join(docDir, id); return [fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "", h, id]; });
  const callers = new Map(), add = (to, from, how) => (callers.get(to) ?? callers.set(to, []).get(to)).push([from, how]);
  for (const [k, e] of Object.entries(F)) {
    for (const c of e.calls ?? []) add(c, k, "");
    for (const c of e.via ?? []) { const i = c.lastIndexOf(" -> "); add(c.slice(i + 4), k, "via " + c.slice(0, i)); }
    for (const c of e.refs ?? []) { const i = c.indexOf(" "); add(c.slice(i + 1), k, c.slice(0, i)); }
    for (const c of e.oneOf ?? []) { const l = c.split(" | "); for (const x of l) add(x, k, `this or one of ${l.length - 1} other(s) with identical code`); }
  }
  for (const [k, e] of Object.entries(S)) for (const f of e.fns ?? []) add(f.split(" -> ").pop(), k, "static");
  // plain form of a trait-method name: `<T as Trait>::m` is also reachable as T::m
  const plain = (k) => { let p = k; for (let i = 0; i < 4 && p.startsWith("<"); i++) p = p.replace(/^<(.*) as [^<>]*>::([^>]*)$/, "$1::$2"); return p.replace(/^&(mut )?/, ""); };
  const byPlain = new Map();
  for (const k of Object.keys(F)) { const p = plain(k); if (p !== k) (byPlain.get(p) ?? byPlain.set(p, []).get(p)).push(k); }
  const modules = new Map(); // module path -> its functions
  for (const k of Object.keys(F)) { const s = plain(k).split("::"); for (let n = 1; n < s.length; n++) { const m = s.slice(0, n).join("::"); (modules.get(m) ?? modules.set(m, []).get(m)).push(k); } }

  // what a written name stands for: exactly one indexed thing, or an error text
  function resolve(name) {
    if (F[name] && !F[name].type) return { kind: "function", keys: [name] };
    const p = byPlain.get(name);
    if (p) return p.length === 1 ? { kind: "function", keys: p } : { kind: "ambiguous", keys: p, error: `is ${p.length} trait methods: ${p.join(", ")}` };
    if (S[name]) return { kind: "static", keys: [name] };
    if (types.has(name) || F[name]) return { kind: "type", keys: [name, ...Object.keys(F).filter(k => plain(k).startsWith(name + "::"))] };
    if (modules.has(name)) return { kind: "module", keys: modules.get(name) };
    return { kind: "unknown", keys: [], error: "is not in the index" };
  }
  // full names that end in ::tail, trait methods in their plain form
  let tails = null;
  function byTail(t) { if (!tails) { tails = new Map(); for (const k of [...Object.keys(F), ...Object.keys(S), ...types]) { const p = plain(k).split("::"); for (let i = 1; i < p.length - 1; i++) { const x = p.slice(i).join("::"); (tails.get(x) ?? tails.set(x, new Set()).get(x)).add(k); } } } return [...(tails.get(t) ?? [])]; }
  const entry = (k) => F[k] ?? S[k] ?? null;
  return { ix, F, S, types, stringsOf, callers, resolve, byTail, plain, modules, entry, EXACT, docDir };
}
