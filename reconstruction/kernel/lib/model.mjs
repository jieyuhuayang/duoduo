// The binary as the rest of the tools see it: analysed first-party functions,
// grouped under the name of the function they were written in.
import { parseV0 } from "./demangle.mjs";
import { classify, pathName, typesIn, CRATES } from "./names.mjs";
import { createAnalyser, EXACT } from "./analyse.mjs";

// External callees that say nothing about what a function does: allocation,
// reference counts, formatting plumbing, iterators, hashing, panics, tokio's
// own task bookkeeping. They stay visible in card.mjs --body.
const NOISE = [
  /^<?&?(mut )?(core|alloc|hashbrown|indexmap|str|\[|u8|u16|u32|u64|i64|f64|usize|bool|hashlink|smallvec|itoa|ryu|zmij|arrayvec|once_cell|either|bytes|foldhash|ahash|compact_str)\b(?!.*(from_utf8|parse|to_lowercase|to_uppercase|replace|split|trim))/,
  /^(__rust|_Unwind|__errno|__cxa|memcpy|memmove|memset|bcmp|memcmp|close|strlen)/, /^std::(hash|panicking|sys::random|sys::thread_local|sys::sync::once|thread::local|alloc)/, /^std::sys::sync::mutex::futex::Mutex::wake/, /futex_wake/,
  /as (Drop|Clone|Debug|Display|Default|PartialEq|Ord|PartialOrd|Hash|Deref|DerefMut|Iterator|IntoIterator|FromIterator|Extend|SpecExtend|SpecFromIter|SpecFromIterNested|From|Into|AsRef|Borrow|Index|Add|Sub|Error|Serialize|SerializeMap|SerializeStruct|SeqAccess|MapAccess|Deserialize|Deserializer|DeserializeSeed|Visitor|Expected|ConvertVec|Wake|ArcWake|FnMut|FnOnce|Fn|Schedule|Semaphore|Pattern|Any|SpecToString|Write|EnumAccess|VariantAccess|Serializer|SerializeSeq)>::/,
  /^tokio::runtime::(task|context|metrics|park|scheduler|task_hooks|coop|io)/, /^tokio::(task::coop|util|macros)/, /^tokio::sync::(oneshot::(State|Task)|mpsc::(list|chan|block)|task|batch_semaphore)/, /^futures_(core|util|task|channel)::.*(atomic_waker|release_task|poll_next|FuturesUnordered::(push|new))/,
  /^serde_json::(de::Deserializer|error|value::(Value|de|index|partial_eq|from)|ser::(invalid|format|Compound)|map|raw::invalid|read)/, /^serde_core/, /panic|expect_failed|unwrap_failed|_fail(ed)?$/, /^subtle::/, /^http::header::(map|name)/, /^unicode_|^<unicode_|^icu_|^<icu_|^zerovec|^<zerovec/,
];
export const isNoise = (n) => !/collator::comparison/.test(n) && NOISE.some(re => re.test(n));

export function buildModel(elf) {
  const cache = new Map(), names = new Map();
  const info = (name) => { let c = cache.get(name); if (!c) { const t = parseV0(name); c = t ? { ...classify(t), tree: t, path: pathName(t) } : { cls: "ext", key: name, path: name }; cache.set(name, c); } return c; };
  const nameAt = (va) => { if (names.has(va)) return names.get(va); const l = an.funcs.get(va); const n = l ? l.map(s => info(s.name).path).sort((a, b) => (/^(alloc|core|std)::(fmt|panicking|alloc)/.test(b) ? 1 : 0) - (/^(alloc|core|std)::(fmt|panicking|alloc)/.test(a) ? 1 : 0))[0] : null; names.set(va, n); return n; };
  const an = createAnalyser(elf, { calleeName: nameAt });

  // what an address is, choosing the most specific of the names folded onto it:
  // LLVM and lld merge functions with identical code, and any of the names may
  // be the one the source called
  const order = { own: 0, inst: 1, type: 2, drop: 3, ext: 4 };
  const whoCache = new Map();
  const who = (va) => {
    if (whoCache.has(va)) return whoCache.get(va);
    const l = an.funcs.get(va); let r = null;
    if (l) { const c = l.map(s => info(s.name)).sort((a, b) => order[a.cls] - order[b.cls] || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)); r = { ...c[0], all: c, keys: [...new Set(c.filter(x => x.cls === c[0].cls).map(x => x.key))] }; }
    whoCache.set(va, r); return r;
  };

  // --- first-party functions, by name ----------------------------------------
  const groups = new Map(); let drops = 0; const types = new Set();
  for (const s of elf.symbols) if (s.type === 2) { const i = info(s.name); if (i.tree && i.cls !== "ext") for (const t of typesIn(i.tree)) types.add(t); if (i.cls === "drop") drops++; }
  for (const [va, l] of an.funcs) {
    const seen = new Set();
    for (const s of l) {
      const c = info(s.name); if (c.cls === "ext" || c.cls === "drop") continue;
      const label = c.cls === "own" ? (c.sub === c.key ? "" : c.sub.startsWith(c.key) ? c.sub.slice(c.key.length).replace(/^::/, "") : c.sub) : "via " + c.via;
      if (seen.has(c.key)) continue; seen.add(c.key);
      if (!groups.has(c.key)) groups.set(c.key, []);
      groups.get(c.key).push({ va, size: l[0].size, cls: c.cls, label, name: s.name, folded: l.length > 1 && new Set(l.map(x => info(x.name).key)).size > 1 });
    }
  }
  for (const l of groups.values()) l.sort((a, b) => (a.cls === "own" ? 0 : 1) - (b.cls === "own" ? 0 : 1) || (a.label === "" ? 0 : 1) - (b.label === "" ? 0 : 1) || a.va - b.va);

  const done = new Map();
  const analysed = (va) => { let r = done.get(va); if (!r) { r = an.analyse(va, an.funcs.get(va)[0].size); done.set(va, r); } return r; };
  const objName = (n) => { const t = parseV0(n); return t ? pathName(t) : n; };
  return { elf, an, groups, info, who, nameAt, analysed, types: [...types].sort(), drops, objName, EXACT, CRATES };
}
