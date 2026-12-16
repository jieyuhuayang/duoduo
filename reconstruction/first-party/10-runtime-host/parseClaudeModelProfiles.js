// duoduo reconstruction — subsystem: 10-runtime-host
// symbol: parseClaudeModelProfiles  (minified: got, daemon.pretty.js:36559)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.7.0 — first release whose bundle holds this declaration; body changed in v0.9.1 (maps/history_daemon.json)
// locals: 7 renamed — 2 from the code at the binding (rule), 5 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function parseClaudeModelProfiles(rawProfiles) {
    if (rawProfiles == null) return {
        issues: []
    };
    if (typeof rawProfiles != "object" || Array.isArray(rawProfiles)) return {
        issues: [{
            reason: "not-a-map"
        }]
    };
    let profiles = {},
        issues = [];
    for (let [key, value] of Object.entries(rawProfiles)) {
        let keyReason = Zfe(key);
        if (keyReason) {
            issues.push({
                model: key,
                reason: keyReason
            });
            continue
        }
        let parsedProfile = Yfe(value);
        parsedProfile.ok ? profiles[key] = parsedProfile.profile : issues.push({
            model: key,
            reason: parsedProfile.reason
        })
    }
    return {
        profiles,
        issues
    }
}
