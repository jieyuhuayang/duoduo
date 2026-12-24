// Per-function evidence extraction: control flow, constant propagation, and
// from those the calls, function references, strings, panic locations and
// numbers a function uses.
//
// Nothing is executed or decompiled. A string is reported only with the way its
// length was established (HOW below); a pointer whose length was not
// established is reported separately as `guess` and never as a string.
import { decode } from "./x86.mjs";
import { landingPads } from "./elf.mjs";

// How a string was recovered. `exact`: pointer and length both come from the
// binary. The `?` forms are not exact and the citation checker refuses them.
export const HOW = {
  arg: "pointer and length in consecutive argument registers of one call",
  ret: "pointer and length returned together in rax:rdx",
  store: "pointer and length stored to adjacent words",
  table: "(pointer, length) pair in constant data the function refers to",
  lookup: "pointer table and length table indexed by the same register",
  fmt: "format_args! template (self-delimiting; {} marks an argument)",
  static: "format_args! without arguments (length encoded in the args word)",
  inline: "bytes are immediates in the code; the length was tested or stored next to them",
  "inline?": "bytes are immediates in the code; the full length was not seen, the string may be longer",
  "part?": "bytes are immediates in the code; neither the start nor the end of the string was seen",
};
export const EXACT = new Set(["arg", "ret", "store", "table", "lookup", "fmt", "static", "inline"]);

const ARGS = [7, 6, 2, 1, 8, 9];
const CLOBBER = [0, 1, 2, 6, 7, 8, 9, 10, 11];
const utf8 = new TextDecoder("utf-8", { fatal: true });
const text = (b) => { if (!b || !b.length) return null; let s; try { s = utf8.decode(b); } catch { return null; } return /[\u0000-\u0008\u000b\u000c\u000e-\u001a\u001c-\u001f\u007f\ufffe\uffff]/.test(s) ? null : s; };
const same = (a, b) => a === b || !!a && !!b && a.t === b.t && a.v === b.v && a.o === b.o && a.n === b.n && a.g === b.g && a.w === b.w && (a.t !== "sel" || a.cc === b.cc && same(a.x, b.x) && same(a.y, b.y));
const I = (v, g = null) => ({ t: "i", v, g });
const A = (v) => ({ t: "a", v });
const leBytes = (val, n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt.asUintN(64, val.g ?? BigInt(Math.trunc(val.v)))); return b.subarray(0, Math.min(n, 8)); };

export function createAnalyser(elf, opts = {}) {
  const T = elf.byName[".text"], RO = elf.byName[".rodata"], RR = elf.byName[".data.rel.ro"], DA = elf.byName[".data"], BS = elf.byName[".bss"], GOT = elf.byName[".got"], PLT = elf.byName[".plt"];
  const inS = (s, v) => s && v >= s.addr && v < s.addr + s.size;
  const isRo = (v) => inS(RO, v), isRel = (v) => inS(RR, v), isText = (v) => inS(T, v);
  const funcs = new Map(); // start -> [symbols]
  const objects = [];
  for (const s of elf.symbols) {
    if (s.type === 2 && isText(s.addr)) (funcs.get(s.addr) ?? funcs.set(s.addr, []).get(s.addr)).push(s);
    else if (s.type === 1 && s.size && (inS(DA, s.addr) || inS(BS, s.addr) || isRel(s.addr) || isRo(s.addr)) && !/^anon\.|^\.L|^switch\.table|^str\./.test(s.name)) objects.push(s);
  }
  for (const [, l] of funcs) l.sort((a, b) => b.size - a.size || (a.name < b.name ? -1 : 1));
  objects.sort((a, b) => a.addr - b.addr);
  const objectAt = (v) => { let lo = 0, hi = objects.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1, s = objects[m]; if (v < s.addr) hi = m - 1; else if (v >= s.addr + s.size) lo = m + 1; else return s; } return null; };
  const pads = landingPads(elf);
  // the imported function a PLT stub jumps to
  const pltName = (v) => { for (let a = v, e = v + 16; a < e;) { const x = decode(elf.buf, elf.off(a), a); if (x.k === "ijmp" && x.mem?.va) return elf.ptrAt(x.mem.va)?.s ?? null; a += x.n; } return null; };

  // Every constant address the code or the data refers to. An object in
  // .data.rel.ro or .rodata has no symbol and no recorded size; it ends at the
  // latest where the next referred-to address begins.
  const anchorSet = new Set();
  for (const r of elf.reloc.values()) if (r.a !== undefined && (isRel(r.a) || isRo(r.a))) anchorSet.add(r.a);
  for (const [start, l] of funcs) for (let a = start, e = start + l[0].size; a < e;) { const x = decode(elf.buf, a - T.addr + T.off, a); if (x.mem?.va && (isRel(x.mem.va) || isRo(x.mem.va))) anchorSet.add(x.mem.va); a += x.n; }
  const anchors = Float64Array.from(anchorSet).sort();
  const nextAnchor = (v) => { let lo = 0, hi = anchors.length; while (lo < hi) { const m = (lo + hi) >> 1; if (anchors[m] > v) hi = m; else lo = m + 1; } return lo < anchors.length ? anchors[lo] : Infinity; };
  const endOf = (v) => { const s = elf.sectionAt(v); return Math.min(nextAnchor(v), s.addr + s.size); };

  const str = (va, n) => (n > 0 && n < 4e6 && isRo(va) ? text(elf.bytes(va, n)) : null);

  // fmt::Arguments template of this toolchain (rustc 1.9x "fmt::rt" bytes):
  // 0 end | 1..127 literal of that length | 0x80 u16 length, literal |
  // 0xC0+bits placeholder, bit0 u32 flags, bit1 u16 width, bit2 u16 precision, bit3 u16 argument index
  function template(va) {
    let o = elf.off(va), out = "", lit = 0, holes = 0; if (o < 0 || !isRo(va)) return null;
    const { buf } = elf, lim = o + 65536;
    while (o < lim) {
      const c = buf[o++];
      if (c === 0) return lit + holes ? { s: out, end: va + (o - elf.off(va)), lit, holes } : null;
      if (c < 0x80 || c === 0x80) { let n = c; if (c === 0x80) { n = buf.readUInt16LE(o); o += 2; } const t = text(buf.subarray(o, o + n)); if (t === null) return null; out += t.replace(/[{}]/g, "$&$&"); lit += n; o += n; }
      else if ((c & 0xf0) === 0xc0) { let idx = "", opt = false; if (c & 1) { o += 4; opt = true; } if (c & 2) { o += 2; opt = true; } if (c & 4) { o += 2; opt = true; } if (c & 8) { idx = String(buf.readUInt16LE(o)); o += 2; } out += `{${idx}${opt ? ":…" : ""}}`; holes++; }
      else return null;
    }
    return null;
  }

  // panic Location { file: &str, line: u32, col: u32 }
  function location(va) {
    if (!isRel(va)) return null;
    const p = elf.ptrAt(va)?.a; if (p === undefined || !isRo(p) || elf.ptrAt(va + 8)) return null;
    const n = elf.u64(va + 8); if (!(n > 3 && n < 400)) return null;
    const f = str(p, n); if (!f || !f.endsWith(".rs") || /\n/.test(f)) return null;
    const line = elf.u32(va + 16), col = elf.u32(va + 20);
    return line > 0 && line < 200000 && col > 0 && col < 2000 ? { file: f, line, col } : null;
  }
  function vtable(va) {
    if (!isRel(va) || va % 8) return null;
    const d = elf.ptrAt(va)?.a; if (d === undefined ? elf.u64(va) !== 0 || elf.ptrAt(va) : !isText(d)) return null;
    if (elf.ptrAt(va + 8) || elf.ptrAt(va + 16)) return null;
    const size = elf.u64(va + 8), al = elf.u64(va + 16); if (!(size < 1e7 && al > 0 && al <= 4096 && Number.isInteger(Math.log2(al)))) return null;
    const m = []; const end = endOf(va);
    for (let p = va + 24; p + 8 <= end; p += 8) { const f = elf.ptrAt(p)?.a; if (f === undefined || !funcs.has(f)) break; m.push(f); }
    return m.length ? { size, methods: m } : null;
  }
  // strings, functions and nested tables inside a constant object
  function walk(va, end, out, depth = 0) {
    for (let p = va; p + 8 <= end; p += 8) {
      const r = elf.ptrAt(p); if (!r || r.a === undefined) continue;
      if (isRo(r.a)) {
        if (p + 16 > end || elf.ptrAt(p + 8)) continue;
        const s = str(r.a, elf.u64(p + 8)); if (s !== null) { out.strs.push({ va: r.a, s }); p += 8; }
      } else if (isText(r.a)) { if (funcs.has(r.a)) out.fns.push(r.a); }
      else if (isRel(r.a) && depth < 3) {
        const loc = location(r.a); if (loc) continue;
        const v = vtable(r.a); if (v) { out.fns.push(...v.methods); continue; }
        // a nested slice carries its element count in the next word; 16-byte
        // strides cover &[&str], and an over-long guess is cut at the next object
        const n = p + 16 <= end && !elf.ptrAt(p + 8) ? elf.u64(p + 8) : 0;
        const stop = endOf(r.a); walk(r.a, n > 0 && n < 4096 && r.a + n * 16 <= stop ? r.a + n * 16 : stop, out, depth + 1);
      }
    }
    return out;
  }

  // Callees that take a fmt::Arguments. Without arguments it is passed as
  // (pointer, length * 2 + 1), which looks like a &str of about twice the length.
  const calleeName = opts.calleeName ?? (() => null);
  const FMT = /(panicking::panic_fmt|panicking::panic_nounwind_fmt|fmt::format::format_inner|core::fmt::write|::write_fmt|fmt::Formatter::write_fmt|panic_display|kernel::logging::(info|warn|write)|::_print|::_eprint|io::error::Error::new::<fmt|anyhow::__private::format_err)$/;

  function analyse(start, size) {
    const end = start + size, ins = [], at = new Map();
    for (let a = start; a < end;) { const x = decode(elf.buf, a - T.addr + T.off, a); at.set(a, ins.length); ins.push(x); a += x.n; }

    // --- jump tables and lookup tables -------------------------------------
    // `movsxd r,[T+i*4]; add r,T` with T from a lea: a relative table. Entries
    // that land on instructions of this function are a switch; entries that land
    // in .rodata are strings.
    const leaOf = (idx, reg) => { for (let j = idx - 1; j >= 0; j--) { const y = ins[j]; if (y.k === "lea" && y.dst === reg && y.mem.va) return y.mem.va; if (j < idx - 400) break; } for (const y of ins) if (y.k === "lea" && y.dst === reg && y.mem.va && isRo(y.mem.va) && y.mem.va % 4 === 0) return y.mem.va; return null; };
    // number of entries when a `cmp index, imm; ja|jae` guards the table; else
    // the table ends at its first entry that does not fit
    const bound = (idx, reg) => { for (let j = idx - 1; j >= Math.max(0, idx - 14); j--) { const y = ins[j], z = ins[j + 1]; if (y.k === "alu" && y.f === "cmp" && y.dir === "imm" && y.r2 === reg && y.imm > 0 && y.imm < 4096 && z.k === "jcc" && (z.cc === 7 || z.cc === 3)) return y.imm + (z.cc === 7 ? 1 : 0); if (y.wr.includes(reg)) break; } return null; };
    const tables = [], lookups = [], lens = [];
    ins.forEach((x, idx) => {
      if (!x.mem || x.mem.x < 0 || x.mem.d !== 0 || x.mem.b < 0) return;
      const t = x.k === "movsxd" && x.mem.s === 4 ? "rel" : x.k === "load" && (x.sz === 8 && x.mem.s === 8 || x.sz === x.mem.s) ? "val" : null; if (!t) return;
      // with scale 1 the table can sit in either register of the address
      let T0 = leaOf(idx, x.mem.b), ix = x.mem.x;
      if (x.mem.s === 1) { const near = (g) => { for (let j = idx - 1; j >= Math.max(0, idx - 12); j--) if (ins[j].k === "lea" && ins[j].dst === g && ins[j].mem.va) return ins[j].mem.va; else if (ins[j].wr.includes(g)) return null; return null; }; const p = near(x.mem.b), q = near(x.mem.x); if (!p && q) { T0 = q; ix = x.mem.b; } else T0 = p; }
      if (!T0 || !(isRo(T0) || isRel(T0))) return;
      if (t === "rel") tables.push({ idx, T: T0, n: bound(idx, ix), x: ix }); else lens.push({ idx, T: T0, w: x.mem.s, x: ix });
    });
    const starts = new Set(tables.map(t => t.T));
    for (const t of tables) {
      t.to = []; const lim = Math.min(t.n ?? 4096, 4096);
      for (let i = 0; i < lim; i++) { const e = t.T + i * 4; if (i && starts.has(e)) break; const d = elf.i32(e); if (d === null) break; const v = t.T + d; if (v < start || v >= end || !at.has(v)) break; t.to.push(v); }
      if (!t.to.length) {
        const ptrs = []; const stop = endOf(t.T);
        for (let i = 0; i < lim && t.T + i * 4 < stop; i++) { const v = t.T + elf.i32(t.T + i * 4); if (!isRo(v)) break; ptrs.push(v); }
        if (ptrs.length) lookups.push({ idx: t.idx, x: t.x, ptrs });
      }
    }
    // absolute pointer tables: `mov r,[T+i*8]` with relocations to .rodata
    // (an entry without one is a value the switch never produces)
    for (const l of lens) if (l.w === 8 && isRel(l.T) && isRo(elf.ptrAt(l.T)?.a ?? 0)) {
      const ptrs = []; for (let p = l.T, stop = endOf(l.T); p < stop; p += 8) { const a = elf.ptrAt(p)?.a; ptrs.push(a !== undefined && isRo(a) ? a : null); }
      lookups.push({ idx: l.idx, x: l.x, ptrs });
    }

    // --- blocks --------------------------------------------------------------
    const lead = new Set([0]); let badJumps = 0;
    const goto = (v, j) => { const k = at.get(v); if (k !== undefined) { lead.add(k); return k; } return -1; };
    ins.forEach((x, j) => {
      if (x.k === "jcc") { goto(x.to); lead.add(j + 1); }
      else if (x.k === "jmp") { goto(x.to); lead.add(j + 1); }
      else if (x.k === "ijmp") {
        lead.add(j + 1); const near = tables.filter(t => t.to.length && t.idx < j).sort((a, b) => b.idx - a.idx)[0];
        x.tab = !x.mem && near && j - near.idx < 12 ? near : null; if (x.tab) x.tab.to.forEach(v => goto(v)); else if (!x.mem) badJumps++;
      } else if (x.k === "ret" || x.k === "ud") lead.add(j + 1);
      if (pads.has(x.a)) lead.add(j);
    });
    const L = [...lead].filter(k => k < ins.length).sort((a, b) => a - b);
    const blocks = L.map((s, n) => ({ n, s, e: n + 1 < L.length ? L[n + 1] : ins.length, succ: [], pred: 0, in: null, hint: new Set() }));
    const bAt = new Map(blocks.map(b => [b.s, b]));
    for (const b of blocks) {
      const x = ins[b.e - 1], nx = b.e < ins.length ? bAt.get(b.e) : null; const add = (k) => { const t = bAt.get(k); if (t && !b.succ.includes(t)) b.succ.push(t); };
      if (x.k === "jcc") { add(at.get(x.to)); if (nx) b.succ.push(nx); }
      else if (x.k === "jmp") { if (at.has(x.to)) add(at.get(x.to)); }
      else if (x.k === "ijmp") { x.tab?.to.forEach((v, i) => { const k = at.get(v); add(k); const adj = adjust(x.tab.idx, x.tab.x); bAt.get(k).hint.add(i).add(i + adj); }); }
      else if (x.k !== "ret" && x.k !== "ud" && nx) b.succ.push(nx);
      b.succ.forEach(t => t.pred++);
    }
    // alignment padding is never executed: its fall-through edge would merge an
    // unknown state into the loop header behind it
    for (const b of blocks) if (b.s && !b.pred && !pads.has(ins[b.s].a) && ins.slice(b.s, b.e).every(x => x.k === "int3" || x.k === "other" && !x.wr.length)) { b.succ.forEach(t => t.pred--); b.succ = []; }
    // a block reached only from inside one switch arm keeps the arm's index
    const arm = new Set(blocks.filter(b => b.hint.size)), preds = new Map(blocks.map(b => [b, []]));
    for (const b of blocks) for (const t of b.succ) preds.get(t).push(b);
    if (arm.size) for (let go = true, n = 0; go && n < 8; n++) { go = false; for (const b of blocks) { if (b.hint.size || arm.has(b)) continue; const p = preds.get(b); if (!p.length || p.some(q => !q.hint.size || q === b)) continue; const h = [...p[0].hint].filter(v => p.every(q => q.hint.has(v))); if (h.length) { b.hint = new Set(h); go = true; } } }
    // a switch on `len - k`: the table index is off by k
    function adjust(idx, reg) { for (let j = idx - 1; j >= Math.max(0, idx - 8); j--) { const y = ins[j]; if (y.k === "lea" && y.dst === reg && y.mem.b >= 0 && y.mem.x < 0) return -y.mem.d; if (y.k === "alu" && y.f === "add" && y.dir === "imm" && y.r2 === reg) return -y.imm; } return 0; }

    // --- constant propagation ------------------------------------------------
    // r: constant in each general register; d: which definition it holds (copies
    // keep it, so two registers holding one pointer give one memory key); x: SSE;
    // top: the word at [rsp], which is the seventh integer argument of a call
    const mkState = () => ({ r: Array(16).fill(null), d: Array.from({ length: 16 }, (_, g) => -1 - g), x: Array(16).fill(null), top: null });
    const clone = (s) => ({ r: s.r.slice(), d: s.d.slice(), x: s.x.slice(), top: s.top });
    const load = (va, sz) => {
      const s = elf.sectionAt(va); if (!s) return null;
      if (sz === 8) { const r = elf.ptrAt(va); if (r) return r.a !== undefined ? A(r.a) : { t: "ext", v: r.s }; }
      if (s !== RO && s !== RR && s !== GOT) return null;
      if (sz === 8) { const o = elf.off(va), g = elf.buf.readBigUInt64LE(o); return I(Number(g), g); }
      const o = elf.off(va); return I(sz === 4 ? elf.buf.readUInt32LE(o) : sz === 2 ? elf.buf.readUInt16LE(o) : elf.buf[o]);
    };
    // the bytes of a constant SSE register: from .rodata, or built from immediates
    const xbytes = (c) => (c.t === "b" ? Buffer.from(c.v, "latin1") : c.t === "c" ? elf.bytes(c.v, c.n) : null);
    // the address of a memory operand: a constant, or a (base definition, offset) pair
    const ea = (st, m) => {
      if (m.va !== null) return { va: m.va };
      const b = m.b >= 0 ? st.r[m.b] : null;
      if (b && b.t === "a" && m.x < 0) return { va: b.v + m.d };
      return { key: `${m.b < 0 ? 0 : st.d[m.b]}:${m.x < 0 ? 0 : st.d[m.x]}*${m.s}`, off: m.d };
    };
    function step(st, x, sink) {
      let set, def; // [reg, value], definition carried by a copy
      const { r } = st;
      switch (x.k) {
        case "lea": {
          const m = x.mem, b = m.b >= 0 ? r[m.b] : null;
          if (m.va !== null) { set = [x.dst, A(m.va)]; sink?.ref(m.va, x); }
          else if (m.b === 4 && m.x < 0) set = [x.dst, { t: "s", v: st.d[4], o: m.d }]; // a stack address
          else if (m.x < 0 && b && (b.t === "a" || b.t === "i" && !b.g)) set = [x.dst, { t: b.t, v: b.v + m.d, g: null }];
          break;
        }
        case "movimm": set = [x.dst, I(x.big !== null ? x.imm : x.sz === 4 ? x.imm >>> 0 : x.imm, x.big)]; sink?.num(set[1], x, "mov"); break;
        case "movrr": if (x.sz >= 4) { set = [x.dst, r[x.src]]; if (x.sz === 8) def = st.d[x.src]; } break;
        case "load": {
          const e = ea(st, x.mem);
          if (e.va !== undefined && !x.mem.seg) { if (x.mem.va !== null) sink?.ref(e.va, x, x.sz); set = [x.dst, load(e.va, x.sz)]; }
          else set = [x.dst, { t: "m", v: e.key, o: e.off, n: x.sz }];
          break;
        }
        case "store": {
          const e = ea(st, x.mem), v = r[x.src]; if (x.mem.va !== null) sink?.ref(e.va, x);
          if (x.mem.b === 4 && x.mem.x < 0 && x.mem.d === 0) st.top = x.sz === 8 ? v : null;
          if (sink && e.key) sink.store(e, x.sz, v, x);
          break;
        }
        case "storeimm": { const e = ea(st, x.mem); if (x.mem.b === 4 && x.mem.x < 0 && x.mem.d === 0) st.top = x.sz === 8 ? I(x.imm) : null; if (x.mem.va !== null) sink?.ref(e.va, x); if (sink) { const v = I(x.imm); if (e.key) sink.store(e, x.sz, v, x); sink.num(v, x, "store"); } break; }
        case "alu": {
          if (x.f === "xor" && x.r2 === x.reg && x.dir !== "imm" && !x.mem) { set = [x.reg, I(0)]; break; }
          const m = x.mem ? ea(st, x.mem) : null;
          if (x.mem?.va) sink?.ref(x.mem.va, x);
          if (sink && x.f === "cmp" && x.dir === "imm") sink.num(I(x.imm), x, "cmp");
          if (sink && (x.f === "cmp" || x.f === "xor" || x.f === "sub")) {
            // equality tests: memory (or a register loaded from memory) against a constant
            let mem = null, val = null;
            if (x.dir === "imm") { val = I(x.imm); mem = m?.key ? { t: "m", v: m.key, o: m.off, n: x.sz } : x.r2 >= 0 && r[x.r2]?.t === "m" ? r[x.r2] : null; }
            else { const a = r[x.reg], b = m?.key ? { t: "m", v: m.key, o: m.off, n: x.sz } : m ? load(m.va, x.sz) : r[x.r2]; if (a?.t === "m") { mem = a; val = b; } else { mem = b?.t === "m" ? b : null; val = a; } }
            if (mem && val?.t === "i") sink.chunk("cmp", mem.v, mem.o, leBytes(val, mem.n), x, st);
          }
          if (x.wr.length === 1 && x.dir === "imm" && (x.f === "add" || x.f === "sub") && x.r2 >= 0 && r[x.r2]?.t === "a") set = [x.r2, A(r[x.r2].v + (x.f === "add" ? x.imm : -x.imm))];
          // constants the compiler builds in two steps (movabs + add)
          if (x.wr.length === 1 && x.dir === "imm" && (x.f === "add" || x.f === "sub") && x.r2 >= 0 && r[x.r2]?.t === "i" && (r[x.r2].g !== null || Number.isInteger(r[x.r2].v))) { const u = r[x.r2], g = BigInt.asUintN(x.sz * 8, (u.g ?? BigInt(u.v)) + (x.f === "add" ? 1n : -1n) * BigInt(x.imm)); set = [x.r2, I(Number(g), g)]; }
          break;
        }
        case "cmov": {
          const y = x.mem ? (() => { const e = ea(st, x.mem); return e.va !== undefined ? load(e.va, x.sz) : null; })() : r[x.src]; const o = r[x.dst];
          if ((y || o) && y?.t !== "sel" && o?.t !== "sel") set = [x.dst, same(y, o) ? y : { t: "sel", cc: x.cc, x: o, y, v: x.cc }];
          break;
        }
        case "xload": {
          const e = ea(st, x.mem);
          if (e.va !== undefined && !x.mem.seg) { sink?.ref(e.va, x, x.sz); st.x[x.reg] = { t: "c", v: e.va, n: x.sz }; } else st.x[x.reg] = { t: "m", v: e.key, o: e.off, n: x.sz };
          return;
        }
        case "xfromg": { const v = r[x.r2]; st.x[x.reg] = v?.t === "m" ? { ...v, n: Math.min(v.n, x.sz) } : v?.t === "i" ? { t: "b", v: leBytes(v, x.sz).toString("latin1"), n: x.sz } : null; return; }
        case "xpair": { // a 16-byte constant put together from two 8-byte ones
          const a = st.x[x.reg], b = x.mem ? null : st.x[x.r2]; const lo = a?.n >= 8 ? xbytes(a) : null, hi = b?.n >= 8 ? xbytes(b) : null;
          st.x[x.reg] = lo && hi ? { t: "b", v: lo.toString("latin1", 0, 8) + hi.toString("latin1", 0, 8), n: 16 } : null; return;
        }
        case "xmov": st.x[x.reg] = st.x[x.r2]; return;
        case "xcmp": {
          const a = st.x[x.reg], b = x.mem ? (() => { const e = ea(st, x.mem); return e.va !== undefined ? { t: "c", v: e.va, n: 16 } : { t: "m", v: e.key, o: e.off, n: 16 }; })() : st.x[x.r2];
          const m = a?.t === "m" ? a : b?.t === "m" ? b : null, c = [a, b].find(z => z?.t === "c" || z?.t === "b");
          if (sink && m && c) sink.chunk("cmp", m.v, m.o, xbytes(c).subarray(0, Math.min(m.n, c.n)), x, st);
          st.x[x.reg] = null; return;
        }
        case "xstore": { const e = ea(st, x.mem), v = st.x[x.reg]; if (sink && e.key && (v?.t === "b" || v?.t === "c" && isRo(v.v))) sink.chunk("store", e.key, e.off, xbytes(v).subarray(0, Math.min(x.sz, v.n)), x); else if (sink && e.key) sink.chunk("store", e.key, e.off, null, x); return; }
        case "xother": case "vec": if (x.fp && x.mem?.va) sink?.fnum(x.mem.va, x); else if (x.mem?.va) sink?.ref(x.mem.va, x); st.x[x.reg] = null; break;
        case "call": case "icall": case "jmp": case "ijmp": {
          const out = x.k === "jmp" ? !at.has(x.to) : x.k === "ijmp" ? !x.tab : true;
          if (out) {
            let to = null;
            if (x.to !== null) to = A(x.to); else if (x.mem) { const e = ea(st, x.mem); if (e.va !== undefined) to = load(e.va, 8); } else to = r[x.r2];
            sink?.call(st, x, to?.t === "a" || to?.t === "ext" ? to : null);
          }
          if (x.k === "call" || x.k === "icall") { for (const g of CLOBBER) { r[g] = null; st.d[g] = x.a * 16 + g; } st.x.fill(null); st.top = null; }
          return;
        }
        case "push": { const v = x.imm !== null ? I(x.imm) : x.src !== undefined ? r[x.src] : null; r[4] = null; st.d[4] = x.a * 16 + 4; st.top = v; return; }
        case "ret": sink?.ret(st, x); return;
        default: if (x.mem?.va && x.k !== "ud") sink?.ref(x.mem.va, x);
      }
      for (const g of x.wr) { r[g] = null; st.d[g] = x.a * 16 + g; if (g === 4) st.top = null; }
      if (set) { r[set[0]] = set[1]; if (def !== undefined) st.d[set[0]] = def; }
    }
    // what a branch proves: on the equal edge of `cmp reg, imm` the register is
    // the immediate; on a switch edge taken by one index the scrutinee is it
    const facts = blocks.map(b => {
      const x = ins[b.e - 1], f = [];
      if (x.k === "jcc" && (x.cc === 4 || x.cc === 5)) {
        for (let j = b.e - 2; j >= b.s; j--) {
          const y = ins[j];
          if (y.k === "alu" && y.f === "cmp" && y.dir === "imm" && y.r2 >= 0 && y.sz >= 4) { if (!ins.slice(j + 1, b.e - 1).some(z => z.wr.includes(y.r2))) { const t = x.cc === 4 ? at.get(x.to) : b.e; const o = x.cc === 4 ? b.e : at.get(x.to); if (t !== undefined && t !== o) f.push([t, y.r2, y.imm]); } break; }
          if (!["movrr", "movimm", "lea", "load", "store", "storeimm", "xload", "xstore", "xmov"].includes(y.k)) break;
        }
      } else if (x.k === "ijmp" && x.tab) {
        const { to, idx, x: reg } = x.tab, a = adjust(idx, reg), jmp = b.e - 1;
        const count = new Map(); to.forEach(v => count.set(v, (count.get(v) ?? 0) + 1));
        const regs = [[reg, 0]]; if (a) for (let j = idx - 1; j >= Math.max(0, idx - 8); j--) { const y = ins[j]; if (y.k === "lea" && y.dst === reg && y.mem.b >= 0) { regs.push([y.mem.b, a]); break; } }
        for (const [g, k] of regs) if (!ins.slice(k ? Math.max(b.s, idx - 8) : idx, jmp).some(z => z.wr.includes(g) && !(k && z.k === "lea" && z.dst === g))) to.forEach((v, i) => { if (count.get(v) === 1) f.push([at.get(v), g, i + k]); });
      }
      return f;
    });
    const refine = (b, t, s) => { const f = facts[b.n].filter(q => q[0] === t.s); if (!f.length) return s; const c = clone(s); for (const [, g, v] of f) c.r[g] = { ...I(v), proved: true }; return c; };
    const merge = (b, s) => {
      if (!b.in) { b.in = clone(s); return true; }
      let ch = false; const t = b.in;
      for (let g = 0; g < 16; g++) {
        const mark = -100 - b.n * 16 - g;
        if (t.r[g] && !same(t.r[g], s.r[g])) { t.r[g] = null; ch = true; }
        if (t.d[g] !== s.d[g] && t.d[g] !== mark) { t.d[g] = mark; ch = true; }
        if (t.x[g] && !same(t.x[g], s.x[g])) { t.x[g] = null; ch = true; }
      }
      if (t.top && !same(t.top, s.top)) { t.top = null; ch = true; }
      return ch;
    };
    const run = (roots) => { const q = roots; for (const b of q) if (!b.in) b.in = mkState(); while (q.length) { const b = q.pop(); const s = clone(b.in); for (let j = b.s; j < b.e; j++) step(s, ins[j], null); b.out = s; for (const t of b.succ) if (merge(t, refine(b, t, s))) q.push(t); } };
    run([blocks[0]]);
    for (const b of blocks) if (b.in) b.live = true;
    let stray = 0;
    for (const b of blocks) if (!b.live && pads.has(ins[b.s].a)) { if (!b.in) run([b]); }
    for (const b of blocks) if (!b.in) { if (ins.slice(b.s, b.e).some(x => x.k !== "other" && x.k !== "int3" && x.k !== "ud")) { stray++; b.stray = true; } run([b]); }

    // --- events --------------------------------------------------------------
    const ev = [];
    const resolved = new Set(), refs = new Map(), walked = new Set();
    let sinkBlock = null;
    const addStr = (s, how, a, va) => { ev.push({ a, t: "str", s, how, va, cold: !sinkBlock?.live && !sinkBlock?.stray }); if (va !== undefined) resolved.add(va); };
    const seen = new Set(); const once = (k) => !seen.has(k) && (seen.add(k), true);
    const pair = (p, l, how, a, only) => {
      if (!p || !l) return;
      if (p.t === "sel" && (l.t === "sel" || l.t === "i")) {
        if (l.t === "i") { pair(p.x, l, how, a, only); pair(p.y, l, how, a, only); }
        else if (l.cc === p.cc) { pair(p.x, l.x, how, a, only); pair(p.y, l.y, how, a, only); }
        else if ((l.cc ^ 1) === p.cc) { pair(p.x, l.y, how, a, only); pair(p.y, l.x, how, a, only); }
        return;
      }
      if (p.t !== "a" || l.t !== "i" || !(l.v > 0)) return;
      if (only && !only.has(p.v)) return;
      // the same encoding stored into a struct, where no callee tells: the odd
      // "length" runs over the start of another constant exactly at the half
      if (how === "store" && isRo(p.v) && l.v & 1 && l.v > 32 && anchorSet.has(p.v + (l.v >> 1)) && !anchorSet.has(p.v + l.v)) { const s = str(p.v, l.v >> 1); if (s !== null) { if (once("f" + p.v)) addStr(s, "static", a, p.v); return; } }
      if (isRo(p.v)) { const s = str(p.v, l.v); if (s !== null && once(p.v + ":" + l.v)) addStr(s, how, a, p.v); }
      else if (isRel(p.v) && l.v < 4096 && p.v + l.v * 16 <= endOf(p.v) + 0) {
        // a slice of (ptr, len) pairs
        let ok = true; for (let i = 0; i < l.v && ok; i++) { const q = elf.ptrAt(p.v + i * 16)?.a; ok = q !== undefined && isRo(q) && !elf.ptrAt(p.v + i * 16 + 8) && str(q, elf.u64(p.v + i * 16 + 8)) !== null; }
        if (ok && once("s" + p.v)) { walked.add(p.v); for (let i = 0; i < l.v; i++) addStr(str(elf.ptrAt(p.v + i * 16).a, elf.u64(p.v + i * 16 + 8)), "table", a); }
      }
    };
    const fmtPair = (p, l, a, only, sure) => {
      if (p?.t === "sel") { if (!l || l.t !== "i") { fmtPair(p.x, l, a, only, sure); fmtPair(p.y, l, a, only, sure); } return; }
      if (!p || p.t !== "a" || !isRo(p.v) || only && !only.has(p.v)) return;
      if (l?.t === "i") { if (l.v & 1) { const s = str(p.v, l.v >> 1); if (s !== null && once("f" + p.v)) addStr(s, "static", a, p.v); } return; }
      // outside the known formatting entry points a template must come with an
      // argument array: on the stack, or promoted to constant data
      if (!sure && !(l?.t === "s" || l?.t === "a" && isRel(l.v))) return;
      const t = template(p.v); if (t && (sure || t.lit > 0) && once("f" + p.v)) addStr(t.s, "fmt", a, p.v);
    };
    const makeSink = (only = null) => {
      return {
        // half-written pairs: a half leaves the map when it is paired, when it
        // is overwritten by something unknown, and at every call
        mem: new Map(),
        ref(va, x, sz) { if (only) return; ref(va, x, sz); },
        num(v, x, ctx) { if (!only && ctx !== "mov") number(v.v, x, ctx); else if (!only && x.dst !== undefined && (ARGS.includes(x.dst) || x.sz === 8)) number(v.v, x, "arg"); },
        fnum(va, x) { if (only || !isRo(va)) return; const o = elf.off(va); const v = x.fp === 8 ? elf.buf.readDoubleLE(o) : elf.buf.readFloatLE(o); if (Number.isFinite(v)) number(v, x, "float"); },
        store(e, sz, v, x) {
          const { mem } = this, at0 = e.key + "|" + e.off;
          if (sz === 8 && v && (v.t === "a" || v.t === "i" || v.t === "sel")) {
            const hiK = e.key + "|" + (e.off + 8), loK = e.key + "|" + (e.off - 8), hi = mem.get(hiK), lo = mem.get(loK);
            const ptr = (q) => q && (q.t === "a" || q.t === "sel" && [q.x, q.y].some(z => z?.t === "a")), len = (q) => q && (q.t === "i" || q.t === "sel" && [q.x, q.y].some(z => z?.t === "i"));
            mem.delete(at0);
            if (ptr(v) && len(hi)) { pair(v, hi, "store", x.a, only); mem.delete(hiK); }
            else if (len(v) && ptr(lo)) { pair(lo, v, "store", x.a, only); mem.delete(loK); }
            else mem.set(at0, v);
          } else mem.delete(at0);
          if (v?.t === "i") this.chunk("store", e.key, e.off, leBytes(v, sz), x); else this.chunk("store", e.key, e.off, null, x);
        },
        chunk(op, key, off, b, x, st) { if (!only) chunks.push({ op, key, off, b, x, bl: sinkBlock, len: st ? st.r.filter(v => v?.proved).map(v => v.v) : [] }); },
        call(st, x, to) {
          this.mem.clear();
          const nm = to ? (to.t === "ext" ? to.v : inS(PLT, to.v) ? pltName(to.v) : calleeName(to.v)) : null;
          if (/^(memcpy|memmove|bcmp|memcmp)$/.test(nm ?? "")) { if (nm[0] === "b" || nm === "memcmp") pair(st.r[7], st.r[2], "arg", x.a, only); pair(st.r[6], st.r[2], "arg", x.a, only); const s = st.r[6], n = st.r[2]; if (!only && s?.t === "a" && isRel(s.v) && n?.t === "i") table(s.v, Math.min(s.v + n.v, elf.sectionAt(s.v).addr + elf.sectionAt(s.v).size), x); }
          else {
            const isFmt = nm && FMT.test(nm);
            for (let i = 0; i < 6; i++) {
              const p = st.r[ARGS[i]], l = i === 5 ? st.top : st.r[ARGS[i + 1]]; if (!p || p.t !== "a" && p.t !== "sel") continue;
              if (isFmt) { fmtPair(p, l, x.a, only, true); continue; }
              if (l && (l.t === "i" || l.t === "sel")) pair(p, l, "arg", x.a, only); else fmtPair(p, l, x.a, only, false);
            }
          }
          if (!only) ev.push({ a: x.a, t: "call", to: to ? (to.t === "ext" ? { ext: to.v } : nm && inS(PLT, to.v) ? { ext: nm } : { va: to.v }) : null, tail: x.k === "jmp" || x.k === "ijmp", cold: !sinkBlock.live && !sinkBlock.stray });
        },
        ret(st, x) { pair(st.r[0], st.r[2], "ret", x.a, only); },
      };
    };
    const table = (va, stop, x) => {
      if (walked.has(va)) return; walked.add(va);
      const o = walk(va, stop, { strs: [], fns: [] });
      for (const s of o.strs) if (once("t" + s.va + ":" + s.s.length)) addStr(s.s, "table", x.a);
      for (const f of o.fns) if (once("r" + f)) ev.push({ a: x.a, t: "ref", va: f, how: "table", cold: !sinkBlock?.live });
    };
    const pendingTables = [];
    function ref(va, x) {
      const cold = !sinkBlock.live && !sinkBlock.stray;
      if (isText(va)) { if (funcs.has(va) && va !== start && once("r" + va)) ev.push({ a: x.a, t: "ref", va, how: "ptr", cold }); return; }
      if (isRo(va)) { if (x.k === "lea" && !refs.has(va)) refs.set(va, x); return; }
      if (inS(GOT, va)) { const p = elf.ptrAt(va); if (p?.a !== undefined) { if (isText(p.a)) { if (x.k === "load" && funcs.has(p.a) && once("r" + p.a)) ev.push({ a: x.a, t: "ref", va: p.a, how: "ptr", cold }); } else if (!isRo(p.a)) ref(p.a, x); } return; }
      const ob = objectAt(va); if (ob) { if (once("o" + ob.addr)) ev.push({ a: x.a, t: "static", va: ob.addr, name: ob.name, cold }); return; }
      if (isRel(va)) {
        const l = location(va); if (l) { ev.push({ a: x.a, t: "loc", ...l, cold }); return; }
        const v = vtable(va); if (v) { if (once("v" + va)) for (const f of v.methods) if (once("r" + f)) ev.push({ a: x.a, t: "ref", va: f, how: "vtable", cold }); return; }
        pendingTables.push([va, x, sinkBlock]);
      }
    }
    const number = (v, x, ctx) => { if (Number.isFinite(v) && v !== 0) ev.push({ a: x.a, t: "num", v, ctx, cold: !sinkBlock.live && !sinkBlock.stray }); };
    let chunks = [];
    for (const b of blocks) { sinkBlock = b; const s = clone(b.in), k = makeSink(); for (let j = b.s; j < b.e; j++) step(s, ins[j], k); b.out = s; }

    // pointers whose length is set on one path and used after a join: follow
    // each path forward with its own state
    const open = () => new Set([...refs.keys()].filter(v => !resolved.has(v)));
    let todo = open();
    if (todo.size) for (const b of blocks) {
      const carry = b.out.r.some(v => v && (v.t === "a" && todo.has(v.v) || v.t === "sel")); if (!carry) continue;
      let budget = 60; const go = (blk, st, depth, k) => { const held = k.mem; for (const t of blk.succ) { if (budget-- <= 0) return; k.mem = new Map(held); const s = clone(refine(blk, t, st)); sinkBlock = t; for (let j = t.s; j < t.e; j++) step(s, ins[j], k); if (depth < 6 && s.r.some(v => v && (v.t === "a" && todo.has(v.v) || v.t === "sel"))) go(t, s, depth + 1, k); } };
      // the stores of the block itself may hold half of a pair
      const k = makeSink(todo); const s = clone(b.in); sinkBlock = b; for (let j = b.s; j < b.e; j++) step(s, ins[j], k); go(b, s, 0, k);
    }
    // lookup tables: pointers in one table, lengths in another, same index register
    for (const l of lookups) {
      sinkBlock = blocks.find(b => b.s <= l.idx && l.idx < b.e);
      const c = lens.filter(z => z.x === l.x && Math.abs(z.idx - l.idx) <= 12 && isRo(z.T)).sort((a, b) => Math.abs(a.idx - l.idx) - Math.abs(b.idx - l.idx));
      for (const z of c) {
        const got = []; let bad = false; for (let i = 0; i < l.ptrs.length; i++) { if (l.ptrs[i] === null) continue; const o = elf.off(z.T + i * z.w); const n = z.w === 8 ? Number(elf.buf.readBigUInt64LE(o)) : z.w === 4 ? elf.buf.readUInt32LE(o) : z.w === 2 ? elf.buf.readUInt16LE(o) : elf.buf[o]; const s = str(l.ptrs[i], n); if (s === null) { bad = true; break; } got.push([l.ptrs[i], s]); }
        if (!bad && got.length) { for (const [p, s] of got) if (once(p + ":" + s.length)) addStr(s, "lookup", ins[l.idx].a, p); break; }
      }
    }
    for (const [va, x, b] of pendingTables) { sinkBlock = b; table(va, endOf(va), x); }

    // strings written as immediates: runs of adjacent chunks at one base
    inlineStrings();
    function inlineStrings() {
      const near = (c, L) => { // a constant equal to the length close before (or, for stores, also after)
        const j = at.get(c.x.a); if (c.bl.hint.has(L) || c.len.includes(L)) return true;
        // a comparison is guarded by the last length test before it; an earlier one belongs to another string
        if (c.op === "cmp") { for (let i = j - 1; i >= Math.max(0, j - 40); i--) { const y = ins[i]; if (y.k === "alu" && y.f === "cmp" && y.dir === "imm" && y.sz === 8 && y.imm > 1 && y.imm < 4096) return y.imm === L; } return false; }
        for (let i = Math.max(0, j - 40); i < Math.min(ins.length, j + 25); i++) { const y = ins[i]; if (y.imm === L && (y.k === "alu" && y.f === "cmp" && y.sz === 8 || y.k === "movimm" || y.k === "storeimm")) return true; }
        return false;
      };
      const flush = (grp) => {
        if (!grp.length) return; const op = grp[0].op, cs = grp.slice().sort((a, b) => a.off - b.off);
        for (let i = 0; i < cs.length;) {
          if (!cs[i].b) { i++; continue; }
          let lo = cs[i].off, bytes = [...cs[i].b], first = cs[i], j = i + 1;
          for (; j < cs.length; j++) { const c = cs[j]; if (!c.b || c.off > lo + bytes.length) break; let ok = true; for (let q = 0; q < c.b.length; q++) { const p = c.off - lo + q; if (p < bytes.length) { if (bytes[p] !== c.b[q]) ok = false; } } if (!ok) break; for (let q = 0; q < c.b.length; q++) { const p = c.off - lo + q; if (p >= bytes.length) bytes.push(c.b[q]); } }
          i = j;
          if (op === "store" && bytes.length > 4 && bytes.at(-1) === 0 && bytes.at(-2)) bytes.pop(); // a C string built in place
          const s = text(Buffer.from(bytes)); if (s === null || bytes.length < 2) continue;
          if (op === "cmp" && bytes.length >= 8 && bytes.every(c => c === bytes[0])) continue; // one byte repeated: a vectorised search for a character
          const sure = near(first, bytes.length) && (lo === 0 || op === "store" && first.x.mem.b === 4); // into a heap buffer, a string starts at offset 0
          if (!/^[\x20-\x7e\n\t\u00a0-\uffff]+$/.test(s) || !sure && (bytes.length < 4 || !/[A-Za-z_]{3}/.test(s)) || !/[!-~]/.test(s)) continue;
          if (/uespemos|modnarod|arenegyl|setybdet/.test(s)) continue; // the initial state of SipHash
          if (once("i" + first.x.a)) { sinkBlock = first.bl; addStr(s, sure ? "inline" : lo === 0 ? "inline?" : "part?", first.x.a); }
        }
      };
      // comparisons of one string follow each other; stores into one buffer can
      // have stores to other places between them
      let cmp = [], stores = new Map(), bl = null;
      const all = () => { flush(cmp); cmp = []; for (const g of stores.values()) flush(g); stores = new Map(); };
      for (const c of chunks) {
        if (c.bl !== bl) { all(); bl = c.bl; }
        if (c.op === "cmp") { if (cmp.length && (cmp[0].key !== c.key || cmp.some(q => q.off === c.off))) { flush(cmp); cmp = []; } cmp.push(c); continue; }
        const g = stores.get(c.key); if (g?.some(q => q.off === c.off)) { flush(g); stores.set(c.key, [c]); } else if (g) g.push(c); else stores.set(c.key, [c]);
      }
      all();
    }
    // pointers that never met a length
    const guesses = [];
    for (const [va, x] of refs) if (!resolved.has(va) && !starts.has(va) && !lens.some(z => z.T === va)) {
      const o = elf.off(va), b = elf.buf.subarray(o, o + 64); let n = 0; while (n < 64 && (b[n] >= 0x20 && b[n] < 0x7f || b[n] === 10)) n++;
      const t = template(va); if (t && t.lit > 2) guesses.push({ a: x.a, va, s: t.s, tmpl: true }); else if (n >= 4) guesses.push({ a: x.a, va, s: b.toString("latin1", 0, n) });
    }
    ev.sort((a, b) => a.a - b.a);
    return { ins, at, blocks, ev, guesses, look: lookups, stats: { insns: ins.length, badJumps, stray, tables: tables.length } };
  }
  return { elf, analyse, funcs, objects, objectAt, template, location, vtable, walk, str, isRo, isRel, isText, inS, sections: { T, RO, RR, DA, BS, GOT, PLT }, endOf, pads };
}
