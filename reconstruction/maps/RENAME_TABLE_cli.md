# duoduo 首字符还原：符号名映射表（cli）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_cli.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_cli.json` 记录）。“原行号”指反混淆后的 `cli.pretty.js`。

共 81 个一等公民符号，覆盖 1 个子系统。基于 `@openduo/duoduo` v0.8.10。

## all

| minified | 还原名 | 来源 | pretty 行 |
|---|---|---|---|
| `Ic` | `resolveHostEnvFilePath` | inferred | 2549 |
| `w3` | `readDaemonTokenFromEnvFile` | inferred | 2655 |
| `L3` | `writeDaemonTokenToEnvFile` | inferred | 2667 |
| `Xm` | `initCliHostEnvKeysModule` | inferred | 2700 |
| `j3` | `resolveRestartReasonFilePath` | inferred | 2788 |
| `X3` | `writeRestartReasonFile` | inferred | 2791 |
| `Z3` | `clearOwnRestartReasonFile` | inferred | 2794 |
| `jB` | `plistPath` | __export | 24433 |
| `ah` | `getUid` | __export | 24436 |
| `XB` | `plistProgramArgumentsFor` | __export | 24455 |
| `WZ` | `generatePlist` | __export | 24471 |
| `ZB` | `resolveLauncherBundle` | __export | 24501 |
| `GF` | `plistProgramArguments` | __export | 24522 |
| `HF` | `withProgramArguments` | __export | 24527 |
| `YF` | `installedPlist` | __export | 24530 |
| `Gu` | `isServiceLoaded` | __export | 24537 |
| `tp` | `getLaunchdPid` | __export | 24545 |
| `VF` | `installAndLoad` | __export | 24560 |
| `eR` | `loadPlist` | __export | 24563 |
| `qF` | `kickstart` | __export | 24592 |
| `u1` | `unload` | __export | 24596 |
| `WF` | `uninstall` | __export | 24602 |
| `$B` | `PLIST_LABEL` | __export | 24607 |
| `BYe` | `generateDaemonTokenHex` | inferred | 25055 |
| `nee` | `createDaemonToken` | inferred | 25058 |
| `jF` | `restartDaemonWithReason` | inferred | 25069 |
| `ree` | `notifyRestartWakeTargets` | inferred | 25115 |
| `sR` | `defaultCallerVerdict` | __export | 25535 |
| `VYe` | `runSessionSubcommand` | __export | 25541 |
| `Tee` | `sessionHelpText` | inferred | 25588 |
| `KYe` | `renderSessionMainColumn` | inferred | 25642 |
| `vee` | `renderSessionList` | __export | 25646 |
| `Oee` | `parseAliasArgs` | __export | 25740 |
| `XYe` | `runSessionAliasCommand` | inferred | 25768 |
| `e3e` | `runSessionNotifyCommand` | inferred | 25883 |
| `wee` | `renderCompactResult` | __export | 26122 |
| `Lee` | `renderConfigResult` | __export | 26494 |
| `X9` | `jobHelp` | __export | 68183 |
| `R_e` | `parseJobCli` | __export | 68188 |
| `b_e` | `renderJobList` | __export | 68285 |
| `Q_e` | `renderJobRead` | __export | 68294 |
| `v_e` | `renderInterruptReceipt` | __export | 68314 |
| `Rb` | `renderRpcError` | __export | 68325 |
| `Eit` | `runJobSubcommand` | __export | 68337 |
| `t5` | `dashboardHelp` | __export | 68431 |
| `x_e` | `parseDashboardCli` | __export | 68436 |
| `k_e` | `renderShare` | __export | 68529 |
| `F_e` | `viewerLimitWarning` | __export | 68534 |
| `P_e` | `renderStatus` | __export | 68541 |
| `G_e` | `renderShareRpcError` | __export | 68558 |
| `H_e` | `renderStop` | __export | 68562 |
| `_it` | `runDashboardSubcommand` | __export | 68568 |
| `Cit` | `runPromptsSubcommand` | __export | 68754 |
| `not` | `runMemoryCommand` | __export | 70752 |
| `fot` | `runSpineCommand` | __export | 71376 |
| `rCe` | `parseSpineArgs` | __export | 71405 |
| `iCe` | `executeSpine` | __export | 71414 |
| `mot` | `spineParamsToArgs` | __export | 71422 |
| `OT` | `SpineCommandError` | __export | 71910 |
| `u0` | `createStdioDaemonClient` | inferred | 76990 |
| `Fot` | `isInstallTargetFilePath` | __export | 78714 |
| `Uot` | `parseRootCli` | __export | 78718 |
| `SCe` | `defaultExistingDaemonChoice` | __export | 78769 |
| `Pot` | `parseExistingDaemonChoice` | __export | 78773 |
| `Got` | `inferOnboardConfigFromProbe` | __export | 78778 |
| `LT` | `readOption` | __export | 78787 |
| `Hot` | `readCliPackageVersion` | __export | 78818 |
| `TCe` | `printHelp` | __export | 78822 |
| `qot` | `parseRestartArgs` | __export | 78944 |
| `Wot` | `reasonlessRestartRefusal` | __export | 78976 |
| `Kot` | `restartWakeReport` | __export | 78982 |
| `Jot` | `isDetachedUpgradeWorker` | __export | 79000 |
| `zot` | `isDetachedRestartWorker` | __export | 79004 |
| `Xot` | `parseUpgradeArgs` | __export | 79235 |
| `Zot` | `runUpgradeChannelPhase` | __export | 79261 |
| `eat` | `runUpgradeCommand` | inferred | 79344 |
| `tat` | `runChannelCommand` | inferred | 79463 |
| `nat` | `channelVerbInSession` | __export | 79637 |
| `rat` | `renderChannelNotInstalled` | __export | 79641 |
| `_Ce` | `runDeclaredChannelVerb` | __export | 79644 |
| `iat` | `main` | __export | 79654 |
