// Which upstream release each reconstructed bundle is at, and the one place
// that reads or writes a record of it.
//
// Until v0.9.1 every bundle moved together, so one version string described
// the whole reconstruction. At v0.10.0 upstream replaced the JavaScript daemon
// with a native binary: dist/release/daemon.js became a launcher of a few
// kilobytes that execs `duoduo-kernel` from @openduo/duoduo-kernel-<platform>.
// The daemon reconstruction is therefore FROZEN at the last release that ships
// a daemon bundle, while the cli, still minified JavaScript, keeps moving. Two
// records carry the versions, and both have an older single-version form that
// history (and replay_bump.sh, which reads old commits) still holds:
//
//   maps/pipeline_report.json   "packages": {"daemon": "vX", "cli": "vY"} is the
//        authority; "package" is the newest of them (the daily sync check
//        compares it with npm's latest). Old form: "package" alone = both.
//   docs/.pretty-anchor-target  one line per bundle, `daemon vX` / `cli vY`.
//        Old form: one line `vX` = both.
//
// Command line (for the shell scripts; prints nothing but the answer):
//   node releases.mjs report <pipeline_report.json|-> <bundle>   vX.Y.Z, or empty when absent
//   node releases.mjs target <.pretty-anchor-target|-> <bundle>  the same; a malformed file is empty for
//                                                                every bundle, with the reason on stderr
//   node releases.mjs stamp  <.pretty-anchor-target> <bundle>=<v>...   set those bundles, keep the others
//   node releases.mjs pkg    <dist/release>             v<package.json version>, or empty
//   node releases.mjs require-daemon <daemon.js>        exit 0 when the file is a daemon bundle; else say why, exit 1
//   node releases.mjs bundles                           every reconstructed bundle
//   node releases.mjs movable                           the bundles a new release can still move
//   node releases.mjs bundles-at <vX.Y.Z>               the bundles whose reconstruction moved with that release
//   node releases.mjs frozen <bundle>                   the release it is frozen at, or empty
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const BUNDLES = ["daemon", "cli"];
// bundle -> the last release that ships it as a JavaScript bundle
export const FROZEN = { daemon: "v0.9.1" };

export const isRelease = (v) => /^v\d+\.\d+\.\d+$/.test(v ?? "");
export function compareReleases(a, b) {
  const [x, y] = [a, b].map((v) => v.slice(1).split(".").map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
}
// the newest of a set of versions; "unrecorded" when any of them is not a
// release, since a partly stamped run describes no release
export function newestOf(versions) {
  if (!versions.length || !versions.every(isRelease)) return "unrecorded";
  return [...versions].sort(compareReleases).at(-1);
}
export const movable = () => BUNDLES.filter((b) => !FROZEN[b]);
export const bundlesAt = (v) => BUNDLES.filter((b) => !FROZEN[b] || compareReleases(v, FROZEN[b]) <= 0);

// {daemon, cli} of a pipeline report; the old form names one version for both
export function reportPackages(report) {
  if (report?.packages) return Object.fromEntries(BUNDLES.map((b) => [b, report.packages[b] ?? ""]));
  return Object.fromEntries(BUNDLES.map((b) => [b, report?.package ?? ""]));
}

// -> { packages: {daemon, cli}, error }. Strict: an unreadable record must not
// pass for "says nothing about this bundle". A bundle without a line is "".
export function parseTarget(text) {
  const none = Object.fromEntries(BUNDLES.map((b) => [b, ""]));
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return { packages: none, error: "empty" };
  if (lines.length === 1 && isRelease(lines[0])) return { packages: Object.fromEntries(BUNDLES.map((b) => [b, lines[0]])), error: null };
  const packages = { ...none };
  for (const l of lines) {
    const m = l.match(/^(\S+)\s+(\S+)$/);
    if (!m || !BUNDLES.includes(m[1]) || !isRelease(m[2])) return { packages: none, error: `line "${l}" is not "<${BUNDLES.join("|")}> vX.Y.Z"` };
    if (packages[m[1]]) return { packages: none, error: `two lines for ${m[1]}` };
    packages[m[1]] = m[2];
  }
  return { packages, error: null };
}
export const formatTarget = (packages) => BUNDLES.filter((b) => packages[b]).map((b) => `${b} ${packages[b]}\n`).join("");
// "vX" (every bundle) or "<bundle>=vX[,<bundle>=vY]" -> {bundle: version}
export function parseStamp(spec) {
  if (isRelease(spec)) return Object.fromEntries(BUNDLES.map((b) => [b, spec]));
  const out = {};
  for (const part of String(spec ?? "").split(",")) {
    const [b, v, extra] = part.split("=");
    if (!BUNDLES.includes(b) || !isRelease(v) || extra !== undefined || out[b])
      throw new Error(`"${spec}" is neither vX.Y.Z nor <bundle>=vX.Y.Z[,...] (bundles: ${BUNDLES.join(", ")})`);
    out[b] = v;
  }
  return out;
}

// Is this file a daemon bundle? Decided by what makes it one, not by its size:
// the daemon exports `createDaemon` from its entry module (every release this
// repository reconstructed does), beautified or not. The launcher exports
// nothing, and names the native package it execs. -> null, or the reason.
export function notADaemonBundle(src) {
  if (/export\s*\{[^{}]*\bas\s+createDaemon\b[^{}]*\}/.test(src)) return null;
  return src.includes("@openduo/duoduo-kernel-")
    ? "is the v0.10.0+ launcher of the native kernel (it resolves @openduo/duoduo-kernel-<platform> and does not export createDaemon), not a daemon bundle"
    : "does not export createDaemon, so it is not a daemon bundle";
}
export const freezeAdvice = () =>
  `The daemon reconstruction is frozen at ${FROZEN.daemon}, the last release whose daemon is JavaScript. Point PKG_DAEMON at\n` +
  `dist/release inside an installed @openduo/duoduo@${FROZEN.daemon.slice(1)}, and PKG_CLI (or PKG) at the release to reconstruct the cli from:\n` +
  `  npm install --prefix <dir> @openduo/duoduo@${FROZEN.daemon.slice(1)} --ignore-scripts\n` +
  `  PKG_DAEMON=<dir>/node_modules/@openduo/duoduo/dist/release\n` +
  `The native kernel is analysed separately, under reconstruction/kernel/.`;
export function daemonRefusal(file) {
  if (!fs.existsSync(file)) return `${file} does not exist.\n${freezeAdvice()}`;
  const why = notADaemonBundle(fs.readFileSync(file, "utf8"));
  return why && `${file} ${why}.\n${freezeAdvice()}`;
}

function main([cmd, ...a]) {
  const usage = () => { console.error("usage: node releases.mjs report|target <file|-> <bundle> | stamp <file> <bundle>=<v>... | pkg <dist/release> | require-daemon <daemon.js> | bundles | movable | bundles-at <v> | frozen <bundle>"); process.exit(2); };
  const read = (f) => { try { return fs.readFileSync(f === "-" ? 0 : f, "utf8"); } catch { return null; } };
  const bundle = (b) => (BUNDLES.includes(b) ? b : usage());
  switch (cmd) {
    case "report": {
      bundle(a[1]);
      let r = null; try { r = JSON.parse(read(a[0])); } catch {}
      return console.log(reportPackages(r)[a[1]]);
    }
    case "target": {
      bundle(a[1]);
      const t = read(a[0]), p = t === null ? { packages: {}, error: "missing" } : parseTarget(t);
      if (p.error) console.error(`${a[0]}: ${p.error}`);
      return console.log(p.packages[a[1]] ?? "");
    }
    case "stamp": {
      if (a.length < 2) usage();
      let set; try { set = parseStamp(a.slice(1).join(",")); } catch (e) { console.error(e.message); process.exit(2); }
      const old = parseTarget(read(a[0]) ?? "");
      if (old.error && old.error !== "empty") { console.error(`${a[0]}: ${old.error}`); process.exit(1); }
      fs.writeFileSync(a[0], formatTarget({ ...old.packages, ...set }));
      return;
    }
    case "pkg": {
      if (!a[0]) usage();
      let v = ""; try { v = "v" + JSON.parse(read(path.join(a[0], "../../package.json"))).version; } catch {}
      return console.log(v);
    }
    case "require-daemon": {
      if (!a[0]) usage();
      const why = daemonRefusal(a[0]);
      if (why) { console.error(why); process.exit(1); }
      return;
    }
    case "bundles": return console.log(BUNDLES.join(" "));
    case "movable": return console.log(movable().join(" "));
    case "bundles-at": return isRelease(a[0]) ? console.log(bundlesAt(a[0]).join(" ")) : usage();
    case "frozen": return console.log(FROZEN[bundle(a[0])] ?? "");
    default: usage();
  }
}
if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) main(process.argv.slice(2));
