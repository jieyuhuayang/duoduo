// duoduo reconstruction — subsystem: 05-drain-turn
// symbol: initSkipToolModule  (minified: hu, daemon.pretty.js:56507)
// name: INFERRED — hand-derived from the body, not upstream's name (maps/inferred_daemon.json)
// since: v0.2.0 — first release whose bundle holds this declaration; body changed in v0.5.6, v0.8.7, v0.9.0 (maps/history_daemon.json)
// changelog v0.8.7 (high): **Skip texts name what was withheld.** The Skip tool and the notice after a skipped turn now say that the turn's text reply was not delivered, rather than everything the turn did; tool calls before Skip, such as a `send`, still take effect.
// changelog v0.9.0 (medium): **63% smaller duoduo tool definitions.** The six duoduo tool definitions are trimmed to cut per-turn context overhead across all runtimes, moving recovery guidance into error and receipt messages.
// NOTE: readable extract from daemon.recon.js; references other top-level
// symbols. The runnable artifact is recon/daemon.recon.js (provably equivalent).

var va, Ms, ZC, e6, Sve, YC, initSkipToolModule = $(() => {
    "use strict";
    Zc();
    initLogLevelModule();
    initReservedMainAliasModule();
    va = "Skip", Ms = "mcp__aladuo__Skip", ZC = "Skip ends the parent session's turn and is not available to subagents. Return your result to the parent instead.";
    e6 = ["End this turn with no output to the user/channel.", "", 'Calling Skip immediately ends this turn. Skip is the only way to produce silence — any text you emit is user-visible output, including acknowledgements such as "received" or "no need to reply". In a turn you decide to skip, write no text before Skip — text streamed before Skip can still reach the user.', "", "Respond instead of skipping when the user sent a direct message, a job completed with results someone is waiting for, or an error needs the user's attention."].join(`
`), Sve = e6.replace("Calling Skip immediately ends this turn.", "After you call Skip, nothing further you produce this turn will be delivered."), YC = {
        reason: $t.string().describe("Why you are skipping; it is shown to you on your next turn.")
    }
});
