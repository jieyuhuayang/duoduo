// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: initSkipToolModule  (minified: Qs, daemon.pretty.js:56068)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.6, v0.8.7, v0.9.0, v0.9.1 (maps/history_daemon.json)
// changelog v0.8.7 (high): **Skip texts name what was withheld.** The Skip tool and the notice after a skipped turn now say that the turn's text reply was not delivered, rather than everything the turn did; tool calls before Skip, such as a `send`, still take effect.
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var el, eu, YP, nH, vbe, wbe, Sbe, initSkipToolModule = N(() => {
    "use strict";
    Qu();
    initLogLevelModule();
    initReservedMainAliasModule();
    el = "Skip", eu = "mcp__aladuo__Skip", YP = "Skip ends the parent session's turn and is not available to subagents. Return your result to the parent instead.";
    nH = ["End this turn with no output to the user/channel.", "", 'Calling Skip immediately ends this turn. Skip is the only way to produce silence — any text you emit is user-visible output, including acknowledgements such as "received" or "no need to reply". In a turn you decide to skip, write no text before Skip — text streamed before Skip can still reach the user.', "", "Respond instead of skipping when the user sent a direct message, a job completed with results someone is waiting for, or an error needs the user's attention."].join(`
`), vbe = nH.replace("Calling Skip immediately ends this turn.", "After you call Skip, nothing further you produce this turn will be delivered."), wbe = {
        reason: _t.string().optional().describe("Why you are skipping; it is shown to you on your next turn.")
    };
    Sbe = "Skipped. End your turn now — no further text, no further tool calls."
});
