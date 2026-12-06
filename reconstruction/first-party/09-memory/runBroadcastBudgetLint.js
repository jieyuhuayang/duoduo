// duoduo reconstruction — subsystem: 09-memory
// symbol: runBroadcastBudgetLint  (minified: y0e, daemon.pretty.js:70359)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.8.0 — first release whose bundle holds this declaration; body changed in no later release (maps/history_daemon.json)
// locals: 8 renamed — 4 from the code at the binding (rule), 4 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

function runBroadcastBudgetLint(memoryDir) {
    let boardPath = resolveMemoryDirs(memoryDir).boardPath,
        memoryMaxLinesLimit = readMemoryMaxLinesLimit(),
        maxLineCharsLimit = g0e("ALADUO_MEMORY_MAX_LINE_CHARS", N_t),
        memoryFile = readMemoryFileSyncOrNull(boardPath);
    if (memoryFile === null) return {
        selected: [],
        overLimit: !1,
        lines: 0,
        maxLineChars: 0
    };
    let lineCount = q_t(memoryFile),
        lineStats = U_t(memoryFile, maxLineCharsLimit),
        maxLineChars = lineStats.maxLineChars;
    return lineCount > memoryMaxLinesLimit || maxLineChars > maxLineCharsLimit ? {
        overLimit: !0,
        lines: lineCount,
        maxLineChars,
        selected: [{
            kind: nr.CLAUDE_COMPRESS,
            partition: M_t,
            pendingFilename: "claude-compress.md.pending",
            pendingBody: B_t({
                boardPath,
                maxLinesThreshold: memoryMaxLinesLimit,
                maxLineCharsThreshold: maxLineCharsLimit,
                currentLines: lineCount,
                currentMaxLineChars: maxLineChars,
                overLongLines: lineStats.overLong,
                overLongLinesTruncated: lineStats.truncated
            })
        }]
    } : {
        selected: [],
        overLimit: !1,
        lines: lineCount,
        maxLineChars
    }
}
