// From a demangled symbol tree to the names the index uses.
//
//   kernel::daemon::cadence_selection::Sweep::next        inherent method
//   <kernel::daemon::gateway::Gateway as SessionCommands>::effort_levels   trait method
//   kernel::daemon::cli_lifetime::version                 free function
//
// `kernel` is crate duoduo_kernel, `console` is crate duoduo_console. Generic
// arguments are dropped, so every monomorphised instance of a function has one
// name; closures ({closure#n}, which is also where the body of an `async fn`
// lives) belong to the function they are written in.
export const CRATES = { duoduo_kernel: "kernel", duoduo_console: "console" };

const strip = (n) => { while (n.t === "I" || n.t === "ref") n = n.t === "I" ? n.p : n.ty; return n; };
export const isPath = (n) => "CNMXYI".includes(n.t);
const crateOf = (n) => { for (;;) { switch (n.t) { case "C": return n.name; case "N": case "I": n = n.p; break; case "M": case "X": n = n.impl; break; case "Y": n = n.trait; break; default: return null; } } };
export const homeCrate = crateOf;

// a type as it appears inside a name: path without generics, or a spelling
function typeName(n) {
  if (isPath(n)) return pathName(n);
  if (n.t === "ref") return n.s + typeName(n.ty);
  if (n.t === "arr") return `[${typeName(n.ty)}]`;
  if (n.t === "tup") return `(${n.tys.map(typeName).join(", ")})`;
  if (n.t === "prim") return n.s;
  if (n.t === "dyn") return `dyn ${n.tr.map(x => pathName(x.p).split("::").pop()).join("+")}`;
  return n.t === "fn" ? "fn" : "?";
}
const last = (s) => s.replace(/^.*::/, "");
export function pathName(n) {
  switch (n.t) {
    case "C": return CRATES[n.name] ?? n.name;
    case "I": return pathName(n.p);
    case "N": {
      const p = pathName(n.p);
      if (n.ns >= "A" && n.ns <= "Z") return `${p}::{${n.ns === "C" ? "closure" : n.name || "shim"}#${n.dis}}`;
      return n.name ? `${p}::${n.name}` : p;
    }
    case "M": { const t = typeName(n.self); return /^[\w:{}#]+$/.test(t) ? t : `<${t}>`; }
    case "X": case "Y": return `<${typeName(n.self)} as ${last(pathName(strip(n.trait)))}>`;
  }
  return typeName(n);
}

// The function a node is written in. Closures are peeled off; an impl of a type
// that is itself declared inside a function (serde's __Visitor, __Field) belongs
// to that function. -> the N node of a value-namespace path, or null
function writtenIn(n) {
  n = strip(n);
  if (n.t !== "N") return n.t === "M" || n.t === "X" || n.t === "Y" ? typeFn(n.self) : null;
  if (n.ns >= "A" && n.ns <= "Z") return writtenIn(n.p) ;
  if (n.ns === "v") { const o = writtenIn2(n.p); return o ?? n; }
  return writtenIn(n.p);
}
const typeFn = (t) => { t = strip(t); return isPath(t) ? writtenIn(t) : null; };
// an enclosing function through an impl's self type; a named fn nested in a
// function (`f::inner`) keeps its own name
function writtenIn2(p) { p = strip(p); return p.t === "M" || p.t === "X" || p.t === "Y" ? typeFn(p.self) : null; }

// first-party paths mentioned anywhere in a tree, outermost first
function* mentions(n, depth = 0) {
  if (!n || depth > 60) return;
  if (isPath(n) && n.t !== "I" && CRATES[crateOf(n)]) yield n;
  switch (n.t) {
    case "N": yield* mentions(n.p, depth + 1); break;
    case "I": yield* mentions(n.p, depth + 1); for (const a of n.args) yield* mentions(a, depth + 1); break;
    case "M": yield* mentions(n.self, depth + 1); break;
    case "X": case "Y": yield* mentions(n.self, depth + 1); yield* mentions(n.trait, depth + 1); break;
    case "ref": case "arr": yield* mentions(n.ty, depth + 1); break;
    case "tup": for (const t of n.tys) yield* mentions(t, depth + 1); break;
    case "fn": for (const t of n.args) yield* mentions(t, depth + 1); yield* mentions(n.ret, depth + 1); break;
    case "dyn": for (const t of n.tr) { yield* mentions(t.p, depth + 1); for (const [, x] of t.as) yield* mentions(x, depth + 1); } break;
  }
}
const isType = (n) => n.t === "N" && n.ns === "t";

// What a symbol is, for the index:
//   { cls: "own",  key }            code of function `key` (or a closure of it)
//   { cls: "inst", key, via }       a generic from another crate made for `key`:
//                                   its closure or its deserialiser is inlined here
//   { cls: "type", key, via }       a generic from another crate over a first-party type only
//   { cls: "drop", key }            drop glue
//   { cls: "ext", key }             nothing of ours
export function classify(tree) {
  const ext = pathName(tree);
  const root = strip(tree);
  const own = !!CRATES[crateOf(tree)];
  const isDrop = root.t === "N" && root.name === "drop_glue" || /::drop_in_place$/.test(ext);
  if (own) {
    const f = writtenIn(tree);
    if (f && CRATES[crateOf(f)]) return { cls: "own", key: pathName(f), sub: ext };
    return { cls: "own", key: ext, sub: ext };
  }
  let ty = null, fn = null;
  for (const m of mentions(tree)) {
    const f = writtenIn(m);
    if (f && CRATES[crateOf(f)]) { fn = f; break; }
    if (!ty && isType(m)) ty = m;
  }
  if (isDrop) return { cls: fn || ty ? "drop" : "ext", key: ext, of: fn ? pathName(fn) : ty ? pathName(ty) : null };
  if (fn) return { cls: "inst", key: pathName(fn), via: ext };
  if (ty) return { cls: "type", key: pathName(ty), via: ext };
  return { cls: "ext", key: ext };
}

// every first-party type a symbol mentions (the index's list
// of known types; v0 names do not tell a type from a module, Rust's spelling does)
export function* typesIn(tree) { for (const m of mentions(tree)) if (isType(m)) { const p = pathName(m); if (/(^|::)[A-Z]\w*$/.test(p) && !/[<{]/.test(p)) yield p; } }
