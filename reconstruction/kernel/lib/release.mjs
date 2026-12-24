// Which binary the committed index describes, and how to find it.
//
// maps/kernel_release.json records package, version, platform, sha256 and
// build id. Every tool that opens the binary goes through locate(), which
// refuses any other file: an index and a binary from different releases agree
// on most names and disagree silently on addresses and strings.
import fs from "node:fs";
import path from "node:path";
import { openElf } from "./elf.mjs";

export const HERE = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const MAPS = path.join(HERE, "maps");
export const RELEASE = path.join(MAPS, "kernel_release.json");
export const PLATFORM = "linux-x64-gnu"; // the platform the index is made from
export const readRelease = () => JSON.parse(fs.readFileSync(RELEASE, "utf8"));

// `where`: the binary, its package directory, a node_modules directory, an npm
// --prefix directory, or a dist/release directory of @openduo/duoduo
export function findBinary(where) {
  const pkg = `@openduo/duoduo-kernel-${PLATFORM}`;
  const tries = [where];
  for (let d = path.resolve(where), i = 0; i < 6; i++, d = path.dirname(d)) tries.push(d, path.join(d, pkg), path.join(d, "node_modules", pkg));
  for (const t of tries) {
    if (!fs.existsSync(t)) continue;
    const f = fs.statSync(t).isDirectory() ? path.join(t, "duoduo-kernel") : t;
    if (path.basename(f) !== "duoduo-kernel" && f !== where) continue;
    if (fs.existsSync(f) && fs.statSync(f).isFile()) {
      const j = path.join(path.dirname(f), "package.json");
      const meta = fs.existsSync(j) ? JSON.parse(fs.readFileSync(j, "utf8")) : {};
      return { file: fs.realpathSync(f), name: meta.name ?? null, version: meta.version ?? null };
    }
  }
  throw new Error(`no duoduo-kernel under ${where} (expected ${pkg}/duoduo-kernel; install @openduo/duoduo without --omit=optional)`);
}

// -> opened ELF plus package facts; `any` skips the comparison (index a new
// release, or diff two)
export function locate(where, { any = false } = {}) {
  const found = findBinary(where), elf = openElf(found.file);
  if (!any) {
    const want = readRelease(), bad = [];
    if (elf.sha256 !== want.sha256) bad.push(`sha256 ${elf.sha256}, recorded ${want.sha256}`);
    if (found.version !== want.version) bad.push(`version ${found.version}, recorded ${want.version}`);
    if (found.name !== want.package) bad.push(`package ${found.name}, recorded ${want.package}`);
    if (bad.length) throw new Error(`${found.file} is not the binary the index was made from:\n  ${bad.join("\n  ")}`);
  }
  return Object.assign(elf, { pkgName: found.name, version: found.version });
}
// the directory given on the command line, else $KERNEL_PKG, else the scratch install CLAUDE.md uses
export const defaultWhere = () => process.env.KERNEL_PKG || process.env.PKG || "/tmp/duoduo-pkg/node_modules/@openduo/duoduo/dist/release";
