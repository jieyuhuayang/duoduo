// x86-64 instruction decoder for evidence extraction. It returns the length of
// every instruction (checked against objdump over the whole .text by
// selftest.mjs) and enough operands to follow constants: moves, lea, compares,
// branches, calls, SSE loads/stores/compares. Everything else is `other`, with
// the general registers it may write listed so that the analyser forgets them.
// It is not a disassembler: card.mjs --body prints objdump's text.
//
// insn: { a: address, n: length, k: kind, sz: operand bytes,
//         reg: register field, r2: register operand of ModRM (or -1),
//         mem: null | { b: base|-1, x: index|-1, s: scale, d: disp, va: absolute|null, seg },
//         imm: number|null, big: BigInt|null, to: branch target, cc, wr: [gprs written] }
const M = 1, IB = 2, IZ = 4, JB = 8, JZ = 16, IW = 32, IV = 64, MO = 128;
const one = new Uint8Array(256), two = new Uint8Array(256);
for (let o = 0; o < 0x40; o++) { const l = o & 7; if (l < 4) one[o] = M; else if (l === 4) one[o] = IB; else if (l === 5) one[o] = IZ; }
one[0x63] = M; one[0x68] = IZ; one[0x69] = M | IZ; one[0x6a] = IB; one[0x6b] = M | IB;
for (let o = 0x70; o < 0x80; o++) one[o] = JB;
one[0x80] = M | IB; one[0x81] = M | IZ; one[0x83] = M | IB;
for (let o = 0x84; o < 0x90; o++) one[o] = M;
for (let o = 0xa0; o < 0xa4; o++) one[o] = MO;
one[0xa8] = IB; one[0xa9] = IZ;
for (let o = 0xb0; o < 0xb8; o++) one[o] = IB;
for (let o = 0xb8; o < 0xc0; o++) one[o] = IV;
one[0xc0] = one[0xc1] = M | IB; one[0xc2] = IW; one[0xc6] = M | IB; one[0xc7] = M | IZ; one[0xc8] = IW | IB; one[0xca] = IW; one[0xcd] = IB;
for (let o = 0xd0; o < 0xd4; o++) one[o] = M;
for (let o = 0xd8; o < 0xe0; o++) one[o] = M;
for (let o = 0xe0; o < 0xe4; o++) one[o] = JB;
for (let o = 0xe4; o < 0xe8; o++) one[o] = IB;
one[0xe8] = one[0xe9] = JZ; one[0xeb] = JB; one[0xf6] = one[0xf7] = one[0xfe] = one[0xff] = M;

two.fill(M);
for (const o of [5, 6, 7, 8, 9, 0xb, 0xe, 0x30, 0x31, 0x32, 0x33, 0x34, 0x35, 0x37, 0x77, 0xa0, 0xa1, 0xa2, 0xa8, 0xa9, 0xaa]) two[o] = 0;
for (let o = 0x70; o < 0x74; o++) two[o] = M | IB;
for (let o = 0x80; o < 0x90; o++) two[o] = JZ;
for (let o = 0xc8; o < 0xd0; o++) two[o] = 0;
for (const o of [0xa4, 0xac, 0xba, 0xc2, 0xc4, 0xc5, 0xc6]) two[o] = M | IB;

const ALU = ["add", "or", "adc", "sbb", "and", "sub", "xor", "cmp"];
const NONE = [];

export function decode(buf, o, va) {
  const start = o;
  let p66 = false, rep = 0, seg = 0, rex = 0, b;
  for (;; o++) {
    b = buf[o];
    if (b === 0x66) p66 = true;
    else if (b === 0xf2 || b === 0xf3) rep = b;
    else if (b === 0x64 || b === 0x65) seg = b;
    else if (b === 0x2e || b === 0x36 || b === 0x3e || b === 0x26 || b === 0xf0) ;
    else break;
  }
  if ((b & 0xf0) === 0x40) { rex = b; b = buf[++o]; }
  let map = 0, fl, vex = false, w = (rex >> 3) & 1, R = (rex & 4) << 1, X = (rex & 2) << 2, B = (rex & 1) << 3, wide = false;
  let op = b;
  if (b === 0x0f) {
    op = buf[++o]; map = 1;
    if (op === 0x38) { op = buf[++o]; map = 2; } else if (op === 0x3a) { op = buf[++o]; map = 3; }
  } else if (b === 0xc5) { vex = true; const v = buf[++o]; R = v & 0x80 ? 0 : 8; p66 = (v & 3) === 1; rep = (v & 3) === 2 ? 0xf3 : (v & 3) === 3 ? 0xf2 : 0; wide = !!(v & 4); map = 1; op = buf[++o]; }
  else if (b === 0xc4) { vex = true; const v = buf[++o], u = buf[++o]; R = v & 0x80 ? 0 : 8; X = v & 0x40 ? 0 : 8; B = v & 0x20 ? 0 : 8; map = v & 31; w = u >> 7; p66 = (u & 3) === 1; rep = (u & 3) === 2 ? 0xf3 : (u & 3) === 3 ? 0xf2 : 0; wide = !!(u & 4); op = buf[++o]; }
  else if (b === 0x62) { vex = true; const v = buf[++o]; o += 2; R = v & 0x80 ? 0 : 8; X = v & 0x40 ? 0 : 8; B = v & 0x20 ? 0 : 8; map = v & 7; op = buf[++o]; }
  o++;
  fl = map === 0 ? one[op] : map === 1 ? two[op] : map === 2 ? M : M | IB;
  let sz = w ? 8 : p66 ? 2 : 4;
  let mod = 3, reg = 0, r2 = -1, mem = null, rawReg = 0;
  if (fl & M) {
    const m = buf[o++]; mod = m >> 6; rawReg = (m >> 3) & 7; reg = rawReg | R; const rm = m & 7;
    if (mod === 3) r2 = rm | B;
    else {
      let base = rm | B, idx = -1, s = 1, d = 0, rip = false;
      if (rm === 4) { const sib = buf[o++]; s = 1 << (sib >> 6); idx = ((sib >> 3) & 7) | X; if (idx === 4) idx = -1; base = (sib & 7) | B; if ((sib & 7) === 5 && mod === 0) { base = -1; d = buf.readInt32LE(o); o += 4; } }
      else if (rm === 5 && mod === 0) { rip = true; base = -1; d = buf.readInt32LE(o); o += 4; }
      if (mod === 1) { d = buf.readInt8(o); o++; } else if (mod === 2) { d = buf.readInt32LE(o); o += 4; }
      mem = { b: base, x: idx, s, d, va: rip ? 0 : null, seg };
    }
    if (map === 0 && (op === 0xf6 || op === 0xf7) && rawReg < 2) fl |= op === 0xf6 ? IB : IZ;
  }
  let imm = null, big = null, to = null;
  if (fl & IW) { imm = buf.readUInt16LE(o); o += 2; }
  if (fl & IB) { imm = buf.readInt8(o); o++; }
  if (fl & IZ) { if (p66 && !w) { imm = buf.readInt16LE(o); o += 2; } else { imm = buf.readInt32LE(o); o += 4; } }
  if (fl & IV) { if (w) { big = buf.readBigUInt64LE(o); imm = Number(big); o += 8; } else if (p66) { imm = buf.readUInt16LE(o); o += 2; } else { imm = buf.readUInt32LE(o); o += 4; } }
  if (fl & MO) o += 8;
  if (fl & JB) { to = buf.readInt8(o); o++; }
  if (fl & JZ) { to = buf.readInt32LE(o); o += 4; }
  const n = o - start, end = va + n;
  if (to !== null) to += end;
  if (mem && mem.va !== null) mem.va = end + mem.d;
  const i = { a: va, n, k: "other", sz, reg, r2, mem, imm, big, to, cc: 0, wr: NONE };
  if (vex) { i.k = "vec"; if (map === 1 && ((op & 0xf0) === 0xd0 || op === 0xc5)) i.wr = [reg]; else if (map > 1) i.wr = r2 >= 0 ? [reg, r2] : [reg]; else if (op === 0x7e || op === 0x50) i.wr = r2 >= 0 ? [reg, r2] : [reg]; return i; }
  const dst = r2 >= 0 ? [r2] : NONE;
  if (map === 0) {
    if (op < 0x40) {
      const f = ALU[op >> 3], l = op & 7; i.k = "alu"; i.f = f;
      if (!(l & 1)) i.sz = 1;
      if (l < 2) { i.dir = "rm"; if (f !== "cmp") i.wr = dst; } else if (l < 4) { i.dir = "reg"; if (f !== "cmp") i.wr = [reg]; } else { i.dir = "imm"; i.r2 = 0; if (f !== "cmp") i.wr = [0]; }
    } else if (op < 0x58) { i.k = "push"; i.src = (op & 7) | B; i.wr = [4]; }
    else if (op < 0x60) { i.k = "pop"; i.wr = [4, (op & 7) | B]; }
    else if (op === 0x63) { i.k = "movsxd"; i.wr = [reg]; }
    else if (op === 0x69 || op === 0x6b) i.wr = [reg];
    else if (op === 0x68 || op === 0x6a) { i.k = "push"; i.wr = [4]; }
    else if (op >= 0x70 && op < 0x80) { i.k = "jcc"; i.cc = op & 15; }
    else if (op === 0x80 || op === 0x81 || op === 0x83) { i.k = "alu"; i.f = ALU[rawReg]; i.dir = "imm"; if (op === 0x80) i.sz = 1; if (i.f !== "cmp") i.wr = dst; }
    else if (op === 0x84 || op === 0x85) { i.k = "test"; if (op === 0x84) i.sz = 1; }
    else if (op === 0x86 || op === 0x87) i.wr = r2 >= 0 ? [reg, r2] : [reg];
    else if (op === 0x88 || op === 0x89) { if (op === 0x88) i.sz = 1; i.k = mem ? "store" : "movrr"; i.src = reg; if (!mem) { i.dst = r2; i.wr = dst; } }
    else if (op === 0x8a || op === 0x8b) { if (op === 0x8a) i.sz = 1; i.k = mem ? "load" : "movrr"; i.dst = reg; i.src = r2; i.wr = [reg]; }
    else if (op === 0x8d) { i.k = "lea"; i.dst = reg; i.wr = [reg]; }
    else if (op === 0x8f) i.wr = r2 >= 0 ? [4, r2] : [4];
    else if (op > 0x90 && op < 0x98) i.wr = [0, (op & 7) | B];
    else if (op === 0x98) i.wr = [0]; else if (op === 0x99) i.wr = [2];
    else if (op >= 0xa4 && op < 0xa8 || op >= 0xaa && op < 0xb0) i.wr = [0, 1, 6, 7];
    else if (op >= 0xb0 && op < 0xb8) i.wr = [((op & 7) | B) & (rex ? 15 : 3)].concat(rex ? [] : [(op & 7) | B]);
    else if (op >= 0xb8 && op < 0xc0) { i.k = "movimm"; i.dst = (op & 7) | B; i.wr = [i.dst]; }
    else if (op === 0xc0 || op === 0xc1 || op >= 0xd0 && op < 0xd4) i.wr = dst;
    else if (op === 0xc3 || op === 0xc2 || op === 0xca || op === 0xcb) i.k = "ret";
    else if (op === 0xc6 || op === 0xc7) { if (op === 0xc6) i.sz = 1; if (mem) i.k = "storeimm"; else { i.k = "movimm"; i.dst = r2; i.wr = dst; if (w) { big = BigInt.asUintN(64, BigInt(imm)); i.big = big; } } }
    else if (op === 0xc9) i.wr = [4, 5];
    else if (op === 0xcc) i.k = "int3";
    else if (op === 0xe8) i.k = "call"; else if (op === 0xe9 || op === 0xeb) i.k = "jmp";
    else if (op >= 0xe0 && op < 0xe4) { i.k = "jcc"; i.wr = [1]; }
    else if (op >= 0xe4 && op < 0xe8 || op === 0xec || op === 0xed) i.wr = [0];
    else if (op === 0xf4) i.k = "ud";
    else if (op === 0xf6 || op === 0xf7) { if (rawReg < 2) i.k = "test"; else if (rawReg < 4) i.wr = dst; else i.wr = [0, 2]; }
    else if (op === 0xfe) i.wr = dst;
    else if (op === 0xff) { if (rawReg === 2) i.k = "icall"; else if (rawReg === 4) i.k = "ijmp"; else if (rawReg === 6) { i.k = "push"; i.wr = [4]; } else i.wr = dst; }
    return i;
  }
  if (map === 1) {
    if (op === 0x0b || op === 0xb9 || op === 0xff) i.k = "ud";
    else if (op === 0x05) i.wr = [0, 1, 11];
    else if (op >= 0x40 && op < 0x50) { i.k = "cmov"; i.cc = op & 15; i.dst = reg; i.src = r2; i.wr = [reg]; }
    else if (op >= 0x80 && op < 0x90) { i.k = "jcc"; i.cc = op & 15; }
    else if (op >= 0x90 && op < 0xa0) i.wr = r2 >= 0 ? (rex ? dst : [r2, r2 & 3]) : NONE;
    else if (op === 0xa2 || op === 0x31) i.wr = [0, 1, 2, 3];
    else if (op === 0xb6 || op === 0xb7) { i.k = mem ? "load" : "other"; i.sz = op === 0xb6 ? 1 : 2; i.dst = reg; i.wr = [reg]; }
    else if (op === 0xaf || op === 0xb8 || op === 0xbc || op === 0xbd || op === 0xbe || op === 0xbf) i.wr = [reg];
    else if (op >= 0xc8 && op < 0xd0) i.wr = [(op & 7) | B];
    else if (op === 0xa3) ;
    else if (op === 0xab || op === 0xb3 || op === 0xbb || op === 0xba || op === 0xa4 || op === 0xa5 || op === 0xac || op === 0xad) i.wr = dst;
    else if (op === 0xb0 || op === 0xb1 || op === 0xc0 || op === 0xc1 || op === 0xc7) i.wr = [0, 2, 3, reg].concat(dst);
    // SSE: 16-byte moves, and the 4/8-byte ones between memory and a register
    else if (op === 0x10 && !rep || op === 0x28 || op === 0x6f && (p66 || rep)) { i.k = mem ? "xload" : "xmov"; i.sz = 16; }
    else if (op === 0x7e && rep === 0xf3) { i.k = mem ? "xload" : "xother"; i.sz = 8; }
    else if (op === 0x6e && p66) { i.k = mem ? "xload" : "xfromg"; i.sz = w ? 8 : 4; }
    else if (op === 0x11 && !rep || op === 0x29 || op === 0x7f && (p66 || rep)) { i.k = mem ? "xstore" : "xother"; i.sz = 16; }
    else if (op === 0xd6 && p66) { i.k = mem ? "xstore" : "xother"; i.sz = 8; }
    else if (op === 0x7e && p66) { i.k = mem ? "xstore" : "xother"; i.sz = w ? 8 : 4; if (r2 >= 0) i.wr = dst; }
    else if (op === 0x6c && p66) { i.k = "xpair"; i.sz = 16; } // punpcklqdq: two 8-byte halves
    else if (op === 0x74 && p66 || op === 0xef && p66 || op === 0x57 && !p66 && !rep) { i.k = "xcmp"; i.f = op === 0x74 ? "eq" : "xor"; i.sz = 16; }
    else if (op === 0x50 || op === 0xd7 || op === 0xc5 || (op === 0x2c || op === 0x2d) && rep) i.wr = [reg];
    // scalar floats: `fp` is the width of the memory operand (a constant when it is in .rodata)
    else if (mem && ((op === 0x10 || op === 0x58 || op === 0x59 || op === 0x5c || op === 0x5e) && rep || op === 0x2e || op === 0x2f)) { i.k = "xother"; i.fp = rep === 0xf2 || !rep && p66 ? 8 : 4; }
    else if (op >= 0x10 && op < 0x18 || op >= 0x28 && op < 0x80 || op === 0xc2 || op === 0xc4 || op === 0xc6 || op >= 0xd0) i.k = "xother";
    return i;
  }
  if (map === 2 && (op === 0xf0 || op === 0xf1)) { i.wr = [reg]; return i; }
  if (map === 3 && op >= 0x14 && op < 0x18) { i.wr = dst; return i; }
  i.k = "xother";
  return i;
}
