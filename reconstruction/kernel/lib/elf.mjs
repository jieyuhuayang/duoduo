// Minimal reader for the ELF64 little-endian x86-64 executable the kernel
// package ships: sections, symbols, relocations, and byte access by virtual
// address. Everything the analyser says about data goes through `ptrAt`, which
// answers from the relocation table, never by looking at a number that happens
// to resemble an address.
import fs from "node:fs";
import crypto from "node:crypto";

export function openElf(file) {
  const buf = fs.readFileSync(file);
  if (buf.readUInt32BE(0) !== 0x7f454c46 || buf[4] !== 2 || buf[5] !== 1) throw new Error(`${file}: not a little-endian ELF64`);
  if (buf.readUInt16LE(18) !== 62) throw new Error(`${file}: machine ${buf.readUInt16LE(18)}, only x86-64 (62) is supported`);
  const u64 = (o) => Number(buf.readBigUInt64LE(o));
  const shoff = u64(40), shentsize = buf.readUInt16LE(58), shnum = buf.readUInt16LE(60), shstrndx = buf.readUInt16LE(62);
  const sections = [];
  for (let i = 0; i < shnum; i++) {
    const o = shoff + i * shentsize;
    sections.push({ nameOff: buf.readUInt32LE(o), type: buf.readUInt32LE(o + 4), flags: u64(o + 8), addr: u64(o + 16), off: u64(o + 24), size: u64(o + 32), link: buf.readUInt32LE(o + 40), entsize: u64(o + 56) });
  }
  const cstr = (o) => buf.toString("latin1", o, buf.indexOf(0, o));
  for (const s of sections) s.name = cstr(sections[shstrndx].off + s.nameOff);
  const byName = Object.fromEntries(sections.map(s => [s.name, s]));
  const loaded = sections.filter(s => s.addr && s.type !== 0 && !(s.flags & 0x400)).sort((a, b) => a.addr - b.addr);
  const sectionAt = (va) => {
    let lo = 0, hi = loaded.length - 1;
    while (lo <= hi) { const m = (lo + hi) >> 1, s = loaded[m]; if (va < s.addr) hi = m - 1; else if (va >= s.addr + s.size) lo = m + 1; else return s; }
    return null;
  };
  // file offset of a virtual address, or -1 (outside, or in .bss)
  const off = (va) => { const s = sectionAt(va); return s && s.type !== 8 ? va - s.addr + s.off : -1; };

  const symbols = [];
  const readSyms = (tab) => {
    if (!tab) return [];
    const str = sections[tab.link].off, out = [];
    for (let o = tab.off; o < tab.off + tab.size; o += 24) {
      out.push({ name: cstr(str + buf.readUInt32LE(o)), type: buf[o + 4] & 15, shndx: buf.readUInt16LE(o + 6), addr: u64(o + 8), size: u64(o + 16) });
    }
    return out;
  };
  for (const s of readSyms(byName[".symtab"])) if (s.shndx !== 0 && s.type <= 2 && s.name) symbols.push(s);
  const dynsyms = readSyms(byName[".dynsym"]);

  // relocations: address -> { a: addend } (RELATIVE) | { s: imported symbol }
  const reloc = new Map();
  for (const n of [".rela.dyn", ".rela.plt"]) {
    const s = byName[n]; if (!s) continue;
    for (let o = s.off; o < s.off + s.size; o += 24) {
      const at = u64(o), type = buf.readUInt32LE(o + 8), sym = buf.readUInt32LE(o + 12), add = Number(buf.readBigInt64LE(o + 16));
      if (type === 8) reloc.set(at, { a: add });
      else if (sym) { const d = dynsyms[sym]; reloc.set(at, d.shndx && d.addr ? { a: d.addr + add } : { s: d.name }); }
    }
  }
  const note = byName[".note.gnu.build-id"];
  let comment = [];
  if (byName[".comment"]) comment = buf.toString("latin1", byName[".comment"].off, byName[".comment"].off + byName[".comment"].size).split("\0").filter(Boolean);
  return {
    file, buf, sections, byName, sectionAt, off, symbols, reloc, comment,
    sha256: crypto.createHash("sha256").update(buf).digest("hex"),
    buildId: note ? buf.toString("hex", note.off + 16, note.off + note.size) : null,
    ptrAt: (va) => reloc.get(va) ?? null,
    u32: (va) => { const o = off(va); return o < 0 ? null : buf.readUInt32LE(o); },
    i32: (va) => { const o = off(va); return o < 0 ? null : buf.readInt32LE(o); },
    u64: (va) => { const o = off(va); return o < 0 ? null : u64(o); },
    bytes: (va, n) => { const o = off(va), s = sectionAt(va); return o < 0 || va + n > s.addr + s.size ? null : buf.subarray(o, o + n); },
  };
}

// Landing pads: code the unwinder jumps to, per .eh_frame -> LSDA call-site
// table. Without them a block nothing branches to could be cleanup code or the
// target of a jump table the analyser failed to read; with them the two are
// told apart. -> Set of addresses
export function landingPads(elf) {
  const { buf } = elf, pads = new Set(), eh = elf.byName[".eh_frame"];
  if (!eh) return pads;
  let p;
  const uleb = () => { let r = 0, s = 1, b; do { b = buf[p++]; r += (b & 127) * s; s *= 128; } while (b & 128); return r; };
  const sleb = () => { let r = 0, s = 1, b; do { b = buf[p++]; r += (b & 127) * s; s *= 128; } while (b & 128); return b & 64 ? r - s : r; };
  // DW_EH_PE value; `va` is the virtual address of the field itself
  const enc = (e, va) => {
    if (e === 0xff) return null;
    let v;
    switch (e & 15) { case 0: v = Number(buf.readBigUInt64LE(p)); p += 8; break; case 1: v = uleb(); break; case 2: v = buf.readUInt16LE(p); p += 2; break;
      case 3: v = buf.readUInt32LE(p); p += 4; break; case 9: v = sleb(); break; case 10: v = buf.readInt16LE(p); p += 2; break;
      case 11: v = buf.readInt32LE(p); p += 4; break; case 12: v = Number(buf.readBigInt64LE(p)); p += 8; break; default: throw new Error("eh encoding " + e); }
    if (v !== 0 && (e & 0x70) === 0x10) v += va;
    return v;
  };
  const va = (o) => o - eh.off + eh.addr, cies = new Map();
  const cie = (o) => {
    if (cies.has(o)) return cies.get(o);
    const save = p; p = o + 8; p++;
    const end = buf.indexOf(0, p), aug = buf.toString("latin1", p, end); p = end + 1;
    uleb(); sleb(); uleb();
    const c = { aug, L: 0xff, R: 0 };
    if (aug[0] === "z") { uleb(); for (const ch of aug.slice(1)) { if (ch === "L") c.L = buf[p++]; else if (ch === "R") c.R = buf[p++]; else if (ch === "P") { const e = buf[p++]; enc(e, va(p)); } } }
    cies.set(o, c); p = save; return c;
  };
  for (let o = eh.off; o < eh.off + eh.size;) {
    const len = buf.readUInt32LE(o); if (!len) break;
    const next = o + 4 + len, id = buf.readUInt32LE(o + 4);
    if (id) {
      const c = cie(o + 4 - id); p = o + 8;
      const start = enc(c.R, va(p)); enc(c.R & 15, 0);
      if (c.aug[0] === "z") {
        uleb();
        const lsda = c.L === 0xff ? null : enc(c.L, va(p));
        if (lsda) {
          p = elf.off(lsda);
          const lpe = buf[p++], base = lpe === 0xff ? start : enc(lpe, lsda + 1);
          const tte = buf[p++]; if (tte !== 0xff) uleb();
          const cse = buf[p++], tl = uleb(), stop = p + tl;
          while (p < stop) { enc(cse, 0); enc(cse, 0); const lp = enc(cse, 0); uleb(); if (lp) pads.add(base + lp); }
        }
      }
    }
    o = next;
  }
  return pads;
}
