// duoduo reconstruction — subsystem: 12-runtime-agy
// symbol: probeRuntimeCliVersion  (minified: iy, daemon.pretty.js:63519)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.9.1 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 6 renamed — 5 from the code at the binding (rule), 1 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function probeRuntimeCliVersion(probeOptions) {
    let {
        label,
        runtime,
        binary,
        installHint
    } = probeOptions;
    try {
        return await Zpt(Kpt)(binary, ["--version"], {
            timeout: Gwe
        }), {
            ok: !0
        }
    } catch (err) {
        return err.killed === !0 ? {
            ok: !1,
            reason: `${label} ('${binary}') did not answer '--version' within ${Gwe/1e3} s, so ${runtime} is unavailable. Check that '${binary} --version' returns; the next turn probes again.`
        } : {
            ok: !1,
            reason: `${label} ('${binary}') is not installed or not in PATH. ${installHint}`
        }
    }
}
