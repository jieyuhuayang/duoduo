// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: initQueueOutboundAttachmentModule  (minified: mk, daemon.pretty.js:67357)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.0, v0.5.1, v0.8.2, v0.9.0 (maps/history_daemon.json)
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var Jke, ggt, jy, Gke, OO, NO, initQueueOutboundAttachmentModule = $(() => {
    "use strict";
    Zc();
    initLogLevelModule();
    initReservedMainAliasModule();
    Jke = "application/octet-stream", ggt = {
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".gif": "image/gif",
        ".webp": "image/webp",
        ".svg": "image/svg+xml",
        ".bmp": "image/bmp",
        ".pdf": "application/pdf",
        ".txt": "text/plain",
        ".md": "text/markdown",
        ".json": "application/json",
        ".csv": "text/csv",
        ".zip": "application/zip",
        ".tar": "application/x-tar",
        ".gz": "application/gzip",
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".ogg": "audio/ogg",
        ".opus": "audio/ogg",
        ".mp4": "video/mp4",
        ".mov": "video/quicktime",
        ".webm": "video/webm",
        ".avi": "video/x-msvideo"
    }, jy = "QueueOutboundAttachment", Gke = "mcp__aladuo__QueueOutboundAttachment", OO = "Queue a file to be sent to the user at the end of this turn. Call it whenever the user asked you to send a file, and tell them it was sent only after it succeeds.", NO = {
        path: $t.string(),
        mime: $t.string().optional(),
        session_key: $t.string().optional()
    }
});
