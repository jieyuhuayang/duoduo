# duoduo 首字符还原：符号名映射表（cli）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_cli.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_cli.json` 记录）。“原行号”指反混淆后的 `cli.pretty.js`。

共 88 个一等公民符号，覆盖 1 个子系统。基于 `@openduo/duoduo` v0.9.0。

## all

| minified | 还原名 | 来源 | pretty 行 |
|---|---|---|---|
| `Tc` | `resolveHostEnvFilePath` | inferred | 2549 |
| `J3` | `readDaemonTokenFromEnvFile` | inferred | 2655 |
| `z3` | `writeDaemonTokenToEnvFile` | inferred | 2667 |
| `Zm` | `initCliHostEnvKeysModule` | inferred | 2700 |
| `d6` | `resolveRestartReasonFilePath` | inferred | 2788 |
| `g6` | `writeRestartReasonFile` | inferred | 2791 |
| `E6` | `clearOwnRestartReasonFile` | inferred | 2794 |
| `nB` | `plistPath` | __export | 24611 |
| `ah` | `getUid` | __export | 24614 |
| `rB` | `plistProgramArgumentsFor` | __export | 24633 |
| `cee` | `generatePlist` | __export | 24649 |
| `iB` | `resolveLauncherBundle` | __export | 24679 |
| `jF` | `plistProgramArguments` | __export | 24700 |
| `XF` | `withProgramArguments` | __export | 24705 |
| `ZF` | `installedPlist` | __export | 24708 |
| `Hu` | `isServiceLoaded` | __export | 24715 |
| `np` | `getLaunchdPid` | __export | 24723 |
| `eU` | `installAndLoad` | __export | 24738 |
| `sB` | `loadPlist` | __export | 24741 |
| `tU` | `kickstart` | __export | 24770 |
| `g1` | `unload` | __export | 24774 |
| `nU` | `uninstall` | __export | 24780 |
| `tB` | `PLIST_LABEL` | __export | 24785 |
| `g3e` | `generateDaemonTokenHex` | inferred | 25252 |
| `Cee` | `createDaemonToken` | inferred | 25255 |
| `AU` | `restartDaemonWithReason` | inferred | 25266 |
| `Iee` | `notifyRestartWakeTargets` | inferred | 25312 |
| `dB` | `defaultCallerVerdict` | __export | 25735 |
| `v3e` | `runSessionSubcommand` | __export | 25741 |
| `Gee` | `sessionHelpText` | inferred | 25788 |
| `L3e` | `renderSessionMainColumn` | inferred | 25842 |
| `zee` | `renderSessionList` | __export | 25846 |
| `$ee` | `parseAliasArgs` | __export | 25940 |
| `U3e` | `runSessionAliasCommand` | inferred | 25968 |
| `G3e` | `runSessionNotifyCommand` | inferred | 26083 |
| `jee` | `renderCompactResult` | __export | 26322 |
| `Xee` | `renderConfigResult` | __export | 26694 |
| `l5` | `jobHelp` | __export | 68383 |
| `W_e` | `parseJobCli` | __export | 68388 |
| `K_e` | `renderJobList` | __export | 68485 |
| `J_e` | `renderJobRead` | __export | 68494 |
| `z_e` | `renderInterruptReceipt` | __export | 68514 |
| `Mb` | `renderRpcError` | __export | 68525 |
| `tst` | `runJobSubcommand` | __export | 68537 |
| `d5` | `dashboardHelp` | __export | 68632 |
| `ehe` | `parseDashboardCli` | __export | 68637 |
| `the` | `renderShare` | __export | 68730 |
| `nhe` | `viewerLimitWarning` | __export | 68735 |
| `ihe` | `renderStatus` | __export | 68742 |
| `she` | `renderShareRpcError` | __export | 68759 |
| `ohe` | `renderStop` | __export | 68763 |
| `sst` | `runDashboardSubcommand` | __export | 68769 |
| `ast` | `runPromptsSubcommand` | __export | 68955 |
| `Yot` | `runMemoryCommand` | __export | 70953 |
| `dCe` | `resolveMcpBridgeCommand` | __export | 71458 |
| `$ot` | `sessionMcpBridgeEntry` | __export | 71470 |
| `gCe` | `runMcpBridge` | __export | 71528 |
| `Zot` | `runMcpBridgeCommand` | __export | 71576 |
| `oQ` | `MCP_BRIDGE_SOCKET_ENV` | __export | 71587 |
| `iG` | `MCP_BRIDGE_SUBCOMMAND` | __export | 71587 |
| `aQ` | `MCP_BRIDGE_TOKEN_ENV` | __export | 71587 |
| `lat` | `runSpineCommand` | __export | 71760 |
| `BCe` | `parseSpineArgs` | __export | 71789 |
| `bCe` | `executeSpine` | __export | 71798 |
| `uat` | `spineParamsToArgs` | __export | 71806 |
| `LT` | `SpineCommandError` | __export | 72294 |
| `_0` | `createStdioDaemonClient` | inferred | 77374 |
| `Oat` | `isInstallTargetFilePath` | __export | 79098 |
| `wat` | `parseRootCli` | __export | 79102 |
| `KCe` | `defaultExistingDaemonChoice` | __export | 79156 |
| `Lat` | `parseExistingDaemonChoice` | __export | 79160 |
| `Mat` | `inferOnboardConfigFromProbe` | __export | 79165 |
| `xT` | `readOption` | __export | 79174 |
| `xat` | `readCliPackageVersion` | __export | 79205 |
| `JCe` | `printHelp` | __export | 79209 |
| `Uat` | `parseRestartArgs` | __export | 79331 |
| `Pat` | `reasonlessRestartRefusal` | __export | 79363 |
| `Gat` | `restartWakeReport` | __export | 79369 |
| `Hat` | `isDetachedUpgradeWorker` | __export | 79387 |
| `Yat` | `isDetachedRestartWorker` | __export | 79391 |
| `Wat` | `parseUpgradeArgs` | __export | 79622 |
| `Kat` | `runUpgradeChannelPhase` | __export | 79648 |
| `Jat` | `runUpgradeCommand` | inferred | 79731 |
| `zat` | `runChannelCommand` | inferred | 79850 |
| `$at` | `channelVerbInSession` | __export | 80024 |
| `jat` | `renderChannelNotInstalled` | __export | 80028 |
| `YCe` | `runDeclaredChannelVerb` | __export | 80031 |
| `Xat` | `main` | __export | 80041 |
