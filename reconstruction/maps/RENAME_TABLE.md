# duoduo 首字符还原：符号名映射表（daemon）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_daemon.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_daemon.json` 记录）。“原行号”指反混淆后的 `daemon.pretty.js`。“首见版本”是 npm 上最早含有该声明的发行版（`maps/history_daemon.json`，由 `tools/history.sh` 逐版本配对得出）。

共 971 个一等公民符号，覆盖 13 个子系统。基于 `@openduo/duoduo` v0.9.0。

## 00-daemon-entry

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `qq` | `isChannelSentParams` | inferred | 33023 | v0.8.10 |
| `rde` | `setSessionArchivedListener` | inferred | 33690 | v0.5.0 |
| `sT` | `statusPath` | inferred, historical export (v0.2.0..v0.3.7) | 34314 | v0.2.0 |
| `r2` | `buildInitialStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34318 | v0.2.0 |
| `i2` | `writeStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34345 | v0.2.0 |
| `Yv` | `readStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34348 | v0.2.0 |
| `cl` | `updateStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34356 | v0.2.0 |
| `Ype` | `setSessionFileChangedListener` | inferred | 36916 | v0.5.0 |
| `W2` | `replaceSessionIndexEntry` | inferred | 38292 | v0.5.0 |
| `Ame` | `createVoidAwareAttachmentCallbacks` | inferred | 38322 | v0.8.4 |
| `Np` | `createSessionMcpRegistry` | inferred | 64953 | v0.9.0 |
| `hyt` | `daemonRestartReasonPath` | inferred | 68398 | v0.6.2 |
| `iEe` | `claimDaemonRestartReason` | inferred | 68401 | v0.6.2 |
| `oEe` | `setPendingRestartReason` | inferred | 68427 | v0.6.2 |
| `sEe` | `getPendingRestartReason` | inferred | 68431 | v0.8.0 |
| `lEe` | `renderRestartWakeMessage` | inferred | 68473 | v0.8.0 |
| `SJ` | `resolveRuntimeWriterLockPath` | inferred | 91696 | v0.2.0 |
| `Iyt` | `isProcessAliveByPid` | inferred | 91700 | v0.2.0 |
| `Tyt` | `computeHostBootId` | inferred | 91710 | v0.3.0 |
| `_Ee` | `getCachedHostBootId` | inferred | 91727 | v0.3.0 |
| `Pyt` | `isRuntimeWriterLockStale` | inferred | 91731 | v0.2.0 |
| `kJ` | `readRuntimeWriterLockFile` | inferred | 91735 | v0.2.0 |
| `xJ` | `acquireRuntimeWriterLock` | inferred | 91743 | v0.2.0 |
| `bEe` | `refreshRuntimeWriterLockHeartbeat` | inferred | 91791 | v0.2.0 |
| `ZO` | `releaseRuntimeWriterLock` | inferred | 91796 | v0.2.0 |
| `TIe` | `registerSessionMcpRoute` | inferred | 94368 | v0.9.0 |
| `AAe` | `readEnvIntegerOrFallback` | inferred | 95488 | v0.2.0 |
| `pIt` | `computeRuntimeId` | inferred | 95668 | v0.2.0 |
| `vIt` | `reconcileMainSession` | __export | 95927 | v0.8.7 |
| `xIt` | `deliverDaemonRestartWakes` | __export | 96215 | v0.8.0 |
| `DIt` | `parseHostHeaderHostname` | inferred | 97000 | v0.7.0 |
| `MIt` | `parseOriginHostname` | inferred | 97010 | v0.7.0 |
| `UIt` | `createDaemon` | __export | 97060 | v0.2.0 |
| `zIt` | `shutdownDaemon` | __export | 98243 | v0.8.10 |
| `qIt` | `main` | __export | 98246 | v0.2.0 |

## 01-spine-wal

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Is` | `iterateStreamLines` | inferred | 33232 | v0.8.0 |
| `Qi` | `stringifyJsonlRecord` | inferred | 33266 | v0.8.0 |
| `sl` | `memoizeIndexLoad` | inferred | 33273 | v0.8.0 |
| `al` | `isIndexLoadStillCurrent` | inferred | 33278 | v0.8.0 |
| `kt` | `writeFileAtomic` | inferred | 33290 | v0.2.0 |
| `Zt` | `writeJsonFileAtomic` | inferred | 33306 | v0.2.0 |
| `De` | `ensureDirectoryExists` | inferred | 33319 | v0.2.0 |
| `rnt` | `enqueuePartitionAppend` | inferred | 33425 | v0.2.0 |
| `int` | `generateSpineEventId` | inferred | 33430 | v0.2.0 |
| `Rh` | `formatEventPartitionName` | inferred | 33434 | v0.2.0 |
| `on` | `createSpineEvent` | inferred | 33438 | v0.2.0 |
| `snt` | `appendEventToPartition` | inferred | 33445 | v0.2.0 |
| `zv` | `resolveEventIdIndexPath` | inferred | 33468 | v0.2.0 |
| `ant` | `appendEventIdIndexEntry` | inferred | 33471 | v0.2.0 |
| `sn` | `atomicAppendEvent` | inferred | 33480 | v0.2.0 |
| `zo` | `readEventById` | inferred | 33489 | v0.3.1 |
| `unt` | `readEventAtIndexedOffset` | inferred | 33497 | v0.3.1 |
| `lnt` | `scanPartitionsForEventId` | inferred | 33515 | v0.2.0 |
| `qv` | `lookupEventIdIndexEntry` | inferred | 33532 | v0.2.0 |
| `cnt` | `getOrCreateEventIdIndexCache` | inferred | 33546 | v0.2.0 |
| `dnt` | `isUsableEventIndexEntry` | inferred | 33556 | v0.8.2 |
| `fnt` | `loadEventIdIndex` | inferred | 33559 | v0.2.0 |
| `Xce` | `findEventInPartitionFile` | inferred | 33596 | v0.8.0 |
| `Qce` | `readSpineIndexRetentionDays` | inferred | 33610 | v0.8.0 |
| `ede` | `pruneEventIdIndexByRetention` | inferred | 33616 | v0.8.0 |
| `qo` | `initSpineEventLogModule` | inferred | 33658 | v0.8.0 |
| `Lnt` | `resolveConsumerOffsetPath` | inferred | 34289 | v0.2.0 |
| `Fnt` | `writeConsumerOffsetFile` | inferred | 34292 | v0.2.0 |
| `ll` | `advanceConsumerWatermark` | inferred | 34295 | v0.2.0 |
| `rT` | `spineEventDedupStore` | inferred | 89510 | v0.2.0 |
| `iT` | `computeDedupKey` | inferred | 89570 | v0.2.0 |
| `gw` | `loadRegistryDedupStore` | inferred | 89733 | v0.2.0 |
| `EJ` | `readPartitionByteRange` | inferred | 91810 | v0.8.2 |
| `xEe` | `iteratePartitionLinesBackward` | inferred | 91822 | v0.8.2 |
| `$yt` | `resolveTailCursorEndOffset` | inferred | 91834 | v0.8.2 |
| `vEe` | `readPartitionTail` | inferred | 91849 | v0.8.2 |
| `EEe` | `readSpineTail` | inferred | 91888 | v0.3.2 |
| `Ckt` | `shouldKeepRouteDeliverEvent` | inferred | 95337 | v0.8.4 |
| `eTe` | `stripSpineEventToEnvelope` | inferred | 95341 | v0.8.4 |
| `Akt` | `redactSpineEventForExternal` | inferred | 95355 | v0.8.4 |
| `Okt` | `checkReservedRecordSource` | inferred | 95400 | v0.8.4 |
| `rTe` | `recordExternalSpineEvent` | inferred | 95411 | v0.8.4 |

## 02-gateway-rpc

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Mv` | `isJsonRpcRequest` | inferred | 32829 | v0.2.0 |
| `$e` | `isRecord` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 32835 | v0.2.0 |
| `bi` | `isOptionalString` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 32839 | v0.2.0 |
| `Oq` | `initProtocolEffortModule` | inferred, published source (@openduo/protocol@0.8.4 effort.ts) | 32849 | v0.8.0 |
| `dI` | `isSystemRuntimeInfo` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32854 | v0.2.0 |
| `fI` | `isRuntimeInfoParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32858 | v0.2.0 |
| `pI` | `isSessionArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32865 | v0.5.0 |
| `Nq` | `isSessionListKind` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32869 | v0.5.4 |
| `mI` | `isSessionListParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32873 | v0.5.4 |
| `hI` | `isSessionSetAliasParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32877 | v0.5.4 |
| `gI` | `isSessionWakeParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32881 | v0.8.2 |
| `yI` | `isSessionNotifyParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32885 | v0.5.4 |
| `_I` | `isSessionModelParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32889 | v0.8.0 |
| `bI` | `isSessionEffortParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32893 | v0.8.0 |
| `vI` | `isSessionCompactParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32897 | v0.5.8 |
| `wI` | `isSessionConfigParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32901 | v0.5.10 |
| `Htt` | `isNonEmptyText` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32913 | v0.8.4 |
| `Dq` | `unknownKeyProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32917 | v0.8.4 |
| `zce` | `textKeysProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32922 | v0.8.4 |
| `vh` | `renderParamsProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32930 | v0.8.4 |
| `qce` | `describeConversationProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32937 | v0.8.4 |
| `Mq` | `describeMemoryReadProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32941 | v0.8.4 |
| `jq` | `describeSpineCatProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32945 | v0.8.4 |
| `Lq` | `describeSpineRecordProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32957 | v0.8.4 |
| `Fq` | `initProtocolSystemModule` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32960 | v0.7.1 |
| `Uq` | `isModelRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32987 | v0.8.4 |
| `EI` | `isChannelIngressParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32991 | v0.2.0 |
| `RI` | `isChannelFileUploadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32995 | v0.2.0 |
| `II` | `isChannelFileDownloadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32999 | v0.2.0 |
| `Sh` | `isChannelPullParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33003 | v0.2.0 |
| `TI` | `isChannelCommandParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33007 | v0.2.0 |
| `PI` | `isChannelAckParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33011 | v0.2.0 |
| `$I` | `isChannelDescribeParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33015 | v0.5.0 |
| `CI` | `isChannelSpawnParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33019 | v0.5.0 |
| `Wtt` | `isAttachmentArray` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33027 | v0.2.0 |
| `Jtt` | `isChannelCapabilities` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33031 | v0.2.0 |
| `Gtt` | `isMimePattern` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33038 | v0.2.0 |
| `Bce` | `initChannelProtocolModule` | inferred | 33041 |  |
| `AI` | `isJobCreateParams` | inferred | 33052 | v0.2.0 |
| `OI` | `isJobGetParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33056 | v0.2.0 |
| `NI` | `isJobListParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33060 | v0.2.0 |
| `DI` | `isJobArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33064 | v0.8.2 |
| `MI` | `isJobRescheduleParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33068 | v0.8.2 |
| `jI` | `isJobInterruptParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33072 | v0.8.2 |
| `Vce` | `initProtocolJobModule` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33075 | v0.7.1 |
| `LI` | `isSystemStatusParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33084 |  |
| `FI` | `isSystemConfigParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33088 |  |
| `UI` | `isSpineTailParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33092 | v0.3.2 |
| `zI` | `isSpineActivityParams` | inferred | 33096 | v0.8.9 |
| `Bq` | `isDashboardShareStopParams` | inferred, published source (@openduo/protocol@0.8.10 dashboard.ts) | 33100 | v0.8.10 |
| `qI` | `isDashboardShareParams` | inferred | 33104 | v0.8.9 |
| `Wh` | `isValidChannelId` | inferred | 37168 | v0.2.0 |
| `Jh` | `assertValidChannelId` | inferred | 37172 | v0.2.0 |
| `Cs` | `readChannelDescriptor` | inferred | 37212 | v0.2.0 |
| `pst` | `generateOutboxRecordId` | inferred | 37399 | v0.2.0 |
| `pw` | `resolveOutboxRecordPath` | inferred | 37403 | v0.2.0 |
| `iu` | `createOutboxRecord` | inferred | 37407 | v0.2.0 |
| `ou` | `persistOutboxRecord` | inferred | 37439 | v0.2.0 |
| `L2` | `indexOutboxRecordByEventId` | inferred | 37445 | v0.2.0 |
| `su` | `readOutboxRecord` | inferred | 37453 | v0.2.0 |
| `mw` | `listAllOutboxRecords` | inferred | 37478 | v0.2.0 |
| `Kh` | `findOutboxRecordByEventId` | inferred | 37510 | v0.2.0 |
| `Gf` | `recordOutboxDeliveryAttempt` | inferred | 37518 | v0.2.0 |
| `F2` | `resolveOutboxByEventIndexPath` | inferred | 37542 | v0.2.0 |
| `ume` | `resolveOutboxSentIdsPath` | inferred | 37546 | v0.2.0 |
| `gst` | `getOutboxByEventIndexCache` | inferred | 37550 | v0.2.0 |
| `yst` | `loadOutboxByEventIndex` | inferred | 37559 | v0.2.0 |
| `_st` | `appendOutboxByEventIndexEntry` | inferred | 37576 | v0.2.0 |
| `Zh` | `recordOutboxSentId` | inferred | 37606 | v0.2.0 |
| `ET` | `resolveOutboxReplayDir` | inferred | 37612 | v0.3.0 |
| `bst` | `sanitizeReplayFileSegment` | inferred | 37616 | v0.3.0 |
| `As` | `resolveOutboxReplayFilePath` | inferred | 37620 | v0.3.0 |
| `U2` | `resolveOutboxByIdIndexPath` | inferred | 37631 | v0.3.0 |
| `ha` | `lookupOutboxByIdIndexEntry` | inferred | 37683 | v0.3.0 |
| `xst` | `ensureOutboxRecordInReplay` | inferred | 37736 | v0.3.0 |
| `RT` | `backfillOutboxByIdIndexFromReplay` | inferred | 37908 | v0.3.0 |
| `Oc` | `resolveOutboxPendingQueuePath` | inferred | 37944 | v0.3.1 |
| `Ist` | `hasUnqueuedPendingOutboxRecords` | inferred | 37994 | v0.3.1 |
| `$st` | `appendOutboxPendingQueueRecord` | inferred | 38042 | v0.3.1 |
| `vme` | `listRetryableOutboxRecords` | inferred | 38063 | v0.3.1 |
| `Go` | `initOutboxStoreModule` | inferred | 38081 | v0.2.0 |
| `Xh` | `refreshSessionIndexEntry` | inferred | 38300 | v0.5.4 |
| `Ome` | `listVoidChannelSessions` | inferred | 38334 | v0.8.4 |
| `AT` | `writeVoidSessionOutboxRecord` | inferred | 38346 | v0.8.4 |
| `Pke` | `updateDeliveryCursorFile` | inferred | 66618 | v0.5.6 |
| `Xht` | `hashDeliveryCursorKey` | inferred | 66635 | v0.2.0 |
| `Cke` | `resolveDeliveryCursorPath` | inferred | 66639 | v0.2.0 |
| `ak` | `loadDeliveryCursorWithTelemetry` | inferred | 66642 | v0.2.0 |
| `Ake` | `readDeliveryCursorFile` | inferred | 66651 | v0.8.0 |
| `WW` | `advanceOptimisticDeliveryCursor` | inferred | 66694 | v0.3.0 |
| `lk` | `readOutboxRecordsPastCursor` | inferred | 66794 | v0.2.0 |
| `Dke` | `replayOutboxBacklogToSubscriber` | inferred | 66852 | v0.2.0 |
| `Fke` | `listSessionDeliveryCursors` | inferred | 66888 | v0.8.2 |
| `SO` | `readLatestDeliveryCursorUpdate` | inferred | 66938 | v0.8.2 |
| `fd` | `hasNonEmptyDisplayName` | inferred | 67084 | v0.5.4 |
| `lgt` | `filterDeliverableSessions` | inferred | 67128 | v0.8.4 |
| `Rgt` | `isPlainObjectRecord` | inferred | 67409 | v0.8.4 |
| `qs` | `deliverRouteEventToSession` | inferred | 67412 | v0.2.0 |
| `Ky` | `DAEMON_TOKEN_ENV_KEY` | __export | 71455 |  |
| `kme` | `lookupInjectionPrompt` | inferred | 89700 | v0.5.7 |
| `qme` | `readRoutingTarget` | inferred | 89739 | v0.2.0 |
| `Jme` | `canonicalizeGatewayCommand` | inferred | 89752 | v0.2.0 |
| `OT` | `parseInjectionPromptCommand` | inferred | 89765 | v0.5.7 |
| `Gme` | `expandInjectionPromptCommand` | inferred | 89781 | v0.5.7 |
| `hw` | `parseGatewayCommandText` | inferred | 89790 | v0.2.0 |
| `eB` | `classifyGatewayCommandIntent` | inferred | 89806 | v0.2.0 |
| `Wst` | `resolveRoutingTarget` | inferred | 89819 | v0.2.0 |
| `Kme` | `ingestChannelMessage` | inferred | 89825 | v0.2.0 |
| `yw` | `ingestChannelCommand` | inferred | 89850 | v0.2.0 |
| `Zme` | `appendBeforeExecuteGateway` | inferred | 89878 | v0.2.0 |
| `Yme` | `probeEventsAppendable` | inferred | 90029 | v0.2.0 |
| `Jst` | `replyToGatewayCommandEvent` | inferred | 90044 | v0.2.0 |
| `Xst` | `executeGatewayCommand` | inferred | 90167 | v0.2.0 |
| `Qst` | `writeIngressSnapshot` | inferred | 90475 | v0.2.0 |
| `fxe` | `saveChannelUploadToInbox` | inferred | 90541 | v0.2.0 |
| `pxe` | `readFileAsBase64` | inferred | 90565 | v0.2.0 |
| `Ggt` | `sanitizeUploadFileName` | inferred | 90569 | v0.2.0 |
| `Qxe` | `formatSessionAliasCommand` | inferred | 91191 | v0.8.7 |
| `lyt` | `listMainAliasHolderKeys` | inferred | 91197 | v0.8.7 |
| `cyt` | `checkMainAliasCallerAuthority` | inferred | 91201 | v0.8.7 |
| `dyt` | `renderNewMainSessionNotice` | inferred | 91221 | v0.8.7 |
| `fyt` | `renderFormerMainSessionNotice` | inferred | 91226 | v0.8.7 |
| `gJ` | `deliverMainRoleNoticeSafely` | inferred | 91230 | v0.8.7 |
| `eEe` | `announceMainSessionChange` | inferred | 91244 | v0.8.7 |
| `GO` | `setSessionAliasAndReindex` | inferred | 91253 | v0.5.4 |
| `tEe` | `setSessionAliasWithMainRole` | inferred | 91270 | v0.8.7 |
| `pyt` | `renderAmbiguousMainAliasNotice` | inferred | 91306 | v0.8.7 |
| `nEe` | `reconcileMainSessionAtBoot` | inferred | 91310 | v0.8.7 |
| `vJ` | `createSessionSubscriptionRegistry` | inferred | 91504 | v0.2.0 |
| `REe` | `readSpineActivityWindow` | inferred | 91959 | v0.8.9 |
| `bd` | `MemoryReadRpcError` | inferred | 91996 | v0.8.4 |
| `eRe` | `isPathInsideBaseDir` | inferred | 91998 | v0.8.4 |
| `tRe` | `readMemoryFileForRpc` | inferred | 92002 | v0.8.4 |
| `SN` | `TAILCAT_PINNED_VERSION` | inferred | 92049 |  |
| `nRe` | `DASHBOARD_SHARE_DEFAULT_TTL_MINUTES` | inferred | 92051 |  |
| `Bbt` | `DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS` | inferred | 92052 |  |
| `co` | `DashboardShareError` | inferred | 92058 | v0.8.9 |
| `Hbt` | `generateSharePin` | inferred | 92061 | v0.8.10 |
| `Vbt` | `buildTailcatServeArgs` | inferred | 92065 | v0.8.9 |
| `Jbt` | `buildDashboardShareLinks` | inferred | 92074 | v0.8.9 |
| `Gbt` | `buildDashboardShareUrl` | inferred | 92083 | v0.8.10 |
| `aRe` | `createDashboardShareManager` | inferred | 92150 | v0.8.9 |
| `uRe` | `renderDashboardShareNotice` | inferred | 92274 | v0.8.10 |
| `gRe` | `computeEarliestCreatedMonth` | inferred | 92403 | v0.8.10 |
| `kN` | `createShareRequestCoalescer` | inferred | 92595 | v0.8.10 |
| `xN` | `openDashboardShareListener` | inferred | 92619 | v0.8.10 |
| `ERe` | `openPublicShareListener` | inferred | 92750 | v0.8.10 |
| `PRe` | `describeShareSpineCatProblem` | inferred | 92796 | v0.8.10 |
| `VIe` | `runSpineCatCommand` | inferred | 94831 | v0.8.4 |
| `zp` | `SpineRpcParamsError` | inferred | 95332 | v0.8.4 |
| `nTe` | `runSpineCatRpc` | inferred | 95375 | v0.8.4 |
| `ht` | `JsonRpcInvalidParamsError` | inferred | 95456 | v0.2.0 |
| `wAe` | `bindSessionSourceChannel` | inferred | 95459 | v0.8.4 |
| `kAe` | `DASHBOARD_SHARE_PARAMS_ERROR` | inferred | 95466 |  |
| `xAe` | `READ_ONLY_METHOD_ERROR` | inferred | 95467 |  |
| `EAe` | `assertWsChannelIdentityParams` | inferred | 95473 | v0.2.0 |
| `R3` | `normalizeReturnMask` | inferred | 95605 | v0.2.0 |
| `lIt` | `sessionKeyChannelPrefix` | inferred | 95612 | v0.2.0 |
| `dIt` | `normalizeChannelCapabilityDeclarations` | inferred | 95635 | v0.3.3 |
| `fIt` | `recordChannelCapabilityDeclaration` | inferred | 95645 | v0.2.0 |
| `Kp` | `resolveExistingDirRealpath` | inferred | 95680 | v0.2.0 |
| `OAe` | `ensureAbsoluteWorkspaceDir` | inferred | 95690 | v0.2.0 |
| `RAe` | `resolveIngressWorkspace` | inferred | 95697 | v0.2.0 |
| `gIt` | `describeChannelInstance` | inferred | 95765 | v0.5.0 |
| `yIt` | `archiveSessionIfQuiescent` | inferred | 95832 | v0.5.0 |
| `bIt` | `runSessionSetAliasRpc` | inferred | 95910 | v0.8.7 |
| `NAe` | `buildMainRoleContext` | inferred | 95914 | v0.8.7 |
| `wIt` | `resolveSessionByExactKey` | inferred | 95931 | v0.8.4 |
| `Zp` | `resolveSessionByKeyOrAlias` | inferred | 95943 | v0.5.4 |
| `SIt` | `scheduleSessionWakeRecord` | inferred | 95990 | v0.8.2 |
| `lM` | `deliverExternalSessionNotify` | inferred | 96050 | v0.5.4 |
| `kIt` | `replayIdempotentSessionNotify` | inferred | 96190 | v0.8.4 |
| `EIt` | `readOrSetSessionModel` | inferred | 96240 | v0.8.0 |
| `RIt` | `readOrSetSessionEffort` | inferred | 96270 | v0.8.0 |
| `IIt` | `enqueueSessionCompactCommand` | inferred | 96300 | v0.5.8 |
| `MAe` | `checkChannelRuntimeRebindConflict` | inferred | 96411 | v0.8.3 |
| `PIt` | `applySessionConfigVerb` | inferred | 96420 | v0.5.10 |
| `NIt` | `upsertChannelSpawnDescriptor` | inferred | 96886 | v0.5.0 |
| `jIt` | `isLoopbackBindHost` | __export | 97019 | v0.7.0 |
| `LIt` | `resolveRemoteListenerConfig` | __export | 97026 | v0.7.0 |
| `FIt` | `wsDefaultMaxPayload` | __export | 97052 | v0.8.7 |

## 03-session-actor

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `zt` | `classifySessionKey` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32802 | v0.5.0 |
| `jce` | `isMainSessionCandidate` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32806 | v0.8.7 |
| `Dv` | `resolveMainSession` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32810 | v0.8.7 |
| `Aq` | `initMainSessionAliasModule` | inferred | 32824 | v0.8.7 |
| `Cf` | `moveFileIntoDirectory` | inferred | 33674 | v0.5.6 |
| `Ho` | `hashSessionKey` | inferred | 33694 | v0.2.0 |
| `or` | `resolveSessionDir` | inferred | 33698 | v0.2.0 |
| `gnt` | `resolveSessionsArchiveRoot` | inferred | 33702 | v0.4.5 |
| `Ih` | `resolveArchivedSessionDir` | inferred | 33706 | v0.4.5 |
| `Vo` | `isSessionArchived` | inferred | 33710 | v0.5.6 |
| `Bv` | `resolveSessionInboxDir` | inferred | 33714 | v0.2.0 |
| `ZI` | `resolveSessionMailboxMarkdownPath` | inferred | 33718 | v0.2.0 |
| `ide` | `resolveSessionMailboxDir` | inferred | 33722 | v0.3.1 |
| `Af` | `resolveSessionMailboxPendingDir` | inferred | 33726 | v0.3.1 |
| `Hv` | `resolveSessionMailboxNotesPath` | inferred | 33730 | v0.3.1 |
| `Qa` | `resolveSessionMetaPath` | inferred | 33734 | v0.2.0 |
| `Ts` | `resolveSessionStatePath` | inferred | 33738 | v0.2.0 |
| `Vv` | `listPendingInboxFiles` | inferred | 33748 | v0.5.6 |
| `Wv` | `probeSessionPendingWork` | inferred | 33763 | v0.6.0 |
| `ode` | `rehydrateSessionState` | inferred | 33777 | v0.4.0 |
| `Jv` | `moveSessionDirToArchive` | inferred | 33817 | v0.4.5 |
| `eo` | `runWithSessionMutex` | inferred | 33847 | v0.3.1 |
| `XI` | `tryMarkSessionArchiving` | inferred | 33860 | v0.5.0 |
| `QI` | `clearSessionArchiving` | inferred | 33864 | v0.5.0 |
| `sr` | `isSessionArchiving` | inferred | 33868 | v0.5.0 |
| `Tc` | `assertSessionNotArchiving` | inferred | 33872 | v0.5.0 |
| `da` | `initSessionLockAndArchivingModule` | inferred | 33875 | v0.5.0 |
| `lde` | `isMailboxMergeReadError` | inferred | 33899 |  |
| `t2` | `ensureSessionMailboxPendingDir` | inferred | 33981 | v0.3.1 |
| `pa` | `enqueueSessionInboxLine` | inferred | 33984 | v0.2.0 |
| `tT` | `mergeInboxIntoMailbox` | inferred | 33995 | v0.2.0 |
| `Kv` | `listMailboxPendingItems` | inferred | 34054 | v0.3.1 |
| `Wo` | `deleteMailboxPendingItemsByEventIds` | inferred | 34076 | v0.3.1 |
| `dde` | `removeOrphanMailboxItemFiles` | inferred | 34105 | v0.4.2 |
| `Zv` | `appendSessionMailboxNote` | inferred | 34132 | v0.3.1 |
| `nT` | `renderSessionMailboxFile` | inferred | 34142 | v0.3.1 |
| `Cc` | `isAgyPromptOverrideRefused` | inferred | 36408 | v0.9.0 |
| `zh` | `notifySessionFileChanged` | inferred | 36920 | v0.5.0 |
| `Hf` | `stripUndefinedFieldsDeep` | inferred | 36940 | v0.2.0 |
| `lw` | `isReservedMainAliasChange` | inferred | 36949 | v0.8.7 |
| `qh` | `ensureSessionDescriptorAndStateFiles` | inferred | 36952 | v0.2.0 |
| `Jo` | `readSessionMetaFile` | inferred | 36987 | v0.2.0 |
| `T2` | `updateSessionDisplayName` | inferred | 36996 | v0.5.4 |
| `nt` | `readSessionRuntimeState` | inferred | 37021 | v0.2.0 |
| `Bh` | `readAllSessionStateFiles` | inferred | 37029 | v0.4.0 |
| `Ye` | `patchSessionRuntimeState` | inferred | 37047 | v0.2.0 |
| `Vf` | `mutateSessionRuntimeState` | inferred | 37084 | v0.5.0 |
| `ma` | `clearSessionRuntimeStateField` | inferred | 37120 | v0.5.0 |
| `Or` | `initReservedMainAliasModule` | inferred | 37146 | v0.2.0 |
| `V2` | `isUserVisibleSessionKey` | inferred | 38203 | v0.5.0 |
| `Yh` | `buildSessionIndexFromDisk` | inferred | 38206 | v0.5.0 |
| `Pme` | `createEmptySessionIndex` | inferred | 38216 | v0.5.0 |
| `$me` | `buildSessionIndexEntry` | inferred | 38220 | v0.5.0 |
| `Cme` | `createMapBackedSessionIndex` | inferred | 38245 | v0.5.0 |
| `Qh` | `resolveSessionChannelRuntime` | inferred | 38309 | v0.8.4 |
| `ml` | `isVoidRuntimeSession` | inferred | 38317 | v0.8.4 |
| `Kf` | `initVoidRuntimeModule` | inferred | 38363 | v0.8.4 |
| `Z2` | `readAllSessionSummaries` | __export | 38532 | v0.2.0 |
| `QC` | `initCallerSessionEnvModule` | inferred | 56518 | v0.8.4 |
| `gA` | `issueWorkerToolContextToken` | inferred | 57395 | v0.8.0 |
| `yA` | `initWorkerToolContextModule` | inferred | 57406 | v0.8.0 |
| `DSe` | `assertJobWorkspaceUsable` | inferred | 63106 | v0.5.5 |
| `zSe` | `extractJobSdkConfig` | inferred | 63243 | v0.6.2 |
| `EO` | `listSessionIndexSummaries` | inferred | 67100 | v0.5.4 |
| `Hke` | `formatViewSessionsListLine` | inferred | 67148 | v0.8.2 |
| `fgt` | `renderActiveSessionsListing` | inferred | 67152 | v0.8.2 |
| `pgt` | `renderViewSessionDetail` | inferred | 67167 | v0.8.2 |
| `Oy` | `runViewSessionsTool` | inferred | 67185 | v0.2.0 |
| `fk` | `initViewSessionsToolModule` | inferred | 67197 | v0.8.2 |
| `mEe` | `archiveSessionDirUnlessAlreadyArchiving` | inferred | 68484 | v0.5.6 |
| `hEe` | `archiveSessionAndArtifacts` | inferred | 68500 | v0.5.0 |
| `dEe` | `readStateSourceChannelId` | inferred | 68641 | v0.5.0 |
| `pEe` | `listArchivedCopiesNewestFirst` | inferred | 68662 | v0.5.0 |
| `RTe` | `archiveLegacyRegistrySessionsDir` | __export | 72553 | v0.5.0 |
| `ATe` | `extractUrlHost` | inferred | 72835 | v0.7.0 |
| `LTe` | `acquireSessionDrainLock` | inferred | 73053 | v0.2.0 |
| `FTe` | `refreshSessionDrainLockHeartbeat` | inferred | 73076 | v0.2.0 |
| `UTe` | `releaseSessionDrainLock` | inferred | 73081 | v0.2.0 |
| `CK` | `resolveSessionDrainLockPath` | inferred | 73093 | v0.2.0 |
| `zTe` | `readDrainLockFile` | inferred | 73096 | v0.2.0 |
| `yPe` | `drainSessionMailbox` | inferred | 73523 | v0.2.0 |
| `mo` | `classifySessionKeyOrUnknown` | inferred | 74620 | v0.3.0 |
| `jxt` | `clearPendingGatewayNotice` | inferred | 74973 | v0.2.0 |
| `Lxt` | `setPendingInterruptedContext` | inferred | 74976 | v0.2.0 |
| `Fxt` | `clearPendingInterruptedContext` | inferred | 74982 | v0.2.0 |
| `Uxt` | `clearPendingSkipRewind` | inferred | 74985 | v0.2.0 |
| `c_` | `buildSessionInfoFromState` | inferred | 75532 | v0.2.0 |
| `dEt` | `classifySessionPlane` | inferred | 75578 | v0.2.0 |
| `MPe` | `requestPiWorkerCatalog` | inferred | 75885 | v0.8.0 |
| `ex` | `resolvePiAgentDir` | inferred | 76349 | v0.8.0 |
| `tx` | `readPiAgentSettings` | inferred | 76353 | v0.8.0 |
| `UPe` | `selectInstructionsFingerprint` | inferred | 76379 | v0.8.0 |
| `QK` | `canonicalizeJsonValue` | inferred | 76383 | v0.8.0 |
| `zPe` | `buildPiConfigSignature` | inferred | 76392 | v0.8.0 |
| `fCe` | `stringifyExecutionToolInput` | inferred | 82695 | v0.2.0 |
| `pCe` | `computeStreamEventDedupKey` | inferred | 82705 | v0.2.0 |
| `mCe` | `buildSessionExecutionPayload` | inferred | 82709 | v0.2.0 |
| `bx` | `channelKindFromSessionKey` | inferred | 82739 | v0.2.0 |
| `yCe` | `listDefaultClaudeToolNames` | inferred | 82752 | v0.2.0 |
| `t3` | `inferActorOriginFromSessionKey` | inferred | 82756 | v0.4.0 |
| `_Ce` | `classifySessionPoolKind` | inferred | 82768 | v0.2.0 |
| `bCe` | `isAvailableWorkspacePath` | inferred | 82772 | v0.2.0 |
| `P_` | `SESSION_SCHEMA_VERSION` | __export | 82780 |  |
| `vCe` | `createJobSessionFinalizer` | inferred | 82785 | v0.8.0 |
| `Ex` | `computeInstructionsFingerprint` | __export | 84874 | v0.4.5 |
| `g3` | `computeNonBoardInstructionsFingerprint` | __export | 84883 | v0.5.10 |
| `QD` | `diffStreamingConfigSignature` | __export | 84890 | v0.5.10 |
| `KCe` | `computeMissionFingerprint` | __export | 84923 | v0.5.1 |
| `eM` | `runInstructionsFingerprintGuard` | __export | 84928 | v0.4.5 |
| `YCe` | `collectInstructionsInputs` | inferred | 85082 | v0.5.1 |
| `Rx` | `initInstructionsFingerprintModule` | inferred | 85117 | v0.2.0 |
| `y3` | `narrowToModelSettableAdapter` | inferred | 85131 | v0.8.0 |
| `_3` | `computeStreamingConfigSignature` | inferred | 85135 | v0.8.0 |
| `tM` | `readLiveStreamContextToken` | inferred | 85153 | v0.8.0 |
| `b3` | `isLiveStreamRebuildRequired` | inferred | 85163 | v0.8.0 |
| `nM` | `flagStreamRecreationOnModelReject` | inferred | 85169 | v0.8.0 |
| `QCe` | `createModelCommandResolvers` | inferred | 85187 | v0.8.0 |
| `xRt` | `recordPendingInterruptMarker` | inferred | 85326 | v0.8.2 |
| `rAe` | `prependPendingInterruptMarker` | inferred | 85348 | v0.8.2 |
| `oM` | `interruptActorQuery` | inferred | 85369 | v0.8.0 |
| `v3` | `triggerDeferredPreempt` | inferred | 85373 | v0.8.0 |
| `Ix` | `requestBoundaryAwarePreempt` | inferred | 85382 | v0.8.0 |
| `iAe` | `snapshotInflightEventIds` | inferred | 85391 | v0.8.0 |
| `Gp` | `teardownStreamingSession` | inferred | 85396 | v0.8.0 |
| `w3` | `waitForWakeOrIdleTimeout` | inferred | 85411 | v0.8.0 |
| `Tx` | `shutdownActorRuntimeAdapter` | inferred | 85425 | v0.8.0 |
| `k3` | `memoizeAvailabilityProbeUntilOk` | inferred | 86190 | v0.8.3 |
| `ARt` | `createSessionManager` | __export | 86197 | v0.2.0 |
| `VRt` | `createMetaSession` | __export | 88439 | v0.2.0 |
| `WRt` | `sweepTombstonedSessionRecords` | __export | 89060 | v0.5.6 |
| `md` | `resolveMainSessionFromIndex` | inferred | 91187 | v0.8.7 |
| `Syt` | `IDLE_COMPACT_FIRE_CAP_PER_SWEEP` | inferred | 91343 |  |
| `gEe` | `createIdleCompactSweeper` | inferred | 91345 | v0.5.10 |
| `$3` | `resolvePreemptFromCommandText` | inferred | 95617 | v0.2.0 |
| `mIt` | `classifySessionPlaneByKey` | inferred | 95673 | v0.2.0 |
| `DAe` | `resolveIsolatedPlaneKind` | inferred | 95986 | v0.8.2 |

## 04-cognition-prompt

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `LS` | `resolveMetaPromptText` | __export | 56897 | v0.2.0 |
| `u6` | `resolveRolePromptText` | __export | 56908 | v0.8.7 |
| `cA` | `composeIdentityLayer` | __export | 56919 | v0.8.7 |
| `Ndt` | `renderJobAcceptanceBlock` | inferred | 56926 | v0.8.0 |
| `Ove` | `renderJobMissionBlock` | __export | 56932 | v0.4.5 |
| `Nve` | `renderPromptLayers` | __export | 56939 | v0.7.1 |
| `ay` | `buildSystemPromptForChannelConfig` | __export | 56966 | v0.2.0 |
| `wy` | `formatLocalTimestampWithZone` | inferred | 63742 | v0.5.0 |
| `GSe` | `extractSystemPromptAppend` | __export | 63932 | v0.4.4 |
| `aEe` | `decideRestartHintInjection` | inferred | 68439 | v0.5.2 |
| `uEe` | `renderDaemonRestartHint` | inferred | 68468 | v0.5.2 |
| `KTe` | `decideBoardUpdatedInjection` | inferred | 73310 | v0.5.10 |
| `ZTe` | `renderBoardUpdatedHint` | inferred | 73334 | v0.5.10 |
| `hPe` | `projectJobPromptContext` | inferred | 73389 | v0.8.0 |
| `Bt` | `escapeXmlText` | inferred | 74601 | v0.2.0 |
| `Rxt` | `renderJobCompleteReceiptGuidance` | inferred | 74624 | v0.4.0 |
| `FK` | `extractStandInOwnerInfo` | inferred | 74632 | v0.8.7 |
| `UK` | `renderForOwnerAttribute` | inferred | 74638 | v0.8.7 |
| `bPe` | `describeStandInJobOwner` | inferred | 74642 | v0.8.7 |
| `Ixt` | `renderJobFailureNotification` | inferred | 74650 | v0.4.0 |
| `yD` | `renderMailboxEventPrompt` | inferred | 74686 | v0.2.0 |
| `Pxt` | `renderSkipRewindBlock` | inferred | 74771 | v0.2.0 |
| `Cxt` | `resolvePendingCompactNotice` | inferred | 74785 | v0.5.10 |
| `Axt` | `renderSmartCompactNoticeBlock` | inferred | 74808 | v0.5.10 |
| `vPe` | `formatElapsedDuration` | inferred | 74817 | v0.3.0 |
| `wPe` | `computeTimeGapContext` | inferred | 74828 | v0.8.0 |
| `Oxt` | `renderTimeGapContextBlock` | inferred | 74837 | v0.3.0 |
| `Dxt` | `renderJobTickBlock` | inferred | 74851 | v0.4.5 |
| `SPe` | `buildTransientUserBlocks` | inferred | 74865 | v0.2.0 |
| `HCe` | `transcludeBroadcastBoard` | inferred | 84723 | v0.5.2 |
| `mRt` | `renderTranscludedFiles` | inferred | 84731 | v0.5.2 |
| `VCe` | `resolveBoardIncludes` | inferred | 84738 | v0.5.2 |
| `gRt` | `realpathOrSelf` | inferred | 84772 | v0.5.2 |
| `UCe` | `normalizeIncludePathKey` | inferred | 84780 | v0.5.2 |
| `yRt` | `stripBoardIncludeFrontmatter` | inferred | 84785 | v0.5.2 |
| `_Rt` | `parseBoardFileContent` | inferred | 84793 | v0.5.2 |
| `bRt` | `stripBoardHtmlComments` | inferred | 84804 | v0.5.2 |
| `vRt` | `collectBoardIncludePaths` | inferred | 84821 | v0.5.2 |
| `wRt` | `normalizeBoardIncludeToken` | inferred | 84850 | v0.5.2 |
| `SRt` | `isBoardIncludePathCandidate` | inferred | 84856 | v0.5.2 |
| `kRt` | `resolveBoardIncludePath` | inferred | 84860 | v0.5.2 |
| `WCe` | `initBoardTransclusionModule` | inferred | 84863 | v0.5.2 |
| `ZCe` | `selectSessionRolePrompt` | inferred | 85076 | v0.8.7 |

## 05-drain-turn

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `G2` | `detectInProcessBreak` | __export | 38394 | v0.5.10 |
| `Ust` | `sanitizeDrainRecordSegment` | inferred | 38402 | v0.2.0 |
| `lu` | `drainRecordPath` | __export | 38406 | v0.2.0 |
| `Yf` | `appendDrainRecord` | __export | 38409 | v0.2.0 |
| `jme` | `iterateDrainRecords` | inferred | 38426 | v0.8.2 |
| `ng` | `readDrainRecords` | __export | 38438 | v0.2.0 |
| `eg` | `createEmptyUsageSummary` | inferred | 38444 | v0.8.2 |
| `K2` | `accumulateDrainRecordIntoSummary` | inferred | 38510 | v0.8.2 |
| `tg` | `summarizeDrainRecords` | __export | 38522 | v0.2.0 |
| `Lme` | `aggregateSessionDrainSummary` | inferred | 38527 | v0.8.2 |
| `Fme` | `addUsageSummaryTotals` | inferred | 38550 | v0.8.10 |
| `Y2` | `readGlobalUsageTotals` | __export | 38553 | v0.4.4 |
| `qst` | `accumulateNewLedgerBytes` | inferred | 38570 | v0.8.10 |
| `X2` | `createUsageSummaryCache` | __export | 38597 | v0.8.10 |
| `Bst` | `readRecentDrainRecords` | __export | 38645 | v0.2.0 |
| `Dme` | `IN_PROCESS_BREAK_HIT_RATIO_FLOOR` | __export | 38662 |  |
| `hl` | `initDrainRecordModule` | inferred | 38662 | v0.5.10 |
| `XC` | `runSkipTool` | inferred | 56483 | v0.2.0 |
| `hu` | `initSkipToolModule` | inferred | 56507 | v0.2.0 |
| `sy` | `isAbortLikeError` | __export | 56796 |  |
| `ad` | `selectInterruptMarkerText` | inferred | 63781 | v0.8.2 |
| `ud` | `normalizeTurnAbortReason` | inferred | 63785 | v0.8.2 |
| `Sy` | `initInterruptMarkerTextModule` | inferred | 63807 | v0.8.2 |
| `JSe` | `computeCodexTurnUsage` | __export | 63908 | v0.5.6 |
| `_gt` | `extractSessionKeyChannelKind` | inferred | 67270 | v0.2.0 |
| `Ly` | `runQueueOutboundAttachmentTool` | inferred | 67326 | v0.9.0 |
| `mk` | `initQueueOutboundAttachmentModule` | inferred | 67357 | v0.2.0 |
| `VTe` | `normalizeInputTokenTotals` | inferred | 73280 | v0.5.6 |
| `WTe` | `computeCacheHitRate` | inferred | 73299 | v0.5.6 |
| `jK` | `addToNumericField` | inferred | 73346 | v0.3.0 |
| `Do` | `runTimedDrainPhase` | inferred | 73354 | v0.3.0 |
| `ePe` | `resolveTurnModelWithLayer` | inferred | 73399 | v0.8.1 |
| `tPe` | `resolveTurnEffortWithLayer` | inferred | 73412 | v0.8.1 |
| `rPe` | `extractServedModelFromUsage` | inferred | 73428 | v0.8.1 |
| `gD` | `isChannelMessageEvent` | inferred | 73433 | v0.8.1 |
| `VK` | `prepareDrainTurnContext` | inferred | 73436 | v0.3.7 |
| `gPe` | `buildTurnSdkRunConfig` | inferred | 73488 | v0.2.0 |
| `iPe` | `resolveDrainContextProfileOrRefuse` | inferred | 73504 | v0.7.0 |
| `po` | `isNonNullObject` | inferred | 74535 | v0.2.0 |
| `an` | `readStringProperty` | inferred | 74539 | v0.2.0 |
| `DK` | `readNonNegativeNumberField` | inferred | 74544 | v0.5.10 |
| `WK` | `extractPayloadMediaRefs` | inferred | 74550 | v0.2.0 |
| `Mxt` | `mergeInterruptedContextTexts` | inferred | 74967 | v0.2.0 |
| `zxt` | `hasSkipRewindRecordSince` | inferred | 74988 | v0.5.6 |
| `sPe` | `markTurnSkippedFromSkipRecord` | inferred | 74994 | v0.8.0 |
| `hD` | `clearPendingOutboundAttachments` | inferred | 74997 | v0.2.0 |
| `JK` | `readPendingOutboundAttachments` | inferred | 75000 | v0.2.0 |
| `GK` | `batchDrainItems` | inferred | 75004 | v0.2.0 |
| `kPe` | `loadDrainItemEventCached` | inferred | 75041 | v0.2.0 |
| `aPe` | `parseEventTimestampMs` | inferred | 75053 | v0.2.0 |
| `Bxt` | `isMergeableDrainBatch` | inferred | 75059 | v0.5.5 |
| `Hxt` | `isMergeableChannelMessageBatch` | inferred | 75063 | v0.5.5 |
| `xPe` | `hasUniformDrainCoalesceKey` | inferred | 75071 | v0.5.5 |
| `EPe` | `isWorkerTaskNotifyDelivery` | inferred | 75077 | v0.5.5 |
| `qK` | `extractJobCompletePayload` | inferred | 75085 | v0.8.0 |
| `RPe` | `extractJobCompletionJobId` | inferred | 75091 | v0.8.0 |
| `uPe` | `classifyDrainBatchClass` | inferred | 75098 | v0.8.1 |
| `Wxt` | `computeDrainCoalesceKey` | inferred | 75106 | v0.2.0 |
| `Jxt` | `resolveEventSourceChannelId` | inferred | 75114 | v0.2.0 |
| `Gxt` | `renderJobCompletionReceipt` | inferred | 75126 | v0.8.0 |
| `Kxt` | `collectJobCompletionReceipts` | inferred | 75143 | v0.8.1 |
| `Zxt` | `renderCoalescedDrainPrompt` | inferred | 75171 | v0.8.1 |
| `TPe` | `createDrainExecutionEventRecorder` | inferred | 75183 | v0.2.0 |
| `lPe` | `renderTurnOutputText` | inferred | 75239 | v0.2.0 |
| `Xxt` | `renderManualCompactNotice` | inferred | 75243 | v0.5.5 |
| `Qxt` | `isStaleIdleCompactEvent` | inferred | 75249 | v0.5.10 |
| `cPe` | `countCompactGapIntervals` | inferred | 75254 | v0.5.10 |
| `dPe` | `buildCompactStatsRecord` | inferred | 75278 | v0.5.10 |
| `nEt` | `recordIdleCompactFireMetric` | inferred | 75311 | v0.5.10 |
| `rEt` | `runHistoryControlCommand` | inferred | 75319 | v0.5.2 |
| `PPe` | `resolveReplyTargetSessionKeys` | inferred | 75341 | v0.2.0 |
| `xd` | `emitDrainOutputRecords` | inferred | 75353 | v0.2.0 |
| `iEt` | `renderDrainErrorRuntimeHint` | inferred | 75410 | v0.5.6 |
| `Yk` | `handleDrainError` | inferred | 75437 | v0.5.0 |
| `oEt` | `clearModelOverrideOnRuntimeFlip` | inferred | 75493 | v0.5.6 |
| `sEt` | `resolvePendingModelFork` | inferred | 75510 | v0.5.6 |
| `aEt` | `describeWorkspaceProblem` | inferred | 75549 | v0.2.0 |
| `uEt` | `renderWorkspaceUnavailableNotice` | inferred | 75553 | v0.2.0 |
| `lEt` | `renderRuntimeUnavailableGuidance` | inferred | 75558 | v0.5.4 |
| `cEt` | `renderRuntimeMismatchGuidance` | inferred | 75567 | v0.8.3 |
| `fPe` | `runDrainQueryAndCollectOutboundAttachments` | inferred | 75593 | v0.2.0 |
| `$Pe` | `mergeOutboundAttachmentLists` | inferred | 75674 | v0.5.0 |
| `gEt` | `runDrainTurnWithResumeFallback` | inferred | 75684 | v0.2.0 |
| `Xk` | `initMailboxDrainRunnerModule` | inferred | 75816 | v0.2.0 |

## 06-runtime-claude

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `wve` | `isAgySubagentToolCall` | inferred | 56480 | v0.9.0 |
| `bp` | `hasParentToolUseId` | inferred | 56531 | v0.5.7 |
| `ny` | `createAbortErrorWithCause` | inferred | 56537 | v0.2.0 |
| `eA` | `extractSdkMessageTextChunks` | inferred | 56542 | v0.3.0 |
| `tA` | `extractStreamTextDeltas` | inferred | 56575 | v0.3.0 |
| `nA` | `extractStreamThinkingText` | inferred | 56603 | v0.3.0 |
| `rA` | `parseToolUseBlockStart` | inferred | 56625 | v0.3.2 |
| `iA` | `parseInputJsonDelta` | inferred | 56640 | v0.3.2 |
| `oA` | `stringifyToolResultContent` | inferred | 56653 | v0.3.0 |
| `Rdt` | `selectDominantModelByInputTokens` | inferred | 56664 | v0.5.6 |
| `ry` | `mapClaudeResultToDrainUsage` | inferred | 56689 | v0.3.0 |
| `sA` | `resolveClaudeCostBaseline` | inferred | 56712 | v0.8.4 |
| `aA` | `buildClaudeCostBaseline` | inferred | 56721 | v0.8.4 |
| `Tve` | `findDeadAllowedToolEntries` | __export | 56773 | v0.5.10 |
| `Pve` | `splitDisallowedToolsForClaude` | __export | 56778 | v0.5.10 |
| `DS` | `isAgentSdkTurnInterruptedError` | __export | 56788 |  |
| `MS` | `isAgentSdkPromptNotAcceptedAbortError` | __export | 56792 |  |
| `wp` | `normalizeOptionalEnvString` | inferred | 56809 | v0.2.0 |
| `Cve` | `probeClaudeAvailability` | __export | 56818 | v0.5.3 |
| `a6` | `isClaudeAvailable` | __export | 56848 | v0.5.3 |
| `jS` | `claudeUnavailableReason` | __export | 56852 | v0.5.3 |
| `Cdt` | `primeClaudeAvailability` | __export | 56855 | v0.5.3 |
| `Adt` | `__resetClaudeProbeCacheForTest` | __export | 56859 | v0.5.3 |
| `Odt` | `__setClaudeVerifierForTest` | __export | 56863 | v0.5.3 |
| `Ave` | `verifyClaudeCodeRuntimeAvailable` | __export | 56867 | v0.5.0 |
| `l6` | `eventToMessageGenerator` | __export | 57004 | v0.2.0 |
| `dA` | `stringToMessageGenerator` | __export | 57032 | v0.2.0 |
| `r6` | `parsePositiveMsEnv` | __export | 57042 | v0.5.8 |
| `Fdt` | `disableSystemPromptSnapshot` | inferred | 57048 | v0.8.1 |
| `Sp` | `createAgentSdkAdapter` | __export | 57059 | v0.2.0 |
| `zr` | `AgentSdkPromptNotAcceptedAbortError` | __export | 57370 |  |
| `lr` | `AgentSdkTurnInterruptedError` | __export | 57370 |  |
| `oy` | `CLAUDE_CORE_TOOLS` | __export | 57370 |  |
| `zi` | `initAgentSdkAdapterModule` | inferred | 57370 | v0.5.10 |
| `qgt` | `buildClaudeSettingsEnvOverrides` | inferred | 67961 | v0.7.0 |
| `cxe` | `materializeClaudeSettingsFile` | inferred | 68014 | v0.7.0 |
| `yk` | `computeContextProfileSignature` | inferred | 68025 | v0.7.0 |
| `_k` | `initMaterializedClaudeSettingsModule` | inferred | 68037 | v0.7.0 |
| `mxe` | `mergeClaudeToolLists` | inferred | 68069 | v0.5.10 |
| `VO` | `applyJobSdkConfigOverride` | inferred | 68199 | v0.6.2 |
| `Z0e` | `writeHostClaudeCodeExecutableEnvConfig` | __export | 71381 | v0.5.1 |
| `uG` | `CLAUDE_CODE_EXECUTABLE_ENV_KEY` | __export | 71455 |  |
| `qp` | `resolveContextCapToken` | inferred | 72788 | v0.7.0 |
| `aD` | `describeContextProfileSource` | inferred | 72798 | v0.7.0 |
| `uD` | `extractProfiledEndpointFields` | inferred | 72812 | v0.7.0 |
| `lD` | `listSortedAliasKeys` | inferred | 72843 | v0.7.0 |
| `PTe` | `buildProfiledExternalRequirement` | inferred | 72852 | v0.7.0 |
| `TK` | `classifyModelContextRequirement` | inferred | 72882 | v0.7.0 |
| `a_` | `selectProfileIssuesForModel` | inferred | 72908 | v0.7.0 |
| `u_` | `resolveClaudeContextRequirement` | inferred | 73024 | v0.7.0 |
| `Zk` | `isClaudeRuntimeOrDefault` | inferred | 73118 | v0.8.0 |
| `fD` | `prepareClaudeContextProfile` | inferred | 73121 | v0.7.0 |
| `XTe` | `normalizeDirPathForCompare` | inferred | 73378 | v0.5.2 |
| `QTe` | `resolveAdditionalDirClaudeMdAutoload` | inferred | 73383 | v0.5.2 |
| `I_` | `createAladuoMcpServer` | inferred | 82413 | v0.2.0 |
| `nAe` | `initAbortableAsyncQueueModule` | inferred | 85286 | v0.3.0 |
| `oAe` | `createClaudeStreamingSessionFactory` | inferred | 85444 | v0.8.0 |

## 07-runtime-codex

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `HSe` | `initCodexTelemetryArgsModule` | inferred | 63811 | v0.9.0 |
| `_W` | `buildCodexDirectOnlyToolConfig` | inferred | 63848 | v0.7.1 |
| `SW` | `isCodexAvailable` | __export | 63854 | v0.5.0 |
| `qmt` | `codexUnavailableReason` | __export | 63858 |  |
| `Bmt` | `primeCodexAvailability` | __export | 63861 | v0.5.0 |
| `Hmt` | `__setCodexAvailabilityForTests` | __export | 63866 | v0.5.0 |
| `ky` | `resolveCodexSandbox` | __export | 63870 | v0.4.4 |
| `ld` | `checkCodexAvailability` | __export | 63874 | v0.4.4 |
| `kW` | `ensureAgentsMdSymlink` | __export | 63894 | v0.4.4 |
| `WSe` | `codexNotificationFilterDecision` | __export | 63904 | v0.5.4 |
| `KSe` | `buildBaseInstructions` | __export | 63936 | v0.4.4 |
| `ZSe` | `buildDeveloperInstructions` | __export | 63954 | v0.4.4 |
| `bW` | `buildCodexTurnInput` | __export | 63968 | v0.7.0 |
| `ek` | `createCodexAppServerAdapter` | __export | 63981 | v0.4.4 |
| `Jmt` | `resolveCodexSandboxForPermissionMode` | inferred | 64434 | v0.4.4 |
| `QS` | `isCodexPlainObject` | inferred | 64447 |  |
| `YSe` | `isImageGenerationItemType` | inferred | 64451 | v0.5.0 |
| `XSe` | `hasImageGenerationRecord` | __export | 64458 | v0.5.7 |
| `QSe` | `extractCodexGeneratedImageAttachment` | __export | 64474 | v0.5.0 |
| `eke` | `capitalizeFirstChar` | inferred | 64502 | v0.6.0 |
| `tke` | `warnUnmappedCodexItemOnce` | inferred | 64525 | v0.6.0 |
| `nke` | `mapItemStartedToExecEvent` | __export | 64533 | v0.4.4 |
| `rke` | `mapItemCompletedToExecEvent` | __export | 64644 | v0.4.4 |
| `iO` | `ALADUO_TOOL_NAMESPACE` | __export | 64717 |  |
| `Op` | `initCodexAppServerModule` | inferred | 64717 | v0.4.4 |
| `Ykt` | `generatePartitionCodexAgents` | __export | 72427 | v0.5.3 |
| `STe` | `parseAgentMarkdown` | __export | 72501 | v0.5.3 |
| `kTe` | `renderAgentToml` | __export | 72516 | v0.5.3 |
| `uxt` | `generateAllPartitionCodexAgents` | inferred | 72735 | v0.5.3 |
| `T_` | `buildCodexStringInputSchema` | inferred | 82551 | v0.4.4 |
| `BD` | `buildCodexDynamicTools` | inferred | 82571 | v0.4.4 |

## 08-cadence-subconscious

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `PT` | `containsWhitespaceChar` | inferred | 38187 | v0.5.6 |
| `$T` | `isProviderQualifiedModelId` | inferred | 38191 | v0.8.0 |
| `o6` | `PARTITION_CORE_TOOLS` | __export | 57370 |  |
| `ZS` | `parseScheduleDurationMs` | inferred | 62903 | v0.6.1 |
| `aW` | `assertScheduleDurationRepresentable` | inferred | 62914 | v0.6.1 |
| `uW` | `isOneShotJobSchedule` | inferred | 62918 | v0.4.5 |
| `TSe` | `validateJobScheduleExpression` | inferred | 62922 | v0.6.1 |
| `YS` | `parseJobRearmTime` | inferred | 62939 | v0.5.6 |
| `PSe` | `computeJobNextDue` | inferred | 62951 | v0.8.9 |
| `Smt` | `computeScheduleNextDue` | inferred | 62969 | v0.8.9 |
| `$Se` | `isJobScheduleDue` | inferred | 63028 | v0.2.0 |
| `lW` | `resolveJobScheduleAnchor` | inferred | 63033 | v0.8.9 |
| `XA` | `computeJobNextRunAt` | inferred | 63041 | v0.8.9 |
| `by` | `initJobScheduleModule` | inferred | 63048 | v0.8.9 |
| `CSe` | `isPathWithinDir` | inferred | 63060 | v0.2.0 |
| `Emt` | `normalizeJobCwdRelText` | inferred | 63071 | v0.2.0 |
| `NSe` | `resolveJobCwdRel` | inferred | 63075 | v0.2.0 |
| `MSe` | `resolveJobExecutionWorkspace` | inferred | 63115 | v0.2.0 |
| `jSe` | `prepareJobExecutionWorkspace` | inferred | 63132 | v0.2.0 |
| `od` | `buildJobSessionKey` | inferred | 63182 | v0.2.0 |
| `FSe` | `parseJobFileFrontmatter` | inferred | 63204 | v0.2.0 |
| `Cmt` | `renderJobFileMarkdown` | inferred | 63225 | v0.2.0 |
| `xl` | `initJobManagerModule` | inferred | 63289 | v0.2.0 |
| `Ap` | `redactJobModelProfileTokens` | inferred | 63761 | v0.7.0 |
| `mO` | `renderManageJobToolDescription` | inferred | 66355 |  |
| `hO` | `renderJobSessionToolDescription` | inferred | 66359 |  |
| `Fht` | `listSelectableJobRuntimes` | inferred | 66363 | v0.5.4 |
| `zht` | `renderJobRuntimeFieldDescription` | inferred | 66368 | v0.8.0 |
| `Ike` | `buildJobRuntimeSchemaField` | inferred | 66372 | v0.5.4 |
| `gO` | `buildManageJobInputSchema` | inferred | 66380 | v0.9.0 |
| `yO` | `buildJobSessionInputSchema` | inferred | 66387 | v0.9.0 |
| `Bht` | `renderCronUtcScheduleNote` | inferred | 66394 | v0.9.0 |
| `Cy` | `runManageJobTool` | inferred | 66400 | v0.2.0 |
| `sk` | `initManageJobToolModule` | inferred | 66550 | v0.8.0 |
| `qke` | `classifyConsumerStaleness` | inferred | 66963 | v0.8.2 |
| `ZW` | `resolveNotifyUnconsumedHours` | inferred | 66976 | v0.8.2 |
| `YW` | `initNotifyConsumerStalenessModule` | inferred | 66982 | v0.8.2 |
| `Rl` | `evaluateNotifyConsumerRefusal` | inferred | 66990 | v0.8.2 |
| `agt` | `listSessionsWithRecentConsumer` | inferred | 67017 | v0.8.2 |
| `xO` | `renderNotifyRefusalMessage` | inferred | 67052 | v0.8.2 |
| `Dy` | `runRemindDuoduoTool` | inferred | 67210 | v0.8.2 |
| `pk` | `initRemindDuoduoToolModule` | inferred | 67243 | v0.8.2 |
| `DO` | `normalizeNotifyChannelTarget` | inferred | 67393 | v0.2.0 |
| `nxe` | `classifyNotifySessionKind` | inferred | 67579 | v0.2.0 |
| `rxe` | `isJobSessionKeyKind` | inferred | 67587 | v0.2.0 |
| `Pgt` | `renderJobNotifyGuidance` | inferred | 67591 | v0.9.0 |
| `jO` | `renderNotifyToolDescription` | inferred | 67595 | v0.2.0 |
| `LO` | `buildNotifyInputSchema` | inferred | 67603 | v0.2.0 |
| `oxe` | `isOrphanJobSessionKey` | inferred | 67625 | v0.6.2 |
| `Agt` | `computeBoundedEditDistance` | inferred | 67662 | v0.5.0 |
| `Ogt` | `matchNearMissSessionKey` | inferred | 67681 | v0.5.0 |
| `nJ` | `groupNotifyTargetCandidates` | inferred | 67723 | v0.2.0 |
| `rJ` | `renderNotifyTargetCandidateLines` | inferred | 67741 | v0.5.0 |
| `Dgt` | `resolveJobOwnerNotifyTarget` | inferred | 67761 | v0.2.0 |
| `Mgt` | `resolveNotifyTargetSessionKey` | inferred | 67770 | v0.2.0 |
| `exe` | `renderNotifyDeliveryReport` | inferred | 67814 | v0.2.0 |
| `zy` | `runNotifyTool` | inferred | 67828 | v0.2.0 |
| `gk` | `initNotifyToolModule` | inferred | 67930 | v0.2.0 |
| `Ek` | `loadSubconsciousPartitions` | inferred | 68700 | v0.2.0 |
| `Nyt` | `parsePartitionDefinition` | inferred | 68724 | v0.2.0 |
| `qy` | `readPlaylistRound` | inferred | 68765 | v0.2.0 |
| `Dyt` | `parsePlaylistCurrentRound` | inferred | 68783 | v0.2.0 |
| `XO` | `markPlaylistItemExecuted` | inferred | 68802 | v0.2.0 |
| `TEe` | `rebuildPlaylistRound` | inferred | 68820 | v0.2.0 |
| `PEe` | `readPartitionInboxEntries` | inferred | 68864 | v0.2.0 |
| `QO` | `initSubconsciousPlaylistModule` | inferred | 68907 | v0.2.0 |
| `CEe` | `resolvePartitionStatePath` | inferred | 68927 | v0.3.1 |
| `jp` | `readPartitionRunState` | inferred | 68930 | v0.3.1 |
| `PJ` | `writePartitionRunState` | inferred | 68953 | v0.3.1 |
| `$J` | `isPartitionBackedOff` | inferred | 68957 | v0.3.1 |
| `CJ` | `computePartitionBackoffUntil` | inferred | 68961 | v0.3.1 |
| `eN` | `initPartitionRunStateModule` | inferred | 68973 | v0.3.1 |
| `z0e` | `resolveCadenceIntervalMs` | __export | 71081 | v0.8.0 |
| `zkt` | `computeLegacyJobSessionKey` | inferred | 72225 | v0.8.0 |
| `qkt` | `rewriteSessionKeyInStateAndMeta` | inferred | 72246 | v0.8.0 |
| `pTe` | `migrateLegacyJobSessionKeys` | inferred | 72280 | v0.8.0 |
| `yTe` | `retireListedPartitions` | inferred | 72333 | v0.8.0 |
| `Jkt` | `retirePartitionOnce` | inferred | 72346 | v0.8.0 |
| `Gkt` | `isPathAccessible` | inferred | 72383 | v0.8.0 |
| `_Te` | `initPartitionRetirementModule` | inferred | 72398 | v0.8.0 |
| `gCe` | `isAutoArchivedJobSchedule` | inferred | 82744 | v0.4.0 |
| `vx` | `classifyJobScheduleType` | inferred | 82748 | v0.4.0 |
| `lAe` | `normalizePartitionOutputText` | inferred | 88317 | v0.2.0 |
| `jRt` | `stringifyPartitionToolInput` | inferred | 88322 | v0.2.0 |
| `FRt` | `detectEmptyRequiredPartitionOutput` | inferred | 88332 | v0.2.0 |
| `URt` | `appendPartitionToolEvent` | inferred | 88335 | v0.2.0 |
| `zRt` | `hashActivityFingerprint` | inferred | 88374 | v0.2.0 |
| `qRt` | `readLatestExternalEventId` | inferred | 88377 | v0.5.3 |
| `sM` | `readNewestMtimeRecursive` | inferred | 88396 | v0.5.3 |
| `BRt` | `renderPartitionRuntimeContext` | inferred | 88422 | v0.2.0 |
| `HRt` | `renderPartitionInboxSection` | inferred | 88429 | v0.5.3 |
| `dAe` | `initMetaSessionModule` | inferred | 89022 | v0.8.0 |
| `JRt` | `runCadenceTick` | __export | 89120 | v0.2.0 |
| `x3` | `scanAndSpawnDueJobs` | __export | 89151 | v0.2.0 |
| `GRt` | `fireDueWakeRecords` | inferred | 89239 | v0.8.2 |
| `ZRt` | `createJobScheduler` | __export | 89309 | v0.2.0 |
| `_Ae` | `initJobSchedulerModule` | inferred | 89365 | v0.2.0 |
| `YRt` | `isJobOrMetaOutboxRecord` | inferred | 89376 | v0.2.0 |
| `XRt` | `createOutboxDeliveryManager` | __export | 89380 | v0.2.0 |

## 09-memory

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Nv` | `partitionInboxDir` | __export | 32790 | v0.5.3 |
| `Ic` | `partitionInboxDirFromVar` | __export | 32794 | v0.5.6 |
| `Hi` | `resolveMemoryDirs` | inferred | 68989 | v0.5.5 |
| `rN` | `bytesToKibCeil` | inferred | 68999 | v0.5.5 |
| `Lp` | `scanWikiLinkOccurrences` | inferred | 69003 | v0.5.5 |
| `Fp` | `resolveMemoryLinkTargets` | inferred | 69028 | v0.5.5 |
| `Br` | `compareStringsAscending` | inferred | 69034 | v0.5.5 |
| `AEe` | `countDatedStampLines` | inferred | 69038 | v0.5.5 |
| `iN` | `countNewlineChars` | inferred | 69045 | v0.5.5 |
| `ss` | `splitLinesDropTrailingEmpty` | inferred | 69052 | v0.5.5 |
| `No` | `recordUnreadableMemoryPath` | inferred | 69067 | v0.7.1 |
| `NEe` | `countUnreadableMemoryPaths` | inferred | 69071 | v0.7.1 |
| `jn` | `readMemoryFileSyncOrNull` | inferred | 69079 | v0.5.5 |
| `hd` | `isMemoryPathFile` | inferred | 69087 | v0.5.5 |
| `Hy` | `isMemoryPathDirectory` | inferred | 69095 | v0.5.5 |
| `ku` | `listMarkdownSlugsSync` | inferred | 69103 | v0.5.5 |
| `oN` | `measureUtf8ByteLength` | inferred | 69115 | v0.5.5 |
| `MEe` | `normalizeSignalKindVersion` | inferred | 69123 | v0.5.6 |
| `as` | `initMemorySignalKindsModule` | inferred | 69127 | v0.5.6 |
| `qyt` | `parseEffectivenessTrajectory` | inferred | 69146 | v0.5.5 |
| `Byt` | `parseEffectivenessCounts` | inferred | 69156 | v0.5.5 |
| `Hyt` | `parseUpdaterGuidanceVerdict` | inferred | 69175 | v0.5.5 |
| `Vyt` | `classifyTopicNodeFormat` | inferred | 69195 | v0.5.5 |
| `Wyt` | `classifyTopicNodeType` | inferred | 69203 | v0.5.5 |
| `jEe` | `rankEffectivenessTrajectory` | inferred | 69214 | v0.5.5 |
| `Jyt` | `compareBoardLintTargets` | inferred | 69227 | v0.5.5 |
| `LEe` | `collectBoardLintReport` | inferred | 69278 | v0.5.5 |
| `Xyt` | `buildBoardLintTarget` | inferred | 69311 | v0.5.5 |
| `Qyt` | `runBoardLint` | inferred | 69342 | v0.5.5 |
| `FEe` | `initBoardLintModule` | inferred | 69364 | v0.5.5 |
| `MJ` | `isSafeMemorySlug` | inferred | 69372 | v0.5.5 |
| `gd` | `createMemorySlugReader` | inferred | 69376 | v0.5.5 |
| `yd` | `walkReachableMemory` | inferred | 69391 | v0.5.5 |
| `n_t` | `renderEntityConvergeSignalBody` | inferred | 69434 | v0.5.5 |
| `BEe` | `runEntityLint` | inferred | 69442 | v0.5.5 |
| `HEe` | `initEntityLintModule` | inferred | 69482 | v0.5.5 |
| `i_t` | `isAllowedNodeSection` | inferred | 69492 | v0.5.5 |
| `s_t` | `renderNodeConvergeSignalBody` | inferred | 69507 | v0.5.5 |
| `VEe` | `runNodeLint` | inferred | 69519 | v0.5.5 |
| `sN` | `buildNodeSignalKey` | inferred | 69568 | v0.5.5 |
| `WEe` | `initNodeLintModule` | inferred | 69578 | v0.5.5 |
| `Pk` | `initGapSpanModule` | inferred | 69714 | v0.8.4 |
| `$k` | `readPartitionContract` | inferred | 69722 | v0.5.6 |
| `KEe` | `isPlainJsonObject` | inferred | 69799 | v0.5.6 |
| `cN` | `getCachedPartitionContract` | inferred | 69813 | v0.5.6 |
| `dN` | `postMemorySignalsToInboxes` | inferred | 69819 | v0.5.6 |
| `fN` | `enforceContractGate` | inferred | 69872 | v0.5.6 |
| `e0e` | `reconcileMemorySignalInboxes` | inferred | 69903 | v0.7.1 |
| `t0e` | `hasAnyMemorySignalConsumer` | inferred | 69946 | v0.5.6 |
| `n0e` | `isOrphanWarningDeliverable` | inferred | 69955 | v0.5.6 |
| `VJ` | `initMemorySignalDeliveryModule` | inferred | 69958 | v0.5.6 |
| `hN` | `recordUnreadableUnlessMissing` | inferred | 69980 | v0.8.0 |
| `x_t` | `listMemoryFragmentDates` | inferred | 70005 | v0.8.0 |
| `T_t` | `readOrSeedGapHandedDays` | inferred | 70062 | v0.8.0 |
| `i0e` | `appendGapHandedSpan` | inferred | 70104 | v0.8.0 |
| `o0e` | `readGapLintDayEvents` | inferred | 70112 | v0.8.0 |
| `a0e` | `mergeContiguousHourRanges` | inferred | 70153 | v0.5.8 |
| `$_t` | `renderScanGapSignalBody` | inferred | 70172 | v0.5.8 |
| `C_t` | `buildScanGapSignal` | inferred | 70178 | v0.8.0 |
| `mN` | `buildGapReadFaultResult` | inferred | 70187 | v0.8.0 |
| `A_t` | `runGapLint` | inferred | 70205 | v0.8.0 |
| `f0e` | `deliverScanGapSignal` | inferred | 70241 | v0.8.0 |
| `p0e` | `initGapLintModule` | inferred | 70285 | v0.8.0 |
| `JJ` | `readMemoryMaxLinesLimit` | inferred | 70349 | v0.5.3 |
| `y0e` | `runBroadcastBudgetLint` | inferred | 70359 | v0.8.0 |
| `GJ` | `initBroadcastBudgetLintModule` | inferred | 70398 | v0.5.3 |
| `J_t` | `listEventPartitionDates` | inferred | 70411 | v0.8.0 |
| `_0e` | `escapeRegExpSource` | inferred | 70426 | v0.8.0 |
| `K_t` | `scanActivationWindowTouches` | inferred | 70438 | v0.8.0 |
| `Z_t` | `renderActivationReportHeader` | inferred | 70515 | v0.8.0 |
| `Y_t` | `renderBoardTemperatureSection` | inferred | 70520 | v0.8.0 |
| `X_t` | `renderHotOrphansSection` | inferred | 70530 | v0.8.0 |
| `Q_t` | `renderActivationReportBody` | inferred | 70537 | v0.8.0 |
| `w0e` | `runActivationLint` | inferred | 70543 | v0.8.0 |
| `eG` | `initActivationLintModule` | inferred | 70642 | v0.8.0 |
| `E0e` | `readIntuitionWeaverLastFinishedMs` | inferred | 70652 | v0.8.0 |
| `ebt` | `findNewestFragmentMtimeMs` | inferred | 70658 | v0.8.0 |
| `tbt` | `renderFoldGapBody` | inferred | 70688 | v0.8.0 |
| `R0e` | `runFoldGapLint` | inferred | 70694 | v0.8.0 |
| `I0e` | `initFoldGapLintModule` | inferred | 70711 | v0.8.0 |
| `obt` | `extractBoardSlugLinks` | inferred | 70720 | v0.5.3 |
| `ubt` | `formatSlugLinkLocations` | inferred | 70743 | v0.5.3 |
| `T0e` | `runBroadcastLinkLint` | inferred | 70757 | v0.8.0 |
| `P0e` | `initBroadcastLinkLintModule` | inferred | 70778 | v0.5.3 |
| `hbt` | `findBoardHeadingLines` | inferred | 70785 | v0.8.0 |
| `$0e` | `runBroadcastFlattenLint` | inferred | 70810 | v0.8.0 |
| `C0e` | `initBroadcastFlattenLintModule` | inferred | 70831 | v0.8.0 |
| `_bt` | `computeOrphanTopicNodes` | inferred | 70849 | v0.5.5 |
| `N0e` | `detectOrphanMemory` | inferred | 70898 | v0.5.5 |
| `D0e` | `buildOrphanNewbornSignals` | inferred | 70921 | v0.5.5 |
| `M0e` | `forgetMemoryEntry` | inferred | 70930 | v0.5.5 |
| `bbt` | `resolveGitToplevelSync` | inferred | 70966 | v0.5.5 |
| `vbt` | `renderOrphanIslandsBody` | inferred | 70980 | v0.5.5 |
| `j0e` | `filterOrphanIslands` | inferred | 70994 | v0.5.5 |
| `L0e` | `buildOrphanIslandsSignal` | inferred | 70998 | v0.5.5 |
| `wbt` | `computeMemoryLinkIndegree` | inferred | 71007 | v0.5.5 |
| `Sbt` | `listMemorySlugReferrers` | inferred | 71018 | v0.5.5 |
| `tG` | `routeContractDecision` | inferred | 71035 | v0.5.5 |
| `xbt` | `formatForgetCommitMessage` | inferred | 71047 | v0.5.5 |
| `F0e` | `initOrphanMemoryModule` | inferred | 71050 | v0.5.5 |
| `rG` | `isTruthyEnvFlag` | inferred | 71067 | v0.5.5 |
| `oG` | `resolveMemoryCheckFlags` | __export | 71072 | v0.5.5 |
| `sG` | `buildMemoryCheckStatus` | __export | 71088 | v0.5.6 |
| `Ebt` | `runMemoryCheckTick` | __export | 71102 | v0.5.5 |
| `iG` | `runMemoryCheckSubStep` | inferred | 71218 | v0.5.5 |
| `Ea` | `runReadAuditedMemoryCheckStep` | inferred | 71226 | v0.7.1 |
| `Rbt` | `evaluatePredicateOrFalse` | inferred | 71233 | v0.5.6 |
| `aG` | `initMemoryCheckTickModule` | inferred | 71240 | v0.5.6 |
| `vK` | `runKernelGitCommand` | inferred | 72130 | v0.2.0 |
| `aTe` | `buildKernelGitEnv` | inferred | 72148 | v0.2.0 |
| `uTe` | `buildSafeDirectoryGitArgs` | inferred | 72160 | v0.5.2 |
| `Fkt` | `isKernelGitToplevel` | inferred | 72163 | v0.2.0 |
| `lTe` | `ensureKernelGitRepo` | inferred | 72176 | v0.2.0 |
| `Ukt` | `mergeKernelGitignoreEntries` | inferred | 72185 | v0.2.0 |
| `cTe` | `initKernelGitModule` | inferred | 72204 | v0.2.0 |
| `h3` | `computeBoardLayerHash` | __export | 84879 | v0.5.10 |

## 10-runtime-host

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Dce` | `resolveRuntimePaths` | __export | 32705 | v0.2.0 |
| `If` | `SUN_PATH_MAX_BYTES` | __export | 32797 |  |
| `ji` | `isEffortLevel` | inferred | 32846 | v0.6.0 |
| `xI` | `isAgentRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32983 | v0.5.0 |
| `Fv` | `isKnownRuntimeValue` | inferred | 33127 | v0.7.1 |
| `Uv` | `isSupportedRuntime` | inferred | 33131 | v0.8.4 |
| `Hq` | `validateKnownRuntimeValue` | inferred | 33135 | v0.8.4 |
| `Pf` | `validateRunnableRuntimeValue` | inferred | 33148 | v0.8.4 |
| `xo` | `resolveDefaultRuntime` | inferred | 33162 | v0.5.3 |
| `rl` | `initRuntimeValidationModule` | inferred | 33171 | v0.8.4 |
| `il` | `attachStreamLineReader` | inferred | 33214 | v0.8.0 |
| `Gce` | `parseLogLevelName` | inferred | 33340 | v0.2.0 |
| `Eh` | `parseEnvBooleanFlag` | inferred | 33346 | v0.2.0 |
| `Xtt` | `resolveLogLevel` | inferred | 33359 | v0.3.3 |
| `Qtt` | `isLogLevelEnabled` | inferred | 33363 | v0.2.0 |
| `ent` | `formatLogPrefix` | inferred | 33367 | v0.2.0 |
| `$f` | `writeLogLine` | inferred | 33371 | v0.2.0 |
| `qe` | `logErrorMessage` | inferred | 33375 | v0.2.0 |
| `Z` | `logWarnMessage` | inferred | 33379 | v0.2.0 |
| `ie` | `logInfoMessage` | inferred | 33383 | v0.2.0 |
| `Te` | `logDebugMessage` | inferred | 33387 | v0.2.0 |
| `Kce` | `logTraceMessage` | inferred | 33391 | v0.3.6 |
| `tnt` | `isSessionLifecycleLoggingEnabled` | inferred | 33395 | v0.2.0 |
| `lt` | `logSessionLifecycleMessage` | inferred | 33399 | v0.2.0 |
| `xt` | `logAlwaysAtLevel` | inferred | 33403 | v0.2.0 |
| `ft` | `initLogLevelModule` | inferred | 33408 | v0.2.0 |
| `Cnt` | `appendTelemetryRecord` | inferred | 34248 | v0.3.0 |
| `Ant` | `isTelemetryEnabled` | inferred | 34253 | v0.4.5 |
| `Eo` | `logLatencyStageTelemetry` | inferred | 34261 | v0.2.0 |
| `Ps` | `recordTelemetryMetric` | inferred | 34269 | v0.3.0 |
| `no` | `formatYamlErrorMessage` | inferred | 36431 | v0.7.0 |
| `Bf` | `normalizePromptMode` | inferred | 36477 | v0.2.0 |
| `aw` | `parseClaudeFrontmatterBlock` | inferred | 36678 | v0.5.10 |
| `Uh` | `listFrontmatterKeyAliases` | inferred | 36792 | v0.5.10 |
| `I2` | `parseSdkConfigFrontmatter` | inferred | 36796 | v0.2.0 |
| `sst` | `parseChannelRuntimeField` | inferred | 36810 | v0.8.4 |
| `nu` | `resolveLayeredChannelRuntime` | inferred | 36819 | v0.8.4 |
| `vT` | `parseChannelConfigFields` | inferred | 36856 | v0.5.10 |
| `hr` | `initChannelConfigFrontmatterModule` | inferred | 36887 | v0.5.10 |
| `vi` | `loadGlobalRuntimeConfig` | inferred | 38135 | v0.7.0 |
| `au` | `loadChannelKindConfig` | inferred | 38163 | v0.7.0 |
| `uu` | `initChannelConfigLoaderModule` | inferred | 38179 | v0.7.0 |
| `oO` | `initNodeExecPathModule` | inferred | 64944 | v0.9.0 |
| `Ygt` | `buildEffectiveRuntimeFields` | inferred | 68054 | v0.8.4 |
| `HO` | `foldConfigLayersByKey` | inferred | 68073 | v0.7.0 |
| `yxe` | `mergeRuntimeModelLayers` | inferred | 68102 | v0.8.1 |
| `_xe` | `mergeRuntimeEffortLayers` | inferred | 68112 | v0.8.1 |
| `bk` | `readRuntimeModelSetting` | inferred | 68122 | v0.8.1 |
| `vk` | `readRuntimeEffortSetting` | inferred | 68126 | v0.8.1 |
| `vu` | `mergeGlobalModelConfigLayers` | inferred | 68140 | v0.7.0 |
| `aJ` | `overlayConfigEntriesByKey` | inferred | 68176 | v0.7.0 |
| `vxe` | `appendPiConfigIssues` | inferred | 68220 | v0.8.0 |
| `wxe` | `buildEffectiveChannelConfig` | inferred | 68224 | v0.2.0 |
| `wu` | `resolveEffectiveChannelConfig` | inferred | 68319 | v0.2.0 |
| `wk` | `isBusinessSourceKind` | inferred | 68334 | v0.7.0 |
| `WO` | `resolveEffectiveChannelConfigForEvent` | inferred | 68347 | v0.2.0 |
| `Su` | `resolveChannelConfigBySession` | inferred | 68364 | v0.5.10 |
| `_N` | `parseDotEnv` | __export | 71284 | v0.3.3 |
| `$l` | `hostDotEnvPath` | __export | 71299 | v0.4.3 |
| `$bt` | `isHostModelEnvKey` | inferred | 71315 | v0.4.3 |
| `W0e` | `removeHostModelEnvLines` | inferred | 71319 | v0.4.3 |
| `J0e` | `removeDotEnvKeyLines` | inferred | 71326 | v0.5.1 |
| `bN` | `writeHostDotEnvLines` | inferred | 71338 | v0.4.3 |
| `cG` | `clearHostModelEnvVars` | __export | 71362 | v0.4.3 |
| `G0e` | `applyHostModelEnvVars` | __export | 71366 | v0.4.3 |
| `K0e` | `writeHostModelEnvConfig` | __export | 71369 | v0.4.3 |
| `Y0e` | `clearHostModelEnvConfig` | __export | 71394 | v0.4.3 |
| `Abt` | `readHostDaemonToken` | __export | 71405 | v0.7.0 |
| `Obt` | `writeHostDaemonToken` | __export | 71417 | v0.7.0 |
| `dG` | `readHostDotEnvFile` | __export | 71428 | v0.4.3 |
| `X0e` | `loadHostDotEnv` | __export | 71437 | v0.4.3 |
| `Nbt` | `loadDaemonHostDotEnv` | __export | 71450 | v0.8.10 |
| `lG` | `HOST_MODEL_ENV_KEYS` | __export | 71455 |  |
| `Ws` | `pathExistsAsync` | inferred | 72109 | v0.2.0 |
| `rxt` | `isDirEmptyOrMissing` | inferred | 72642 | v0.2.0 |
| `EK` | `copyDirTreeOverwrite` | inferred | 72650 | v0.2.0 |
| `RK` | `copyDirTreeMissingOnly` | inferred | 72661 | v0.2.0 |
| `oxt` | `refreshBootstrapDuoduoMdFiles` | inferred | 72672 | v0.2.0 |
| `sxt` | `copyBootstrapIntoKernel` | inferred | 72687 | v0.2.0 |
| `axt` | `initializeRuntime` | __export | 72725 | v0.2.0 |
| `TTe` | `initRuntimeInitializationModule` | inferred | 72758 | v0.2.0 |
| `ZK` | `encodePiWorkerFrame` | inferred | 75864 | v0.8.0 |
| `Qk` | `resolvePiWorkerCommand` | inferred | 75933 | v0.8.0 |
| `wEt` | `buildPiSystemPromptSpec` | inferred | 75945 | v0.8.0 |
| `bD` | `createPiWorkerAdapter` | inferred | 75970 | v0.8.0 |
| `XK` | `initPiWorkerAdapterModule` | inferred | 76315 | v0.8.0 |
| `$Et` | `parsePiToolResultDetails` | inferred | 76408 | v0.8.0 |
| `qPe` | `handlePiToolEndObservation` | inferred | 76414 | v0.8.0 |
| `dJ` | `CHANNEL_CONFIG_KEY_TYPES` | inferred | 90613 |  |
| `ryt` | `validateConfigValue` | inferred | 90653 | v0.5.10 |
| `Cxe` | `checkAgyPromptOverrideLayer` | inferred | 90849 | v0.9.0 |
| `Zxe` | `writeInstanceModelAlias` | inferred | 91160 |  |
| `Dbt` | `isClaudeAuthSource` | inferred | 91983 | v0.4.3 |
| `pG` | `readClaudeAuthSourceEnv` | inferred | 91987 | v0.4.3 |
| `rr` | `resolveEnvConfigEntry` | inferred | 95506 | v0.3.3 |
| `aIt` | `buildSdkConfigReport` | inferred | 95537 | v0.3.3 |
| `uIt` | `buildSystemConfigReport` | inferred | 95555 | v0.3.3 |
| `$Ae` | `formatLayerModelAliases` | inferred | 96617 | v0.7.0 |
| `P3` | `formatModelConfigIssues` | inferred | 96640 | v0.7.0 |
| `C_` | `appendConfigChangedEvent` | inferred | 96855 | v0.5.10 |

## 11-runtime-grok

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `yn` | `coerceToPlainObject` | inferred | 65025 | v0.7.1 |
| `CW` | `initAcpProcessConstantsModule` | inferred | 65176 | v0.9.0 |
| `ske` | `initGrokTelemetryEnvModule` | inferred | 65183 | v0.9.0 |
| `NW` | `isGrokAvailable` | __export | 65212 | v0.7.1 |
| `aht` | `grokUnavailableReason` | __export | 65216 | v0.7.1 |
| `uht` | `primeGrokAvailability` | __export | 65219 | v0.7.1 |
| `lht` | `__setGrokAvailabilityForTests` | __export | 65224 | v0.7.1 |
| `cd` | `checkGrokAvailability` | __export | 65227 | v0.7.1 |
| `uke` | `grokAgentProfile` | __export | 65251 | v0.9.0 |
| `lke` | `grokClientHooks` | __export | 65259 | v0.9.0 |
| `mht` | `decideGrokToolGate` | inferred | 65268 | v0.9.0 |
| `nk` | `grokAcpExtMethod` | __export | 65288 | v0.7.1 |
| `ght` | `collectGrokToolCallNames` | inferred | 65293 | v0.7.1 |
| `pke` | `canonicalGrokToolName` | __export | 65298 | v0.9.0 |
| `yht` | `mapGrokUsageToDrainUsage` | inferred | 65305 | v0.7.1 |
| `rk` | `createGrokAcpAdapter` | __export | 65364 | v0.7.1 |
| `dke` | `GROK_ACP_COMPACT` | __export | 65775 |  |
| `cke` | `GROK_ACP_EXT_PREFIX` | __export | 65775 |  |
| `ake` | `GROK_PARTITION_DISALLOWED_TOOLS` | __export | 65775 |  |
| `DW` | `GROK_SESSION_DISALLOWED_TOOLS` | __export | 65775 |  |
| `Iy` | `initGrokAcpRuntimeModule` | inferred | 65775 | v0.9.0 |

## 12-runtime-agy

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Mmt` | `renderEffortNoticeText` | inferred | 63789 | v0.9.0 |
| `nO` | `createEffortNoticeDeduper` | inferred | 63795 | v0.9.0 |
| `Dp` | `initAladuoMcpServerNameModule` | inferred | 64968 | v0.9.0 |
| `sO` | `buildMcpBridgeServerSpec` | inferred | 64996 | v0.9.0 |
| `PW` | `initMcpBridgeModule` | inferred | 65014 | v0.9.0 |
| `_u` | `flattenAcpContentText` | inferred | 65033 | v0.7.1 |
| `uO` | `spawnAcpJsonRpcProcess` | inferred | 65071 | v0.9.0 |
| `hke` | `initAgyTelemetryArgsModule` | inferred | 65805 | v0.9.0 |
| `qW` | `isAgyAvailable` | __export | 65834 | v0.9.0 |
| `kht` | `agyUnavailableReason` | __export | 65838 |  |
| `xht` | `primeAgyAvailability` | __export | 65841 | v0.9.0 |
| `Eht` | `__setAgyAvailabilityForTests` | __export | 65846 | v0.9.0 |
| `dd` | `checkAgyAvailability` | __export | 65849 | v0.9.0 |
| `ik` | `formatAgyAgentName` | inferred | 65871 | v0.9.0 |
| `wke` | `resolveAgyRuntimeDir` | inferred | 65875 | v0.9.0 |
| `Tht` | `writeAgyAgentFiles` | __export | 65888 | v0.9.0 |
| `Pht` | `writeAgyAgentDefinitions` | inferred | 65896 | v0.9.0 |
| `xke` | `unwrapAgyCallMcpTool` | inferred | 65920 | v0.9.0 |
| `FW` | `canonicalAgyToolName` | __export | 65930 | v0.9.0 |
| `Aht` | `resolveAgyToolInput` | inferred | 65937 | v0.9.0 |
| `LW` | `parseAgyConfigOptions` | inferred | 65941 | v0.9.0 |
| `Oht` | `mapAgyUsageToDrainUsage` | inferred | 65953 | v0.9.0 |
| `ok` | `createAgyAcpAdapter` | __export | 65977 | v0.9.0 |
| `pO` | `AGY_JOBS_SERVER_NAME` | __export | 66333 |  |
| `Ske` | `AGY_LAZY_JOBS_NOTE` | __export | 66333 |  |
| `Py` | `initAgyAcpRuntimeModule` | inferred | 66333 | v0.9.0 |
