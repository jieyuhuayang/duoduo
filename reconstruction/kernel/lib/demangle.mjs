// Rust v0 demangler that returns a tree, not only text: which crate a symbol is
// defined in, which closure it is, which first-party function a generic
// instance was made for are questions about structure. `render` gives the full
// text (the same as `nm -C`, checked over the whole symbol table by
// selftest.mjs); names.mjs derives the short names the index uses.
//
// path nodes: {t:"C",name} crate | {t:"N",ns,p,name,dis} nested | {t:"M",impl,self}
//   | {t:"X",impl,self,trait} | {t:"Y",self,trait} | {t:"I",p,args}
// type nodes: {t:"prim",s} | {t:"ref",s,ty} | {t:"arr",ty,len} | {t:"tup",tys}
//   | {t:"dyn",...} | {t:"fn",...} | a path node
const PRIM = { a: "i8", b: "bool", c: "char", d: "f64", e: "str", f: "f32", h: "u8", i: "isize", j: "usize", l: "i32", m: "u32", n: "i128", o: "u128", s: "i16", t: "u16", u: "()", v: "...", x: "i64", y: "u64", z: "!", p: "_" };

export function parseV0(mangled) {
  if (!mangled.startsWith("_R")) return null;
  const dot = mangled.search(/[.$]/);
  const s = dot < 0 ? mangled.slice(2) : mangled.slice(2, dot);
  let i = 0;
  const memo = new Map();
  const b62 = () => { if (s[i] === "_") { i++; return 0; } let v = 0; while (s[i] !== "_") { const c = s.charCodeAt(i++); v = v * 62 + (c < 58 ? c - 48 : c < 91 ? c - 65 + 36 : c - 97 + 10); if (i > s.length) throw 0; } i++; return v + 1; };
  const dis = () => { if (s[i] !== "s") return 0; i++; return b62() + 1; };
  const back = (f) => { const at = b62(); if (at >= i) throw 0; const save = i; i = at; const r = f(); i = save; return r; };
  const ident = () => {
    const d = dis(); const puny = s[i] === "u"; if (puny) i++;
    let n = 0; if (s[i] === "0") i++; else while (s[i] >= "0" && s[i] <= "9") n = n * 10 + +s[i++];
    if (s[i] === "_") i++;
    const name = s.slice(i, i + n); if (name.length !== n) throw 0; i += n;
    return { name: puny ? `punycode{${name}}` : name, d };
  };
  function path() {
    const at = i; if (memo.has(at)) { const m = memo.get(at); i = m.e; return m.n; }
    const c = s[i++]; let n;
    if (c === "C") { const x = ident(); n = { t: "C", name: x.name }; }
    else if (c === "N") { const ns = s[i++]; const p = path(), x = ident(); n = { t: "N", ns, p, name: x.name, dis: x.d }; }
    else if (c === "M") { dis(); const im = path(); n = { t: "M", impl: im, self: type() }; }
    else if (c === "X") { dis(); const im = path(); const self = type(); n = { t: "X", impl: im, self, trait: path() }; }
    else if (c === "Y") { const self = type(); n = { t: "Y", self, trait: path() }; }
    else if (c === "I") { const p = path(), args = []; while (s[i] !== "E") args.push(garg()); i++; n = { t: "I", p, args }; }
    else if (c === "B") n = back(path);
    else throw 0;
    memo.set(at, { n, e: i }); return n;
  }
  function garg() { if (s[i] === "L") { i++; return { t: "life", n: b62() }; } if (s[i] === "K") { i++; return konst(); } return type(); }
  function konst() {
    const c = s[i++];
    if (c === "p") return { t: "const", s: "_" };
    if (c === "B") return back(konst);
    if (!PRIM[c]) throw 0;
    const neg = s[i] === "n"; if (neg) i++;
    const e = s.indexOf("_", i), hex = s.slice(i, e); i = e + 1;
    let v = c === "b" ? (hex === "1" ? "true" : "false") : (neg ? "-" : "") + BigInt("0x" + (hex || "0"));
    if (c === "c") { const ch = String.fromCodePoint(parseInt(hex, 16)); v = `'${ch}'`; }
    return { t: "const", s: v };
  }
  function binder() { if (s[i] !== "G") return 0; i++; return b62() + 1; }
  function type() {
    const at = i, c = s[i];
    if (PRIM[c]) { i++; return { t: "prim", s: PRIM[c] }; }
    if ("CNMXYI".includes(c)) return path();
    i++;
    switch (c) {
      case "A": { const ty = type(); return { t: "arr", ty, len: konst() }; }
      case "S": return { t: "arr", ty: type(), len: null };
      case "T": { const tys = []; while (s[i] !== "E") tys.push(type()); i++; return { t: "tup", tys }; }
      case "R": case "Q": { let l = 0; if (s[i] === "L") { i++; l = b62(); } return { t: "ref", s: c === "R" ? "&" : "&mut ", l, ty: type() }; }
      case "P": return { t: "ref", s: "*const ", ty: type() };
      case "O": return { t: "ref", s: "*mut ", ty: type() };
      case "F": { const g = binder(); let un = false, abi = null; if (s[i] === "U") { i++; un = true; } if (s[i] === "K") { i++; if (s[i] === "C") { i++; abi = "C"; } else abi = ident().name.replace(/_/g, "-"); } const a = []; while (s[i] !== "E") a.push(type()); i++; return { t: "fn", g, un, abi, args: a, ret: type() }; }
      case "D": { const g = binder(); const tr = []; while (s[i] !== "E") { const p = path(), as = []; while (s[i] === "p") { i++; const n = ident().name; as.push([n, type()]); } tr.push({ p, as }); } i++; if (s[i] === "L") { i++; return { t: "dyn", g, tr, l: b62() }; } return { t: "dyn", g, tr, l: 0 }; }
      case "B": return back(type);
    }
    void at; throw 0;
  }
  try { while (s[i] >= "0" && s[i] <= "9") i++; return path(); } catch (e) { if (e === 0) return null; throw e; }
}

const clo = { C: "closure", S: "shim" };
export function render(n, val = true) {
  switch (n.t) {
    case "C": return n.name;
    case "N": { const p = render(n.p, val); if (n.ns >= "A" && n.ns <= "Z") return `${p}::{${clo[n.ns] ?? n.ns}${n.name ? ":" + n.name : ""}#${n.dis}}`; return n.name ? `${p}::${n.name}` : p; }
    case "M": return `<${render(n.self, false)}>`;
    case "X": case "Y": return `<${render(n.self, false)} as ${render(n.trait, false)}>`;
    case "I": return `${render(n.p, val)}${val ? "::" : ""}<${n.args.filter(a => !(a.t === "life" && a.n === 0)).map(a => render(a, false)).join(", ")}>`;
    case "prim": return n.s;
    case "life": return "'_";
    case "const": return n.s;
    case "ref": return n.s + render(n.ty, false);
    case "arr": return n.len ? `[${render(n.ty, false)}; ${render(n.len, false)}]` : `[${render(n.ty, false)}]`;
    case "tup": return `(${n.tys.map(t => render(t, false)).join(", ")}${n.tys.length === 1 ? "," : ""})`;
    case "fn": return `${n.un ? "unsafe " : ""}${n.abi ? `extern "${n.abi}" ` : ""}fn(${n.args.map(t => render(t, false)).join(", ")})${n.ret.s === "()" && n.ret.t === "prim" ? "" : " -> " + render(n.ret, false)}`;
    case "dyn": return "dyn " + n.tr.map(({ p, as }) => { let r = render(p, false); if (as.length) { const a = as.map(([k, t]) => `${k} = ${render(t, false)}`).join(", "); r = r.endsWith(">") && p.t === "I" ? r.slice(0, -1) + ", " + a + ">" : r + `<${a}>`; } return r; }).join(" + ");
  }
  return "?";
}
