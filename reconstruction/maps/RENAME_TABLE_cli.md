# duoduo 首字符还原：符号名映射表（cli）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_cli.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_cli.json` 记录）。“原行号”指反混淆后的 `cli.pretty.js`。

共 91 个一等公民符号，覆盖 1 个子系统。基于 `@openduo/duoduo` v0.9.1。

## all

| minified | 还原名 | 来源 | pretty 行 |
|---|---|---|---|
| `Cu` | `resolveHostEnvFilePath` | inferred | 2533 |
| `x3` | `readDaemonTokenFromEnvFile` | inferred | 2639 |
| `k3` | `writeDaemonTokenToEnvFile` | inferred | 2651 |
| `Jm` | `initCliHostEnvKeysModule` | inferred | 2675 |
| `j3` | `resolveRestartReasonFilePath` | inferred | 2709 |
| `X3` | `writeRestartReasonFile` | inferred | 2712 |
| `Z3` | `clearOwnRestartReasonFile` | inferred | 2715 |
| `jB` | `plistPath` | __export | 24532 |
| `th` | `getUid` | __export | 24535 |
| `XB` | `plistProgramArgumentsFor` | __export | 24554 |
| `zZ` | `generatePlist` | __export | 24570 |
| `ZB` | `resolveLauncherBundle` | __export | 24600 |
| `VF` | `plistProgramArguments` | __export | 24621 |
| `qF` | `withProgramArguments` | __export | 24626 |
| `WF` | `installedPlist` | __export | 24629 |
| `Mu` | `isServiceLoaded` | __export | 24636 |
| `Wf` | `getLaunchdPid` | __export | 24644 |
| `KF` | `installAndLoad` | __export | 24659 |
| `eR` | `loadPlist` | __export | 24662 |
| `JF` | `kickstart` | __export | 24691 |
| `a1` | `unload` | __export | 24695 |
| `zF` | `uninstall` | __export | 24701 |
| `$B` | `PLIST_LABEL` | __export | 24706 |
| `gYe` | `generateDaemonTokenHex` | inferred | 25164 |
| `see` | `createDaemonToken` | inferred | 25167 |
| `rU` | `restartDaemonWithReason` | inferred | 25178 |
| `oee` | `notifyRestartWakeTargets` | inferred | 25224 |
| `iU` | `resolveDaemonLogFilePath` | inferred | 25274 |
| `Aee` | `readDaemonLogTail` | inferred | 25277 |
| `sR` | `defaultCallerVerdict` | __export | 25668 |
| `QYe` | `runSessionSubcommand` | __export | 25674 |
| `Nee` | `sessionHelpText` | inferred | 25721 |
| `wYe` | `renderSessionMainColumn` | inferred | 25775 |
| `Lee` | `renderSessionList` | __export | 25779 |
| `Mee` | `parseAliasArgs` | __export | 25873 |
| `FYe` | `runSessionAliasCommand` | inferred | 25901 |
| `PYe` | `runSessionNotifyCommand` | inferred | 26016 |
| `xee` | `renderCompactResult` | __export | 26255 |
| `kee` | `renderConfigResult` | __export | 26627 |
| `X9` | `jobHelp` | __export | 68345 |
| `w_e` | `parseJobCli` | __export | 68350 |
| `L_e` | `renderJobList` | __export | 68447 |
| `M_e` | `renderJobRead` | __export | 68456 |
| `x_e` | `renderInterruptReceipt` | __export | 68476 |
| `Rb` | `renderRpcError` | __export | 68487 |
| `zrt` | `runJobSubcommand` | __export | 68499 |
| `t5` | `dashboardHelp` | __export | 68593 |
| `G_e` | `parseDashboardCli` | __export | 68598 |
| `H_e` | `renderShare` | __export | 68691 |
| `Y_e` | `viewerLimitWarning` | __export | 68696 |
| `q_e` | `renderStatus` | __export | 68703 |
| `W_e` | `renderShareRpcError` | __export | 68720 |
| `K_e` | `renderStop` | __export | 68724 |
| `Zrt` | `runDashboardSubcommand` | __export | 68730 |
| `tit` | `runPromptsSubcommand` | __export | 68913 |
| `Pst` | `runMemoryCommand` | __export | 70903 |
| `Zhe` | `resolveMcpBridgeCommand` | __export | 71408 |
| `Kst` | `sessionMcpBridgeEntry` | __export | 71420 |
| `eCe` | `runMcpBridge` | __export | 71478 |
| `$st` | `runMcpBridgeCommand` | __export | 71526 |
| `Zb` | `MCP_BRIDGE_SOCKET_ENV` | __export | 71537 |
| `K5` | `MCP_BRIDGE_SUBCOMMAND` | __export | 71537 |
| `eQ` | `MCP_BRIDGE_TOKEN_ENV` | __export | 71537 |
| `oot` | `runSpineCommand` | __export | 71710 |
| `fCe` | `parseSpineArgs` | __export | 71739 |
| `pCe` | `executeSpine` | __export | 71748 |
| `Aot` | `spineParamsToArgs` | __export | 71756 |
| `BT` | `SpineCommandError` | __export | 72244 |
| `u0` | `createStdioDaemonClient` | inferred | 77139 |
| `Oot` | `isInstallTargetFilePath` | __export | 78830 |
| `wot` | `parseRootCli` | __export | 78834 |
| `QCe` | `defaultExistingDaemonChoice` | __export | 78888 |
| `Lot` | `parseExistingDaemonChoice` | __export | 78892 |
| `Mot` | `inferOnboardConfigFromProbe` | __export | 78897 |
| `tC` | `readOption` | __export | 78905 |
| `xot` | `readCliPackageVersion` | __export | 78936 |
| `vCe` | `printHelp` | __export | 78940 |
| `Uot` | `parseRestartArgs` | __export | 79057 |
| `Pot` | `parseLogsArgs` | __export | 79089 |
| `Got` | `reasonlessRestartRefusal` | __export | 79103 |
| `Hot` | `restartWakeReport` | __export | 79109 |
| `Yot` | `isDetachedUpgradeWorker` | __export | 79127 |
| `Vot` | `isDetachedRestartWorker` | __export | 79131 |
| `Kot` | `parseUpgradeArgs` | __export | 79352 |
| `Jot` | `runUpgradeChannelPhase` | __export | 79378 |
| `zot` | `runUpgradeCommand` | inferred | 79461 |
| `$ot` | `runChannelCommand` | inferred | 79570 |
| `jot` | `channelVerbInSession` | __export | 79711 |
| `Xot` | `renderChannelNotInstalled` | __export | 79715 |
| `bCe` | `runDeclaredChannelVerb` | __export | 79718 |
| `Zot` | `main` | __export | 79728 |
