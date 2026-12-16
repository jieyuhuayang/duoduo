// duoduo reconstruction — subsystem: 03-session-actor
// symbol: mergeInboxIntoMailbox  (minified: iI, daemon.pretty.js:34108)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.3.1, v0.5.4, v0.5.6, v0.8.0, v0.9.1 (maps/history_daemon.json)
// locals: 20 renamed — 8 from the code at the binding (rule), 12 proposed by an LLM reading the body; descriptive, not evidence (maps/locals_daemon.json)
// changelog v0.3.1 (medium): Cross-cutting runtime I/O optimizations — caching, append-only mailbox, sharded registry, and lazy reads across hot paths.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

async function mergeInboxIntoMailbox(paths, sessionKey) {
    let sessionInboxDir = resolveSessionInboxDir(paths, sessionKey),
        pendingFiles;
    try {
        pendingFiles = (await listPendingInboxFiles(sessionInboxDir)).sort()
    } catch (err) {
        throw new rI(err)
    }
    if (pendingFiles.length === 0) return {
        merged: 0
    };
    let sessionMailboxPendingDir = await ensureSessionMailboxPendingDir(paths, sessionKey),
        mergedCount = 0;
    for (let fileName of pendingFiles) {
        let filePath = mc.join(sessionInboxDir, fileName),
            raw;
        try {
            raw = await Po.readFile(filePath, "utf8")
        } catch (err) {
            let code = err.code,
                quarantine = pce(code);
            if (!quarantine && code === "ENOENT") try {
                quarantine = (await Po.lstat(filePath)).isSymbolicLink()
            } catch (err) {
                quarantine = err.code !== "ENOENT"
            }
            if (!quarantine) {
                if (code === "ENOENT") continue;
                throw err
            }
            logErrorMessage(`[mailbox] unprocessable inbox item — quarantining: ${filePath}`, err);
            try {
                await moveFileIntoDirectory(filePath, mc.join(sessionInboxDir, "quarantine"))
            } catch (err) {
                logErrorMessage(`[mailbox] failed to quarantine inbox item — skipped for this merge: ${filePath}`, err)
            }
            continue
        }
        let trimmed = raw.trim();
        if (trimmed.length === 0) {
            await Po.unlink(filePath);
            continue
        }
        let eventId = Btt(trimmed) ?? void 0,
            replySessionKey = Vtt(trimmed) ?? void 0,
            itemFileName = `${fileName.replace(/\.pending$/,"")}.item.json`,
            item = {
                line: trimmed,
                event_id: eventId,
                reply_session_key: replySessionKey,
                created_at: Utt(fileName) ?? new Date().toISOString()
            };
        await writeFileAtomic(mc.join(sessionMailboxPendingDir, itemFileName), JSON.stringify(item) + `
`), await Po.unlink(filePath), mergedCount += 1
    }
    return {
        merged: mergedCount
    }
}
