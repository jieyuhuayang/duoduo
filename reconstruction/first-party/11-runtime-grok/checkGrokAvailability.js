// duoduo reconstruction — subsystem: 11-runtime-grok
// symbol: checkGrokAvailability  (minified: cd, daemon.pretty.js:65227)
// name: authoritative — upstream's own name, from an esbuild __export block or the bundle's export statement
// since: v0.7.1 — first release whose bundle holds this declaration; body changed in v0.8.0, v0.9.0 (maps/history_daemon.json)
// locals: 5 renamed — 3 from the code at the binding (rule), 2 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.7.1 (high): Availability is checked against the Grok CLI you already have installed, and it fails closed: asking for Grok when Grok is not usable gives you a clear error, never a silent fall back to Claude.
// changelog v0.9.0 (high): Both Grok release channels (2.x and 1.0.x) are accepted — availability checks only that `grok --version` answers.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function checkGrokAvailability(grokBinary = "grok") {
    let {
        execFile
    } = await import("node:child_process"), {
        promisify
    } = await import("node:util"), execFileAsync = promisify(execFile);
    try {
        await execFileAsync(grokBinary, ["--version"], {
            timeout: Ry
        })
    } catch (err) {
        return err.killed === !0 ? {
            ok: !1,
            reason: `Grok CLI ('${grokBinary}') did not answer '--version' within ${Ry/1e3} s, so grok is unavailable. Check that '${grokBinary} --version' returns, then restart the daemon.`
        } : {
            ok: !1,
            reason: `Grok CLI ('${grokBinary}') is not installed or not in PATH. Install the grok CLI and run 'grok login'.`
        }
    }
    return {
        ok: !0
    }
}
