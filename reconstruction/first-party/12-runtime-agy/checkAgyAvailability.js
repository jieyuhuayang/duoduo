// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: checkAgyAvailability  (minified: dd, daemon.pretty.js:65849)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.9.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 2 renamed — 1 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.9.0 (high): **Agy runtime (`runtime: agy`).** Google Antigravity CLI (`agy acp`) is auto-detected when `agy` is on the daemon's PATH and can be selected for channels, jobs, subconscious partitions, or `ALADUO_DEFAULT_RUNTIME=agy`.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function checkAgyAvailability(agyBinary = "agy") {
    if (fO) return {
        ok: !1,
        reason: fO
    };
    try {
        return await Sht(wht)(agyBinary, ["--version"], {
            timeout: Ry
        }), {
            ok: !0
        }
    } catch (err) {
        return err.killed === !0 ? {
            ok: !1,
            reason: `agy CLI ('${agyBinary}') did not answer '--version' within ${Ry/1e3} s, so agy is unavailable. Check that '${agyBinary} --version' returns, then restart the daemon.`
        } : {
            ok: !1,
            reason: `agy CLI ('${agyBinary}') is not installed or not in PATH. Install the Antigravity CLI and log in with 'agy'.`
        }
    }
}
