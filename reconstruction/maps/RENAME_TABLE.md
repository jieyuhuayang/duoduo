# duoduo 首字符还原：符号名映射表（daemon）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_daemon.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_daemon.json` 记录）。“原行号”指反混淆后的 `daemon.pretty.js`。“首见版本”是 npm 上最早含有该声明的发行版（`maps/history_daemon.json`，由 `tools/history.sh` 逐版本配对得出）。

共 962 个一等公民符号，覆盖 13 个子系统。基于 `@openduo/duoduo` v0.9.1。

## 00-daemon-entry

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `HU` | `isChannelSentParams` | inferred | 33242 | v0.8.10 |
| `dce` | `setSessionArchivedListener` | inferred | 33903 | v0.5.0 |
| `tpe` | `setSessionFileChangedListener` | inferred | 36865 | v0.5.0 |
| `t2` | `replaceSessionIndexEntry` | inferred | 38146 | v0.5.0 |
| `Mpe` | `createVoidAwareAttachmentCallbacks` | inferred | 38176 | v0.8.4 |
| `dp` | `createSessionMcpRegistry` | inferred | 64538 | v0.9.0 |
| `Cgt` | `daemonRestartReasonPath` | inferred | 68229 | v0.6.2 |
| `Bxe` | `claimDaemonRestartReason` | inferred | 68232 | v0.6.2 |
| `Vxe` | `setPendingRestartReason` | inferred | 68258 | v0.6.2 |
| `Hxe` | `getPendingRestartReason` | inferred | 68262 | v0.8.0 |
| `Gxe` | `renderRestartWakeMessage` | inferred | 68304 | v0.8.0 |
| `NW` | `resolveRuntimeWriterLockPath` | inferred | 90083 | v0.2.0 |
| `Bgt` | `isProcessAliveByPid` | inferred | 90087 | v0.2.0 |
| `Vgt` | `computeHostBootId` | inferred | 90097 | v0.3.0 |
| `nEe` | `getCachedHostBootId` | inferred | 90114 | v0.3.0 |
| `Hgt` | `isRuntimeWriterLockStale` | inferred | 90118 | v0.2.0 |
| `DW` | `readRuntimeWriterLockFile` | inferred | 90122 | v0.2.0 |
| `MW` | `acquireRuntimeWriterLock` | inferred | 90130 | v0.2.0 |
| `rEe` | `refreshRuntimeWriterLockHeartbeat` | inferred | 90178 | v0.2.0 |
| `AO` | `releaseRuntimeWriterLock` | inferred | 90183 | v0.2.0 |
| `bIe` | `registerSessionMcpRoute` | inferred | 92755 | v0.9.0 |
| `yRt` | `readEnvIntegerOrFallback` | inferred | 93875 | v0.2.0 |
| `TRt` | `computeRuntimeId` | inferred | 94049 | v0.2.0 |
| `NRt` | `reconcileMainSession` | __export | 94297 | v0.8.7 |
| `LRt` | `deliverDaemonRestartWakes` | __export | 94585 | v0.8.0 |
| `KRt` | `parseHostHeaderHostname` | inferred | 95370 | v0.7.0 |
| `ZRt` | `parseOriginHostname` | inferred | 95380 | v0.7.0 |
| `eIt` | `createDaemon` | __export | 95430 | v0.2.0 |
| `tIt` | `shutdownDaemon` | __export | 96571 | v0.8.10 |
| `nIt` | `main` | __export | 96574 | v0.2.0 |

## 01-spine-wal

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Bs` | `iterateStreamLines` | inferred | 33445 | v0.8.0 |
| `Ma` | `stringifyJsonlRecord` | inferred | 33479 | v0.8.0 |
| `Bu` | `memoizeIndexLoad` | inferred | 33486 | v0.8.0 |
| `dc` | `isIndexLoadStillCurrent` | inferred | 33491 | v0.8.0 |
| `an` | `writeFileAtomic` | inferred | 33503 | v0.2.0 |
| `qn` | `writeJsonFileAtomic` | inferred | 33519 | v0.2.0 |
| `Le` | `ensureDirectoryExists` | inferred | 33532 | v0.2.0 |
| `Stt` | `enqueuePartitionAppend` | inferred | 33638 | v0.2.0 |
| `ktt` | `generateSpineEventId` | inferred | 33643 | v0.2.0 |
| `gv` | `formatEventPartitionName` | inferred | 33647 | v0.2.0 |
| `Yt` | `createSpineEvent` | inferred | 33651 | v0.2.0 |
| `Ett` | `appendEventToPartition` | inferred | 33658 | v0.2.0 |
| `yv` | `resolveEventIdIndexPath` | inferred | 33681 | v0.2.0 |
| `Rtt` | `appendEventIdIndexEntry` | inferred | 33684 | v0.2.0 |
| `Xt` | `atomicAppendEvent` | inferred | 33693 | v0.2.0 |
| `To` | `readEventById` | inferred | 33702 | v0.3.1 |
| `Itt` | `readEventAtIndexedOffset` | inferred | 33710 | v0.3.1 |
| `Ttt` | `scanPartitionsForEventId` | inferred | 33728 | v0.2.0 |
| `fq` | `lookupEventIdIndexEntry` | inferred | 33745 | v0.2.0 |
| `$tt` | `getOrCreateEventIdIndexCache` | inferred | 33759 | v0.2.0 |
| `Ptt` | `isUsableEventIndexEntry` | inferred | 33769 | v0.8.2 |
| `Ctt` | `loadEventIdIndex` | inferred | 33772 | v0.2.0 |
| `sce` | `findEventInPartitionFile` | inferred | 33809 | v0.8.0 |
| `ace` | `readSpineIndexRetentionDays` | inferred | 33823 | v0.8.0 |
| `uce` | `pruneEventIdIndexByRetention` | inferred | 33829 | v0.8.0 |
| `ds` | `initSpineEventLogModule` | inferred | 33871 | v0.8.0 |
| `oI` | `spineEventDedupStore` | inferred | 88032 | v0.2.0 |
| `sI` | `computeDedupKey` | inferred | 88092 | v0.2.0 |
| `qv` | `loadRegistryDedupStore` | inferred | 88253 | v0.2.0 |
| `jW` | `readPartitionByteRange` | inferred | 90197 | v0.8.2 |
| `uEe` | `iteratePartitionLinesBackward` | inferred | 90209 | v0.8.2 |
| `Wgt` | `resolveTailCursorEndOffset` | inferred | 90221 | v0.8.2 |
| `iEe` | `readPartitionTail` | inferred | 90236 | v0.8.2 |
| `lEe` | `readSpineTail` | inferred | 90275 | v0.3.2 |
| `QSt` | `shouldKeepRouteDeliverEvent` | inferred | 93724 | v0.8.4 |
| `HIe` | `stripSpineEventToEnvelope` | inferred | 93728 | v0.8.4 |
| `ekt` | `redactSpineEventForExternal` | inferred | 93742 | v0.8.4 |
| `tkt` | `checkReservedRecordSource` | inferred | 93787 | v0.8.4 |
| `GIe` | `recordExternalSpineEvent` | inferred | 93798 | v0.8.4 |

## 02-gateway-rpc

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `UR` | `isJsonRpcRequest` | inferred | 33048 | v0.2.0 |
| `Ie` | `isRecord` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 33054 | v0.2.0 |
| `Si` | `isOptionalString` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 33058 | v0.2.0 |
| `vU` | `initProtocolEffortModule` | inferred, published source (@openduo/protocol@0.8.4 effort.ts) | 33068 | v0.8.0 |
| `wU` | `isSystemRuntimeInfo` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33073 | v0.2.0 |
| `SU` | `isRuntimeInfoParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33077 | v0.2.0 |
| `kU` | `isSessionArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33084 | v0.5.0 |
| `Wle` | `isSessionListKind` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33088 | v0.5.4 |
| `xU` | `isSessionListParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33092 | v0.5.4 |
| `EU` | `isSessionSetAliasParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33096 | v0.5.4 |
| `RU` | `isSessionWakeParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33100 | v0.8.2 |
| `IU` | `isSessionNotifyParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33104 | v0.5.4 |
| `TU` | `isSessionModelParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33108 | v0.8.0 |
| `$U` | `isSessionEffortParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33112 | v0.8.0 |
| `PU` | `isSessionCompactParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33116 | v0.5.8 |
| `CU` | `isSessionConfigParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33120 | v0.5.10 |
| `ctt` | `isNonEmptyText` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33132 | v0.8.4 |
| `OU` | `unknownKeyProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33136 | v0.8.4 |
| `Zle` | `textKeysProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33141 | v0.8.4 |
| `rh` | `renderParamsProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33149 | v0.8.4 |
| `Yle` | `describeConversationProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33156 | v0.8.4 |
| `AU` | `describeMemoryReadProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33160 | v0.8.4 |
| `NU` | `describeSpineCatProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33164 | v0.8.4 |
| `DU` | `describeSpineRecordProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33176 | v0.8.4 |
| `MU` | `initProtocolSystemModule` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 33179 | v0.7.1 |
| `jU` | `isModelRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33206 | v0.8.4 |
| `LU` | `isChannelIngressParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33210 | v0.2.0 |
| `FU` | `isChannelFileUploadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33214 | v0.2.0 |
| `zU` | `isChannelFileDownloadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33218 | v0.2.0 |
| `fv` | `isChannelPullParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33222 | v0.2.0 |
| `UU` | `isChannelCommandParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33226 | v0.2.0 |
| `qU` | `isChannelAckParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33230 | v0.2.0 |
| `BU` | `isChannelDescribeParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33234 | v0.5.0 |
| `VU` | `isChannelSpawnParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33238 | v0.5.0 |
| `ftt` | `isAttachmentArray` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33246 | v0.2.0 |
| `ptt` | `isChannelCapabilities` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33250 | v0.2.0 |
| `mtt` | `isMimePattern` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33257 | v0.2.0 |
| `Xle` | `initChannelProtocolModule` | inferred | 33260 |  |
| `WU` | `isJobCreateParams` | inferred | 33266 | v0.2.0 |
| `JU` | `isJobGetParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33270 | v0.2.0 |
| `GU` | `isJobListParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33274 | v0.2.0 |
| `KU` | `isJobArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33278 | v0.8.2 |
| `ZU` | `isJobRescheduleParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33282 | v0.8.2 |
| `YU` | `isJobInterruptParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33286 | v0.8.2 |
| `Qle` | `initProtocolJobModule` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33289 | v0.7.1 |
| `XU` | `isSystemStatusParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33298 |  |
| `QU` | `isSystemConfigParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33302 |  |
| `eq` | `isSpineTailParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33306 | v0.3.2 |
| `tq` | `isSpineActivityParams` | inferred | 33310 | v0.8.9 |
| `nq` | `isDashboardShareStopParams` | inferred, published source (@openduo/protocol@0.8.10 dashboard.ts) | 33314 | v0.8.10 |
| `HR` | `isDashboardShareParams` | inferred | 33318 | v0.8.9 |
| `Rh` | `isValidChannelId` | inferred | 37117 | v0.2.0 |
| `Ih` | `assertValidChannelId` | inferred | 37121 | v0.2.0 |
| `ps` | `readChannelDescriptor` | inferred | 37161 | v0.2.0 |
| `Iot` | `generateOutboxRecordId` | inferred | 37344 | v0.2.0 |
| `zv` | `resolveOutboxRecordPath` | inferred | 37348 | v0.2.0 |
| `Va` | `createOutboxRecord` | inferred | 37352 | v0.2.0 |
| `Tot` | `writeOutboxRecordFile` | inferred | 37365 | v0.2.0 |
| `Ha` | `persistOutboxRecord` | inferred | 37382 | v0.2.0 |
| `Jq` | `indexOutboxRecordByEventId` | inferred | 37388 | v0.2.0 |
| `Wa` | `readOutboxRecord` | inferred | 37396 | v0.2.0 |
| `EI` | `listAllOutboxRecords` | inferred | 37421 | v0.2.0 |
| `Th` | `findOutboxRecordByEventId` | inferred | 37457 | v0.2.0 |
| `Cf` | `recordOutboxDeliveryAttempt` | inferred | 37465 | v0.2.0 |
| `Gq` | `resolveOutboxByEventIndexPath` | inferred | 37485 | v0.2.0 |
| `ppe` | `resolveOutboxSentIdsPath` | inferred | 37489 | v0.2.0 |
| `Pot` | `getOutboxByEventIndexCache` | inferred | 37493 | v0.2.0 |
| `Cot` | `loadOutboxByEventIndex` | inferred | 37502 | v0.2.0 |
| `Oot` | `appendOutboxByEventIndexEntry` | inferred | 37519 | v0.2.0 |
| `$h` | `recordOutboxSentId` | inferred | 37549 | v0.2.0 |
| `RI` | `resolveOutboxReplayDir` | inferred | 37555 | v0.3.0 |
| `Aot` | `sanitizeReplayFileSegment` | inferred | 37559 | v0.3.0 |
| `Wu` | `resolveOutboxReplayFilePath` | inferred | 37563 | v0.3.0 |
| `Kq` | `resolveOutboxByIdIndexPath` | inferred | 37574 | v0.3.0 |
| `Gs` | `lookupOutboxByIdIndexEntry` | inferred | 37626 | v0.3.0 |
| `Lot` | `ensureOutboxRecordInReplay` | inferred | 37679 | v0.3.0 |
| `II` | `backfillOutboxByIdIndexFromReplay` | inferred | 37851 | v0.3.0 |
| `zot` | `loadOutboxPendingIndex` | inferred | 37895 | v0.3.1 |
| `kpe` | `appendOutboxPendingQueueRecord` | inferred | 37911 | v0.9.1 |
| `Uot` | `removeOutboxPendingQueueRecord` | inferred | 37915 | v0.9.1 |
| `xpe` | `listRetryableOutboxRecords` | inferred | 37919 | v0.3.1 |
| `Ch` | `refreshSessionIndexEntry` | inferred | 38154 | v0.5.4 |
| `jpe` | `listVoidChannelSessions` | inferred | 38188 | v0.8.4 |
| `AI` | `writeVoidSessionOutboxRecord` | inferred | 38200 | v0.8.4 |
| `JSe` | `updateDeliveryCursorFile` | inferred | 66368 | v0.5.6 |
| `pht` | `hashDeliveryCursorKey` | inferred | 66385 | v0.2.0 |
| `KSe` | `resolveDeliveryCursorPath` | inferred | 66389 | v0.2.0 |
| `LS` | `loadDeliveryCursorWithTelemetry` | inferred | 66392 | v0.2.0 |
| `ZSe` | `readDeliveryCursorFile` | inferred | 66401 | v0.8.0 |
| `Y6` | `advanceOptimisticDeliveryCursor` | inferred | 66444 | v0.3.0 |
| `zS` | `readOutboxRecordsPastCursor` | inferred | 66544 | v0.2.0 |
| `QSe` | `replayOutboxBacklogToSubscriber` | inferred | 66602 | v0.4.4 |
| `rke` | `listSessionDeliveryCursors` | inferred | 66636 | v0.8.2 |
| `mO` | `readLatestDeliveryCursorUpdate` | inferred | 66686 | v0.8.2 |
| `Zc` | `hasNonEmptyDisplayName` | inferred | 66832 | v0.5.4 |
| `xht` | `filterDeliverableSessions` | inferred | 66876 | v0.8.4 |
| `zht` | `isPlainObjectRecord` | inferred | 67112 | v0.8.4 |
| `ks` | `deliverRouteEventToSession` | inferred | 67115 | v0.4.4 |
| `ky` | `DAEMON_TOKEN_ENV_KEY` | __export | 71360 |  |
| `Ipe` | `lookupInjectionPrompt` | inferred | 88220 | v0.5.7 |
| `Lpe` | `ensureIngestChannelDescriptor` | inferred | 88240 | v0.2.0 |
| `zpe` | `readRoutingTarget` | inferred | 88259 | v0.2.0 |
| `Hpe` | `canonicalizeGatewayCommand` | inferred | 88272 | v0.2.0 |
| `NI` | `parseInjectionPromptCommand` | inferred | 88282 | v0.5.7 |
| `Wpe` | `expandInjectionPromptCommand` | inferred | 88298 | v0.5.7 |
| `Uv` | `parseGatewayCommandText` | inferred | 88307 | v0.2.0 |
| `n2` | `classifyGatewayCommandIntent` | inferred | 88323 | v0.2.0 |
| `Zot` | `resolveRoutingTarget` | inferred | 88333 | v0.2.0 |
| `Jpe` | `ingestChannelMessage` | inferred | 88338 | v0.2.0 |
| `Bv` | `ingestChannelCommand` | inferred | 88361 | v0.2.0 |
| `Gpe` | `appendBeforeExecuteGateway` | inferred | 88387 | v0.2.0 |
| `Kpe` | `probeEventsAppendable` | inferred | 88511 | v0.2.0 |
| `Yot` | `replyToGatewayCommandEvent` | inferred | 88526 | v0.2.0 |
| `nst` | `executeGatewayCommand` | inferred | 88648 | v0.2.0 |
| `rst` | `writeIngressSnapshot` | inferred | 88871 | v0.2.0 |
| `Yke` | `saveChannelUploadToInbox` | inferred | 88932 | v0.2.0 |
| `Xke` | `readFileAsBase64` | inferred | 88956 | v0.2.0 |
| `cgt` | `sanitizeUploadFileName` | inferred | 88960 | v0.2.0 |
| `Lxe` | `formatSessionAliasCommand` | inferred | 89580 | v0.8.7 |
| `Egt` | `listMainAliasHolderKeys` | inferred | 89586 | v0.8.7 |
| `Rgt` | `checkMainAliasCallerAuthority` | inferred | 89590 | v0.8.7 |
| `Igt` | `renderNewMainSessionNotice` | inferred | 89610 | v0.8.7 |
| `Tgt` | `renderFormerMainSessionNotice` | inferred | 89615 | v0.8.7 |
| `TW` | `deliverMainRoleNoticeSafely` | inferred | 89619 | v0.8.7 |
| `Fxe` | `announceMainSessionChange` | inferred | 89633 | v0.8.7 |
| `PO` | `setSessionAliasAndReindex` | inferred | 89642 | v0.5.4 |
| `zxe` | `setSessionAliasWithMainRole` | inferred | 89659 | v0.8.7 |
| `$gt` | `renderAmbiguousMainAliasNotice` | inferred | 89695 | v0.8.7 |
| `Uxe` | `reconcileMainSessionAtBoot` | inferred | 89699 | v0.8.7 |
| `OW` | `createSessionSubscriptionRegistry` | inferred | 89893 | v0.2.0 |
| `cEe` | `readSpineActivityWindow` | inferred | 90346 | v0.8.9 |
| `rd` | `MemoryReadRpcError` | inferred | 90383 | v0.8.4 |
| `H0e` | `isPathInsideBaseDir` | inferred | 90385 | v0.8.4 |
| `W0e` | `readMemoryFileForRpc` | inferred | 90389 | v0.8.4 |
| `iA` | `TAILCAT_PINNED_VERSION` | inferred | 90436 |  |
| `J0e` | `DASHBOARD_SHARE_DEFAULT_TTL_MINUTES` | inferred | 90438 |  |
| `dbt` | `DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS` | inferred | 90439 |  |
| `Ki` | `DashboardShareError` | inferred | 90445 | v0.8.9 |
| `fbt` | `generateSharePin` | inferred | 90448 | v0.8.10 |
| `pbt` | `buildTailcatServeArgs` | inferred | 90452 | v0.8.9 |
| `hbt` | `buildDashboardShareLinks` | inferred | 90461 | v0.8.9 |
| `gbt` | `buildDashboardShareUrl` | inferred | 90470 | v0.8.10 |
| `X0e` | `createDashboardShareManager` | inferred | 90537 | v0.8.9 |
| `Q0e` | `renderDashboardShareNotice` | inferred | 90661 | v0.8.10 |
| `aRe` | `computeEarliestCreatedMonth` | inferred | 90790 | v0.8.10 |
| `oA` | `createShareRequestCoalescer` | inferred | 90982 | v0.8.10 |
| `sA` | `openDashboardShareListener` | inferred | 91006 | v0.8.10 |
| `gRe` | `openPublicShareListener` | inferred | 91137 | v0.8.10 |
| `vRe` | `describeShareSpineCatProblem` | inferred | 91183 | v0.8.10 |
| `MIe` | `runSpineCatCommand` | inferred | 93218 | v0.8.4 |
| `bp` | `SpineRpcParamsError` | inferred | 93719 | v0.8.4 |
| `JIe` | `runSpineCatRpc` | inferred | 93762 | v0.8.4 |
| `ft` | `JsonRpcInvalidParamsError` | inferred | 93843 | v0.2.0 |
| `ECe` | `bindSessionSourceChannel` | inferred | 93846 | v0.8.4 |
| `ICe` | `DASHBOARD_SHARE_PARAMS_ERROR` | inferred | 93853 |  |
| `TCe` | `READ_ONLY_METHOD_ERROR` | inferred | 93854 |  |
| `$Ce` | `assertWsChannelIdentityParams` | inferred | 93860 | v0.2.0 |
| `DZ` | `normalizeReturnMask` | inferred | 93986 | v0.2.0 |
| `xRt` | `sessionKeyChannelPrefix` | inferred | 93993 | v0.2.0 |
| `RRt` | `normalizeChannelCapabilityDeclarations` | inferred | 94016 | v0.3.3 |
| `IRt` | `recordChannelCapabilityDeclaration` | inferred | 94026 | v0.2.0 |
| `Tp` | `resolveExistingDirRealpath` | inferred | 94057 | v0.2.0 |
| `MCe` | `ensureAbsoluteWorkspaceDir` | inferred | 94067 | v0.2.0 |
| `PCe` | `resolveIngressWorkspace` | inferred | 94074 | v0.2.0 |
| `PRt` | `describeChannelInstance` | inferred | 94135 | v0.5.0 |
| `CRt` | `archiveSessionIfQuiescent` | inferred | 94202 | v0.5.0 |
| `ARt` | `runSessionSetAliasRpc` | inferred | 94280 | v0.8.7 |
| `jCe` | `buildMainRoleContext` | inferred | 94284 | v0.8.7 |
| `DRt` | `resolveSessionByExactKey` | inferred | 94301 | v0.8.4 |
| `$p` | `resolveSessionByKeyOrAlias` | inferred | 94313 | v0.5.4 |
| `MRt` | `scheduleSessionWakeRecord` | inferred | 94360 | v0.8.2 |
| `WN` | `deliverExternalSessionNotify` | inferred | 94420 | v0.5.4 |
| `jRt` | `replayIdempotentSessionNotify` | inferred | 94560 | v0.8.4 |
| `FRt` | `readOrSetSessionModel` | inferred | 94610 | v0.8.0 |
| `zRt` | `readOrSetSessionEffort` | inferred | 94640 | v0.8.0 |
| `URt` | `enqueueSessionCompactCommand` | inferred | 94670 | v0.5.8 |
| `FCe` | `checkChannelRuntimeRebindConflict` | inferred | 94781 | v0.8.3 |
| `BRt` | `applySessionConfigVerb` | inferred | 94790 | v0.5.10 |
| `GRt` | `upsertChannelSpawnDescriptor` | inferred | 95256 | v0.5.0 |
| `YRt` | `isLoopbackBindHost` | __export | 95389 | v0.7.0 |
| `XRt` | `resolveRemoteListenerConfig` | __export | 95396 | v0.7.0 |
| `QRt` | `wsDefaultMaxPayload` | __export | 95422 | v0.8.7 |

## 03-session-actor

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `At` | `classifySessionKey` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 33021 | v0.5.0 |
| `Hle` | `isMainSessionCandidate` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 33025 | v0.8.7 |
| `cv` | `resolveMainSession` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 33029 | v0.8.7 |
| `bU` | `initMainSessionAliasModule` | inferred | 33043 | v0.8.7 |
| `gf` | `moveFileIntoDirectory` | inferred | 33887 | v0.5.6 |
| `Vs` | `hashSessionKey` | inferred | 33907 | v0.2.0 |
| `Ur` | `resolveSessionDir` | inferred | 33911 | v0.2.0 |
| `Dtt` | `resolveSessionsArchiveRoot` | inferred | 33915 | v0.4.5 |
| `sh` | `resolveArchivedSessionDir` | inferred | 33919 | v0.4.5 |
| `$o` | `isSessionArchived` | inferred | 33923 | v0.5.6 |
| `_v` | `resolveSessionInboxDir` | inferred | 33927 | v0.2.0 |
| `ah` | `resolveSessionMailboxPendingDir` | inferred | 33931 | v0.3.1 |
| `fc` | `resolveSessionMetaPath` | inferred | 33935 | v0.2.0 |
| `La` | `resolveSessionStatePath` | inferred | 33939 | v0.2.0 |
| `bv` | `listPendingInboxFiles` | inferred | 33949 | v0.5.6 |
| `vv` | `probeSessionPendingWork` | inferred | 33964 | v0.6.0 |
| `fce` | `rehydrateSessionState` | inferred | 33978 | v0.4.0 |
| `hq` | `moveSessionDirToArchive` | inferred | 33996 | v0.4.5 |
| `zi` | `runWithSessionMutex` | inferred | 34026 | v0.3.1 |
| `tI` | `tryMarkSessionArchiving` | inferred | 34039 | v0.5.0 |
| `nI` | `clearSessionArchiving` | inferred | 34043 | v0.5.0 |
| `Wn` | `isSessionArchiving` | inferred | 34047 | v0.5.0 |
| `pc` | `assertSessionNotArchiving` | inferred | 34051 | v0.5.0 |
| `Hs` | `initSessionLockAndArchivingModule` | inferred | 34054 | v0.5.0 |
| `gce` | `isMailboxMergeReadError` | inferred | 34078 |  |
| `qtt` | `ensureSessionMailboxPendingDir` | inferred | 34093 | v0.3.1 |
| `hc` | `enqueueSessionInboxLine` | inferred | 34097 | v0.2.0 |
| `iI` | `mergeInboxIntoMailbox` | inferred | 34108 | v0.2.0 |
| `Sv` | `listMailboxPendingItems` | inferred | 34167 | v0.3.1 |
| `Ws` | `deleteMailboxPendingItemsByEventIds` | inferred | 34189 | v0.3.1 |
| `yce` | `removeOrphanMailboxItemFiles` | inferred | 34218 | v0.4.2 |
| `yf` | `initMailboxMergeModule` | inferred | 34255 | v0.5.6 |
| `_c` | `isAgyPromptOverrideRefused` | inferred | 36370 | v0.9.0 |
| `wh` | `notifySessionFileChanged` | inferred | 36869 | v0.5.0 |
| `If` | `stripUndefinedFieldsDeep` | inferred | 36889 | v0.2.0 |
| `Dv` | `isReservedMainAliasChange` | inferred | 36898 | v0.8.7 |
| `Sh` | `ensureSessionDescriptorAndStateFiles` | inferred | 36901 | v0.2.0 |
| `Oo` | `readSessionMetaFile` | inferred | 36936 | v0.2.0 |
| `Lq` | `updateSessionDisplayName` | inferred | 36945 | v0.5.4 |
| `at` | `readSessionRuntimeState` | inferred | 36970 | v0.2.0 |
| `kh` | `readAllSessionStateFiles` | inferred | 36978 | v0.4.0 |
| `tt` | `patchSessionRuntimeState` | inferred | 36996 | v0.2.0 |
| `Tf` | `mutateSessionRuntimeState` | inferred | 37033 | v0.5.0 |
| `Js` | `clearSessionRuntimeStateField` | inferred | 37069 | v0.5.0 |
| `yr` | `initReservedMainAliasModule` | inferred | 37095 | v0.2.0 |
| `e2` | `isUserVisibleSessionKey` | inferred | 38058 | v0.5.0 |
| `Ph` | `buildSessionIndexFromDisk` | inferred | 38061 | v0.5.0 |
| `Ape` | `createEmptySessionIndex` | inferred | 38071 | v0.5.0 |
| `Npe` | `buildSessionIndexEntry` | inferred | 38075 | v0.5.0 |
| `Dpe` | `createMapBackedSessionIndex` | inferred | 38099 | v0.5.0 |
| `Oh` | `resolveSessionChannelRuntime` | inferred | 38163 | v0.8.4 |
| `Gu` | `isVoidRuntimeSession` | inferred | 38171 | v0.8.4 |
| `Of` | `initVoidRuntimeModule` | inferred | 38217 | v0.8.4 |
| `XP` | `initCallerSessionEnvModule` | inferred | 56080 | v0.8.4 |
| `cC` | `issueWorkerToolContextToken` | inferred | 56980 | v0.8.0 |
| `Fbe` | `lookupWorkerToolContext` | inferred | 56986 | v0.8.0 |
| `pS` | `initWorkerToolContextModule` | inferred | 56989 | v0.8.0 |
| `jwe` | `assertJobWorkspaceUsable` | inferred | 62676 | v0.5.5 |
| `Bwe` | `extractJobSdkConfig` | inferred | 62808 | v0.6.2 |
| `ASe` | `readAllSessionSummaries` | inferred, historical export (v0.2.0..v0.9.0) | 65919 | v0.2.0 |
| `yO` | `listSessionIndexSummaries` | inferred | 66848 | v0.5.4 |
| `uke` | `formatViewSessionsListLine` | inferred | 66896 | v0.8.2 |
| `Iht` | `renderActiveSessionsListing` | inferred | 66900 | v0.8.2 |
| `Tht` | `renderViewSessionDetail` | inferred | 66915 | v0.8.2 |
| `pke` | `runViewSessionsTool` | inferred | 66933 | v0.2.0 |
| `iW` | `initViewSessionsToolModule` | inferred | 66945 | v0.8.2 |
| `OO` | `archiveSessionDirUnlessAlreadyArchiving` | inferred | 68315 | v0.5.6 |
| `Qxe` | `archiveSessionAndArtifacts` | inferred | 68331 | v0.5.0 |
| `Zxe` | `readStateSourceChannelId` | inferred | 68472 | v0.5.0 |
| `Xxe` | `listArchivedCopiesNewestFirst` | inferred | 68493 | v0.5.0 |
| `uTe` | `extractUrlHost` | inferred | 72345 | v0.7.0 |
| `TTe` | `drainSessionMailbox` | inferred | 72905 | v0.2.0 |
| `Pi` | `classifySessionKeyOrUnknown` | inferred | 73730 | v0.3.0 |
| `Zkt` | `clearPendingGatewayNotice` | inferred | 74075 | v0.2.0 |
| `Ykt` | `setPendingInterruptedContext` | inferred | 74078 | v0.2.0 |
| `Xkt` | `clearPendingInterruptedContext` | inferred | 74084 | v0.2.0 |
| `Qkt` | `clearPendingSkipRewind` | inferred | 74087 | v0.2.0 |
| `Rk` | `buildSessionInfoFromState` | inferred | 74583 | v0.2.0 |
| `Rxt` | `classifySessionPlane` | inferred | 74627 | v0.2.0 |
| `BTe` | `requestPiWorkerCatalog` | inferred | 74949 | v0.8.0 |
| `$k` | `resolvePiAgentDir` | inferred | 75416 | v0.8.0 |
| `Pk` | `readPiAgentSettings` | inferred | 75420 | v0.8.0 |
| `JTe` | `selectInstructionsFingerprint` | inferred | 75446 | v0.8.0 |
| `uK` | `canonicalizeJsonValue` | inferred | 75450 | v0.8.0 |
| `GTe` | `buildPiConfigSignature` | inferred | 75459 | v0.8.0 |
| `nN` | `buildWorkerToolSpecs` | inferred | 75475 | v0.9.1 |
| `yPe` | `stringifyExecutionToolInput` | inferred | 81542 | v0.2.0 |
| `_Pe` | `computeStreamEventDedupKey` | inferred | 81552 | v0.2.0 |
| `bPe` | `buildSessionExecutionPayload` | inferred | 81556 | v0.2.0 |
| `Gk` | `channelKindFromSessionKey` | inferred | 81586 | v0.2.0 |
| `SPe` | `listDefaultClaudeToolNames` | inferred | 81599 | v0.2.0 |
| `dZ` | `inferActorOriginFromSessionKey` | inferred | 81603 | v0.4.0 |
| `kPe` | `classifySessionPoolKind` | inferred | 81615 | v0.2.0 |
| `xPe` | `isAvailableWorkspacePath` | inferred | 81619 | v0.2.0 |
| `e_` | `SESSION_SCHEMA_VERSION` | __export | 81627 |  |
| `EPe` | `createJobSessionFinalizer` | inferred | 81632 | v0.8.0 |
| `DN` | `computeInstructionsFingerprint` | __export | 83731 | v0.4.5 |
| `RZ` | `computeNonBoardInstructionsFingerprint` | __export | 83740 | v0.5.10 |
| `jN` | `diffStreamingConfigSignature` | __export | 83747 | v0.5.10 |
| `LN` | `runInstructionsFingerprintGuard` | __export | 83779 | v0.4.5 |
| `tCe` | `collectInstructionsInputs` | inferred | 83930 | v0.5.1 |
| `ex` | `initInstructionsFingerprintModule` | inferred | 83965 | v0.2.0 |
| `IZ` | `narrowToModelSettableAdapter` | inferred | 83979 | v0.8.0 |
| `TZ` | `computeStreamingConfigSignature` | inferred | 83983 | v0.8.0 |
| `FN` | `readLiveStreamContextToken` | inferred | 84001 | v0.8.0 |
| `$Z` | `isLiveStreamRebuildRequired` | inferred | 84011 | v0.8.0 |
| `zN` | `flagStreamRecreationOnModelReject` | inferred | 84017 | v0.8.0 |
| `rCe` | `createModelCommandResolvers` | inferred | 84035 | v0.8.0 |
| `aCe` | `prependPendingInterruptMarker` | inferred | 84187 | v0.8.2 |
| `uCe` | `snapshotInflightEventIds` | inferred | 84208 | v0.8.0 |
| `Ip` | `teardownStreamingSession` | inferred | 84213 | v0.8.0 |
| `PZ` | `waitForWakeOrIdleTimeout` | inferred | 84228 | v0.8.0 |
| `tx` | `shutdownActorRuntimeAdapter` | inferred | 84242 | v0.8.0 |
| `OZ` | `memoizeAvailabilityProbeUntilOk` | inferred | 84934 | v0.8.3 |
| `W0t` | `createSessionManager` | __export | 84941 | v0.2.0 |
| `oRt` | `createMetaSession` | __export | 87049 | v0.2.0 |
| `sRt` | `sweepTombstonedSessionRecords` | __export | 87594 | v0.5.6 |
| `mp` | `resolveMainSessionFromIndex` | inferred | 89576 | v0.8.7 |
| `Lgt` | `IDLE_COMPACT_FIRE_CAP_PER_SWEEP` | inferred | 89732 |  |
| `eEe` | `createIdleCompactSweeper` | inferred | 89734 | v0.5.10 |
| `FZ` | `resolvePreemptFromCommandText` | inferred | 93998 | v0.2.0 |
| `$Rt` | `classifySessionPlaneByKey` | inferred | 94054 | v0.2.0 |
| `LCe` | `resolveIsolatedPlaneKind` | inferred | 94356 | v0.8.2 |

## 04-cognition-prompt

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `dS` | `resolveMetaPromptText` | __export | 56537 | v0.2.0 |
| `cH` | `resolveRolePromptText` | __export | 56546 | v0.8.7 |
| `sC` | `composeIdentityLayer` | __export | 56556 | v0.8.7 |
| `Vct` | `renderJobAcceptanceBlock` | inferred | 56563 | v0.8.0 |
| `Nbe` | `renderJobMissionBlock` | __export | 56569 | v0.4.5 |
| `Dbe` | `renderPromptLayers` | __export | 56576 | v0.7.1 |
| `fS` | `buildSystemPromptForChannelConfig` | __export | 56603 | v0.2.0 |
| `ey` | `formatLocalTimestampWithZone` | inferred | 63305 | v0.5.0 |
| `Xwe` | `extractSystemPromptAppend` | __export | 63658 | v0.4.4 |
| `Wxe` | `decideRestartHintInjection` | inferred | 68270 | v0.5.2 |
| `Jxe` | `renderDaemonRestartHint` | inferred | 68299 | v0.5.2 |
| `bTe` | `decideBoardUpdatedInjection` | inferred | 72752 | v0.5.10 |
| `vTe` | `renderBoardUpdatedHint` | inferred | 72776 | v0.5.10 |
| `Ikt` | `projectJobPromptContext` | inferred | 72824 | v0.8.0 |
| `Dt` | `escapeXmlText` | inferred | 73711 | v0.2.0 |
| `jkt` | `renderJobCompleteReceiptGuidance` | inferred | 73734 | v0.4.0 |
| `JG` | `extractStandInOwnerInfo` | inferred | 73742 | v0.8.7 |
| `GG` | `renderForOwnerAttribute` | inferred | 73748 | v0.8.7 |
| `PTe` | `describeStandInJobOwner` | inferred | 73752 | v0.8.7 |
| `Lkt` | `renderJobFailureNotification` | inferred | 73760 | v0.4.0 |
| `Fkt` | `renderSessionNotifyBlock` | inferred | 73769 | v0.3.0 |
| `QA` | `renderMailboxEventPrompt` | inferred | 73789 | v0.2.0 |
| `zkt` | `renderSkipRewindBlock` | inferred | 73873 | v0.2.0 |
| `qkt` | `resolvePendingCompactNotice` | inferred | 73887 | v0.5.10 |
| `Bkt` | `renderSmartCompactNoticeBlock` | inferred | 73910 | v0.5.10 |
| `CTe` | `formatElapsedDuration` | inferred | 73919 | v0.3.0 |
| `Vkt` | `computeTimeGapContext` | inferred | 73930 | v0.8.0 |
| `Hkt` | `renderTimeGapContextBlock` | inferred | 73939 | v0.3.0 |
| `Jkt` | `renderJobTickBlock` | inferred | 73953 | v0.4.5 |
| `Gkt` | `buildTransientUserBlocks` | inferred | 73967 | v0.2.0 |
| `KPe` | `transcludeBroadcastBoard` | inferred | 83580 | v0.5.2 |
| `$0t` | `renderTranscludedFiles` | inferred | 83588 | v0.5.2 |
| `ZPe` | `resolveBoardIncludes` | inferred | 83595 | v0.5.2 |
| `C0t` | `realpathOrSelf` | inferred | 83629 | v0.5.2 |
| `HPe` | `normalizeIncludePathKey` | inferred | 83637 | v0.5.2 |
| `O0t` | `stripBoardIncludeFrontmatter` | inferred | 83642 | v0.5.2 |
| `A0t` | `parseBoardFileContent` | inferred | 83650 | v0.5.2 |
| `N0t` | `stripBoardHtmlComments` | inferred | 83661 | v0.5.2 |
| `D0t` | `collectBoardIncludePaths` | inferred | 83678 | v0.5.2 |
| `M0t` | `normalizeBoardIncludeToken` | inferred | 83707 | v0.5.2 |
| `j0t` | `isBoardIncludePathCandidate` | inferred | 83713 | v0.5.2 |
| `L0t` | `resolveBoardIncludePath` | inferred | 83717 | v0.5.2 |
| `YPe` | `initBoardTransclusionModule` | inferred | 83720 | v0.5.2 |
| `eCe` | `selectSessionRolePrompt` | inferred | 83924 | v0.8.7 |

## 05-drain-turn

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `kbe` | `runSkipTool` | inferred | 56045 | v0.2.0 |
| `Qs` | `initSkipToolModule` | inferred | 56068 | v0.2.0 |
| `lS` | `isAbortLikeError` | __export | 56436 |  |
| `ry` | `normalizeTurnAbortReason` | inferred | 63483 | v0.9.1 |
| `IS` | `initInterruptMarkerTextModule` | inferred | 63505 | v0.8.2 |
| `Ywe` | `computeCodexTurnUsage` | __export | 63634 | v0.5.6 |
| `$Se` | `detectInProcessBreak` | inferred, historical export (v0.5.10..v0.9.0) | 65800 | v0.5.10 |
| `qmt` | `sanitizeDrainRecordSegment` | inferred | 65808 | v0.2.0 |
| `fy` | `drainRecordPath` | inferred, historical export (v0.2.0..v0.9.0) | 65812 | v0.2.0 |
| `py` | `appendDrainRecord` | inferred, historical export (v0.2.0..v0.9.0) | 65815 | v0.2.0 |
| `CSe` | `iterateDrainRecords` | inferred | 65832 | v0.8.2 |
| `uO` | `readDrainRecords` | inferred, historical export (v0.2.0..v0.9.0) | 65844 | v0.2.0 |
| `dy` | `createEmptyUsageSummary` | inferred | 65850 | v0.8.2 |
| `W6` | `accumulateDrainRecordIntoSummary` | inferred | 65899 | v0.8.2 |
| `jS` | `summarizeDrainRecords` | inferred, historical export (v0.2.0..v0.9.0) | 65909 | v0.2.0 |
| `OSe` | `aggregateSessionDrainSummary` | inferred | 65914 | v0.8.2 |
| `NSe` | `addUsageSummaryTotals` | inferred | 65937 | v0.8.10 |
| `DSe` | `readGlobalUsageTotals` | inferred, historical export (v0.4.4..v0.9.0) | 65940 | v0.4.4 |
| `Vmt` | `accumulateNewLedgerBytes` | inferred | 65957 | v0.8.10 |
| `MSe` | `createUsageSummaryCache` | inferred, historical export (v0.8.10..v0.9.0) | 65984 | v0.8.10 |
| `my` | `initDrainRecordModule` | inferred | 66032 | v0.5.10 |
| `Oht` | `extractSessionKeyChannelKind` | inferred | 66973 | v0.2.0 |
| `vke` | `runQueueOutboundAttachmentTool` | inferred | 67029 | v0.9.0 |
| `oW` | `initQueueOutboundAttachmentModule` | inferred | 67060 | v0.2.0 |
| `hTe` | `normalizeInputTokenTotals` | inferred | 72722 | v0.5.6 |
| `gTe` | `computeCacheHitRate` | inferred | 72741 | v0.5.6 |
| `RTe` | `addToNumericField` | inferred | 72788 | v0.3.0 |
| `mu` | `runTimedDrainPhase` | inferred | 72796 | v0.3.0 |
| `Tkt` | `resolveTurnModelWithLayer` | inferred | 72834 | v0.8.1 |
| `$kt` | `resolveTurnEffortWithLayer` | inferred | 72847 | v0.8.1 |
| `Ckt` | `extractServedModelFromUsage` | inferred | 72863 | v0.8.1 |
| `Ek` | `isChannelMessageEvent` | inferred | 72868 | v0.8.1 |
| `Okt` | `buildTurnSdkRunConfig` | inferred | 72872 | v0.2.0 |
| `Akt` | `resolveDrainContextProfileOrRefuse` | inferred | 72886 | v0.7.0 |
| `Is` | `isNonNullObject` | inferred | 73645 | v0.2.0 |
| `on` | `readStringProperty` | inferred | 73649 | v0.2.0 |
| `VG` | `readNonNegativeNumberField` | inferred | 73654 | v0.5.10 |
| `XA` | `extractPayloadMediaRefs` | inferred | 73660 | v0.2.0 |
| `Kkt` | `mergeInterruptedContextTexts` | inferred | 74069 | v0.2.0 |
| `YA` | `clearPendingOutboundAttachments` | inferred | 74090 | v0.2.0 |
| `QG` | `readPendingOutboundAttachments` | inferred | 74093 | v0.2.0 |
| `eK` | `batchDrainItems` | inferred | 74097 | v0.2.0 |
| `OTe` | `loadDrainItemEventCached` | inferred | 74133 | v0.2.0 |
| `kTe` | `parseEventTimestampMs` | inferred | 74145 | v0.2.0 |
| `txt` | `isMergeableDrainBatch` | inferred | 74151 | v0.5.5 |
| `nxt` | `isMergeableChannelMessageBatch` | inferred | 74155 | v0.5.5 |
| `rxt` | `hasUniformDrainCoalesceKey` | inferred | 74163 | v0.5.5 |
| `ZG` | `extractJobCompletePayload` | inferred | 74169 | v0.8.0 |
| `ATe` | `extractJobCompletionJobId` | inferred | 74175 | v0.8.0 |
| `xTe` | `classifyDrainBatchClass` | inferred | 74182 | v0.8.1 |
| `ixt` | `computeDrainCoalesceKey` | inferred | 74186 | v0.9.1 |
| `oxt` | `resolveEventSourceChannelId` | inferred | 74190 | v0.2.0 |
| `sxt` | `renderJobCompletionReceipt` | inferred | 74198 | v0.8.0 |
| `axt` | `collectJobCompletionReceipts` | inferred | 74215 | v0.8.1 |
| `tK` | `renderCoalescedDrainPrompt` | inferred | 74243 | v0.8.1 |
| `lxt` | `createDrainExecutionEventRecorder` | inferred | 74255 | v0.2.0 |
| `cxt` | `renderTurnOutputText` | inferred | 74311 | v0.2.0 |
| `dxt` | `renderManualCompactNotice` | inferred | 74315 | v0.5.5 |
| `fxt` | `isStaleIdleCompactEvent` | inferred | 74321 | v0.5.10 |
| `hxt` | `countCompactGapIntervals` | inferred | 74326 | v0.5.10 |
| `gxt` | `buildCompactStatsRecord` | inferred | 74350 | v0.5.10 |
| `yxt` | `recordIdleCompactFireMetric` | inferred | 74383 | v0.5.10 |
| `_xt` | `runHistoryControlCommand` | inferred | 74391 | v0.5.2 |
| `DTe` | `resolveReplyTargetSessionKeys` | inferred | 74412 | v0.2.0 |
| `wp` | `emitDrainOutputRecords` | inferred | 74415 | v0.2.0 |
| `bxt` | `renderDrainErrorRuntimeHint` | inferred | 74461 | v0.5.6 |
| `ZA` | `handleDrainError` | inferred | 74488 | v0.5.0 |
| `vxt` | `clearModelOverrideOnRuntimeFlip` | inferred | 74544 | v0.5.6 |
| `wxt` | `resolvePendingModelFork` | inferred | 74561 | v0.5.6 |
| `Sxt` | `describeWorkspaceProblem` | inferred | 74598 | v0.2.0 |
| `kxt` | `renderWorkspaceUnavailableNotice` | inferred | 74602 | v0.2.0 |
| `xxt` | `renderRuntimeUnavailableGuidance` | inferred | 74607 | v0.5.4 |
| `Ext` | `renderRuntimeMismatchGuidance` | inferred | 74616 | v0.8.3 |
| `Txt` | `runDrainQueryAndCollectOutboundAttachments` | inferred | 74636 | v0.2.0 |
| `MTe` | `mergeOutboundAttachmentLists` | inferred | 74717 | v0.5.0 |
| `Cxt` | `runDrainTurnWithResumeFallback` | inferred | 74727 | v0.2.0 |
| `Ik` | `initMailboxDrainRunnerModule` | inferred | 74851 | v0.2.0 |

## 06-runtime-claude

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `bbe` | `isAgySubagentToolCall` | inferred | 56038 | v0.9.0 |
| `oH` | `hasParentToolUseId` | inferred | 56093 | v0.5.7 |
| `Ng` | `createAbortErrorWithCause` | inferred | 56099 | v0.2.0 |
| `Pct` | `extractSdkMessageTextChunks` | inferred | 56104 | v0.3.0 |
| `Cct` | `extractStreamTextDeltas` | inferred | 56137 | v0.3.0 |
| `Oct` | `extractStreamThinkingText` | inferred | 56165 | v0.3.0 |
| `Act` | `parseToolUseBlockStart` | inferred | 56187 | v0.3.2 |
| `Nct` | `parseInputJsonDelta` | inferred | 56202 | v0.3.2 |
| `QP` | `handleAgentSdkStreamMessage` | inferred | 56215 | v0.9.1 |
| `Dct` | `stringifyToolResultContent` | inferred | 56288 | v0.3.0 |
| `Mct` | `selectDominantModelByInputTokens` | inferred | 56299 | v0.5.6 |
| `aS` | `mapClaudeResultToDrainUsage` | inferred | 56324 | v0.3.0 |
| `eC` | `resolveClaudeCostBaseline` | inferred | 56347 | v0.8.4 |
| `tC` | `buildClaudeCostBaseline` | inferred | 56356 | v0.8.4 |
| `$be` | `findDeadAllowedToolEntries` | __export | 56409 | v0.5.10 |
| `Pbe` | `splitDisallowedToolsForClaude` | __export | 56414 | v0.5.10 |
| `Mo` | `notAcceptedIfAborted` | __export | 56424 | v0.9.1 |
| `iC` | `isAgentSdkTurnInterruptedError` | __export | 56428 |  |
| `oC` | `isAgentSdkPromptNotAcceptedAbortError` | __export | 56432 |  |
| `uS` | `normalizeOptionalEnvString` | inferred | 56449 | v0.2.0 |
| `Obe` | `probeClaudeAvailability` | __export | 56458 | v0.5.3 |
| `lH` | `isClaudeAvailable` | __export | 56488 | v0.5.3 |
| `cS` | `claudeUnavailableReason` | __export | 56492 | v0.5.3 |
| `Uct` | `primeClaudeAvailability` | __export | 56495 | v0.5.3 |
| `qct` | `__resetClaudeProbeCacheForTest` | __export | 56499 | v0.5.3 |
| `Bct` | `__setClaudeVerifierForTest` | __export | 56503 | v0.5.3 |
| `Abe` | `verifyClaudeCodeRuntimeAvailable` | __export | 56507 | v0.5.0 |
| `dH` | `eventToMessageGenerator` | __export | 56641 | v0.2.0 |
| `aC` | `stringToMessageGenerator` | __export | 56669 | v0.2.0 |
| `Mbe` | `parsePositiveMsEnv` | __export | 56679 | v0.5.8 |
| `Kct` | `disableSystemPromptSnapshot` | inferred | 56685 | v0.8.1 |
| `ep` | `createAgentSdkAdapter` | __export | 56696 | v0.2.0 |
| `Vr` | `AgentSdkPromptNotAcceptedAbortError` | __export | 56954 |  |
| `Gn` | `AgentSdkTurnInterruptedError` | __export | 56954 |  |
| `Mg` | `CLAUDE_CORE_TOOLS` | __export | 56954 |  |
| `ui` | `initAgentSdkAdapterModule` | inferred | 56954 | v0.5.10 |
| `igt` | `buildClaudeSettingsEnvOverrides` | inferred | 67795 | v0.7.0 |
| `Kke` | `materializeClaudeSettingsFile` | inferred | 67848 | v0.7.0 |
| `HS` | `computeContextProfileSignature` | inferred | 67859 | v0.7.0 |
| `WS` | `initMaterializedClaudeSettingsModule` | inferred | 67871 | v0.7.0 |
| `Qke` | `mergeClaudeToolLists` | inferred | 67903 | v0.5.10 |
| `_W` | `applyJobSdkConfigOverride` | inferred | 68033 | v0.6.2 |
| `z0e` | `writeHostClaudeCodeExecutableEnvConfig` | __export | 71286 | v0.5.1 |
| `kJ` | `CLAUDE_CODE_EXECUTABLE_ENV_KEY` | __export | 71360 |  |
| `vp` | `resolveContextCapToken` | inferred | 72298 | v0.7.0 |
| `UA` | `describeContextProfileSource` | inferred | 72308 | v0.7.0 |
| `qA` | `extractProfiledEndpointFields` | inferred | 72322 | v0.7.0 |
| `BA` | `listSortedAliasKeys` | inferred | 72353 | v0.7.0 |
| `oTe` | `buildProfiledExternalRequirement` | inferred | 72362 | v0.7.0 |
| `LG` | `classifyModelContextRequirement` | inferred | 72392 | v0.7.0 |
| `Dy` | `selectProfileIssuesForModel` | inferred | 72418 | v0.7.0 |
| `My` | `resolveClaudeContextRequirement` | inferred | 72534 | v0.7.0 |
| `WA` | `isClaudeRuntimeOrDefault` | inferred | 72560 | v0.8.0 |
| `JA` | `prepareClaudeContextProfile` | inferred | 72563 | v0.7.0 |
| `Rkt` | `resolveAdditionalDirClaudeMdAutoload` | inferred | 72820 | v0.9.1 |
| `Qy` | `createAladuoMcpServer` | inferred | 81473 | v0.9.1 |
| `sCe` | `initAbortableAsyncQueueModule` | inferred | 84131 | v0.3.0 |
| `lCe` | `createClaudeStreamingSessionFactory` | inferred | 84261 | v0.8.0 |

## 07-runtime-codex

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Ag` | `isSuccessfulSkipToolCall` | inferred | 56042 | v0.9.1 |
| `Jwe` | `initCodexTelemetryArgsModule` | inferred | 63509 | v0.9.0 |
| `_6` | `buildCodexDirectOnlyToolConfig` | inferred | 63586 | v0.7.1 |
| `S6` | `isCodexAvailable` | __export | 63592 | v0.5.0 |
| `emt` | `codexUnavailableReason` | __export | 63596 |  |
| `tmt` | `primeCodexAvailability` | __export | 63599 | v0.5.0 |
| `nmt` | `__setCodexAvailabilityForTests` | __export | 63604 | v0.5.0 |
| `PS` | `resolveCodexSandbox` | __export | 63608 | v0.4.4 |
| `Wc` | `checkCodexAvailability` | __export | 63612 | v0.4.4 |
| `k6` | `ensureAgentsMdSymlink` | __export | 63620 | v0.4.4 |
| `Zwe` | `codexNotificationFilterDecision` | __export | 63630 | v0.5.4 |
| `Qwe` | `buildBaseInstructions` | __export | 63662 | v0.4.4 |
| `eSe` | `buildDeveloperInstructions` | __export | 63670 | v0.4.4 |
| `b6` | `buildCodexTurnInput` | __export | 63677 | v0.7.0 |
| `CS` | `createCodexAppServerAdapter` | __export | 63690 | v0.4.4 |
| `imt` | `resolveCodexSandboxForPermissionMode` | inferred | 64210 | v0.4.4 |
| `$S` | `isCodexPlainObject` | inferred | 64223 |  |
| `tSe` | `isImageGenerationItemType` | inferred | 64227 | v0.5.0 |
| `nSe` | `hasImageGenerationRecord` | __export | 64234 | v0.5.7 |
| `rSe` | `extractCodexGeneratedImageAttachment` | __export | 64250 | v0.5.0 |
| `iSe` | `capitalizeFirstChar` | inferred | 64278 | v0.6.0 |
| `oSe` | `warnUnmappedCodexItemOnce` | inferred | 64301 | v0.6.0 |
| `sSe` | `mapItemStartedToExecEvent` | __export | 64309 | v0.4.4 |
| `aSe` | `mapItemCompletedToExecEvent` | __export | 64420 | v0.4.4 |
| `XC` | `ALADUO_TOOL_NAMESPACE` | __export | 64493 |  |
| `cp` | `initCodexAppServerModule` | inferred | 64493 | v0.4.4 |
| `SO` | `buildToolInputJsonSchema` | inferred | 67692 | v0.9.1 |
| `mW` | `isToolErrorResultText` | inferred | 67699 | v0.9.1 |
| `Yc` | `listOfferedToolSpecs` | inferred | 67703 | v0.9.1 |
| `VS` | `initSharedToolSpecListModule` | inferred | 67711 | v0.9.1 |
| `ikt` | `generatePartitionCodexAgents` | __export | 72037 | v0.5.3 |
| `QIe` | `parseAgentMarkdown` | __export | 72111 | v0.5.3 |
| `eTe` | `renderAgentToml` | __export | 72126 | v0.5.3 |
| `mkt` | `generateAllPartitionCodexAgents` | inferred | 72249 | v0.5.3 |
| `RN` | `buildCodexDynamicTools` | inferred | 81520 | v0.9.1 |

## 08-cadence-subconscious

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `PI` | `containsWhitespaceChar` | inferred | 38042 | v0.5.6 |
| `CI` | `isProviderQualifiedModelId` | inferred | 38046 | v0.8.0 |
| `aH` | `PARTITION_CORE_TOOLS` | __export | 56954 |  |
| `ES` | `parseScheduleDurationMs` | inferred | 62486 | v0.6.1 |
| `l6` | `assertScheduleDurationRepresentable` | inferred | 62497 | v0.6.1 |
| `c6` | `isOneShotJobSchedule` | inferred | 62501 | v0.4.5 |
| `Pwe` | `validateJobScheduleExpression` | inferred | 62505 | v0.6.1 |
| `RS` | `parseJobRearmTime` | inferred | 62522 | v0.5.6 |
| `Cwe` | `computeJobNextDue` | inferred | 62534 | v0.8.9 |
| `Opt` | `computeScheduleNextDue` | inferred | 62552 | v0.8.9 |
| `Owe` | `isJobScheduleDue` | inferred | 62611 | v0.2.0 |
| `d6` | `resolveJobScheduleAnchor` | inferred | 62616 | v0.8.9 |
| `HC` | `computeJobNextRunAt` | inferred | 62624 | v0.8.9 |
| `Zg` | `initJobScheduleModule` | inferred | 62631 | v0.8.9 |
| `Awe` | `isPathWithinDir` | inferred | 62643 | v0.2.0 |
| `Dpt` | `normalizeJobCwdRelText` | inferred | 62654 | v0.2.0 |
| `Dwe` | `resolveJobCwdRel` | inferred | 62658 | v0.2.0 |
| `Lwe` | `resolveJobExecutionWorkspace` | inferred | 62685 | v0.2.0 |
| `Fwe` | `prepareJobExecutionWorkspace` | inferred | 62702 | v0.2.0 |
| `p6` | `initJobWorkspacePathModule` | inferred | 62724 | v0.2.0 |
| `Xg` | `buildJobSessionKey` | inferred | 62747 | v0.2.0 |
| `Uwe` | `parseJobFileFrontmatter` | inferred | 62769 | v0.2.0 |
| `Upt` | `renderJobFileMarkdown` | inferred | 62790 | v0.2.0 |
| `ol` | `initJobManagerModule` | inferred | 62852 | v0.2.0 |
| `lp` | `redactJobModelProfileTokens` | inferred | 63324 | v0.7.0 |
| `FSe` | `renderManageJobToolDescription` | inferred | 66040 |  |
| `zSe` | `renderJobSessionToolDescription` | inferred | 66044 |  |
| `Zmt` | `listSelectableJobRuntimes` | inferred | 66048 | v0.5.4 |
| `Xmt` | `renderJobRuntimeFieldDescription` | inferred | 66053 | v0.8.0 |
| `qSe` | `buildJobRuntimeSchemaField` | inferred | 66057 | v0.5.4 |
| `BSe` | `buildManageJobInputSchema` | inferred | 66065 |  |
| `VSe` | `buildJobSessionInputSchema` | inferred | 66072 |  |
| `eht` | `renderCronUtcScheduleNote` | inferred | 66079 | v0.9.0 |
| `lO` | `isBlankOrNullArgValue` | inferred | 66086 | v0.9.1 |
| `K6` | `buildUninterpretableArgError` | inferred | 66090 | v0.9.1 |
| `aht` | `rejectAdditionalDirectoriesArg` | inferred | 66094 | v0.9.1 |
| `uht` | `parseManageJobBooleanArg` | inferred | 66098 | v0.9.1 |
| `lht` | `splitListOutsideParens` | inferred | 66110 | v0.9.1 |
| `J6` | `parseManageJobStringListArg` | inferred | 66119 | v0.9.1 |
| `cht` | `parseManageJobPromptMode` | inferred | 66139 | v0.9.1 |
| `HSe` | `runManageJobTool` | inferred | 66145 | v0.2.0 |
| `Z6` | `initManageJobToolModule` | inferred | 66301 | v0.8.0 |
| `ske` | `classifyConsumerStaleness` | inferred | 66711 | v0.8.2 |
| `tW` | `resolveNotifyUnconsumedHours` | inferred | 66724 | v0.8.2 |
| `nW` | `initNotifyConsumerStalenessModule` | inferred | 66730 | v0.8.2 |
| `al` | `evaluateNotifyConsumerRefusal` | inferred | 66738 | v0.8.2 |
| `Sht` | `listSessionsWithRecentConsumer` | inferred | 66765 | v0.8.2 |
| `gO` | `renderNotifyRefusalMessage` | inferred | 66800 | v0.8.2 |
| `bO` | `normalizeNotifyChannelTarget` | inferred | 67096 | v0.2.0 |
| `Tke` | `classifyNotifySessionKind` | inferred | 67280 | v0.2.0 |
| `$ke` | `isJobSessionKeyKind` | inferred | 67288 | v0.2.0 |
| `Bht` | `renderJobNotifyGuidance` | inferred | 67292 | v0.9.0 |
| `Cke` | `renderNotifyToolDescription` | inferred | 67296 | v0.2.0 |
| `Oke` | `buildNotifyInputSchema` | inferred | 67304 | v0.2.0 |
| `Ake` | `isOrphanJobSessionKey` | inferred | 67326 | v0.6.2 |
| `Wht` | `computeBoundedEditDistance` | inferred | 67363 | v0.5.0 |
| `Jht` | `matchNearMissSessionKey` | inferred | 67382 | v0.5.0 |
| `lW` | `groupNotifyTargetCandidates` | inferred | 67424 | v0.2.0 |
| `cW` | `renderNotifyTargetCandidateLines` | inferred | 67442 | v0.5.0 |
| `Kht` | `resolveJobOwnerNotifyTarget` | inferred | 67462 | v0.2.0 |
| `Zht` | `resolveNotifyTargetSessionKey` | inferred | 67471 | v0.2.0 |
| `Eke` | `renderNotifyDeliveryReport` | inferred | 67515 | v0.2.0 |
| `Nke` | `runNotifyTool` | inferred | 67529 | v0.2.0 |
| `fW` | `initNotifyToolModule` | inferred | 67631 | v0.2.0 |
| `Uke` | `runRemindDuoduoTool` | inferred | 67646 | v0.8.2 |
| `pW` | `initRemindDuoduoToolModule` | inferred | 67679 | v0.8.2 |
| `QS` | `loadSubconsciousPartitions` | inferred | 68531 | v0.2.0 |
| `Zgt` | `parsePartitionDefinition` | inferred | 68555 | v0.2.0 |
| `yy` | `readPlaylistRound` | inferred | 68598 | v0.2.0 |
| `Ygt` | `parsePlaylistCurrentRound` | inferred | 68616 | v0.2.0 |
| `DO` | `markPlaylistItemExecuted` | inferred | 68635 | v0.2.0 |
| `pEe` | `rebuildPlaylistRound` | inferred | 68653 | v0.2.0 |
| `mEe` | `readPartitionInboxEntries` | inferred | 68697 | v0.2.0 |
| `FW` | `initSubconsciousPlaylistModule` | inferred | 68740 | v0.2.0 |
| `gEe` | `resolvePartitionStatePath` | inferred | 68759 | v0.3.1 |
| `hp` | `readPartitionRunState` | inferred | 68762 | v0.3.1 |
| `zW` | `writePartitionRunState` | inferred | 68785 | v0.3.1 |
| `UW` | `isPartitionBackedOff` | inferred | 68789 | v0.3.1 |
| `qW` | `computePartitionBackoffUntil` | inferred | 68793 | v0.3.1 |
| `MO` | `initPartitionRunStateModule` | inferred | 68805 | v0.3.1 |
| `C0e` | `resolveCadenceIntervalMs` | __export | 70986 | v0.8.0 |
| `cK` | `initWorkerToolSpecsModule` | inferred | 75482 | v0.9.1 |
| `wPe` | `isAutoArchivedJobSchedule` | inferred | 81591 | v0.4.0 |
| `Kk` | `classifyJobScheduleType` | inferred | 81595 | v0.4.0 |
| `pCe` | `normalizePartitionOutputText` | inferred | 86927 | v0.2.0 |
| `Y0t` | `stringifyPartitionToolInput` | inferred | 86932 | v0.2.0 |
| `Q0t` | `detectEmptyRequiredPartitionOutput` | inferred | 86942 | v0.2.0 |
| `eRt` | `appendPartitionToolEvent` | inferred | 86945 | v0.2.0 |
| `tRt` | `hashActivityFingerprint` | inferred | 86984 | v0.2.0 |
| `nRt` | `readLatestExternalEventId` | inferred | 86987 | v0.5.3 |
| `BN` | `readNewestMtimeRecursive` | inferred | 87006 | v0.5.3 |
| `rRt` | `renderPartitionRuntimeContext` | inferred | 87032 | v0.2.0 |
| `iRt` | `renderPartitionInboxSection` | inferred | 87039 | v0.5.3 |
| `hCe` | `initMetaSessionModule` | inferred | 87557 | v0.8.0 |
| `aRt` | `runCadenceTick` | __export | 87654 | v0.2.0 |
| `AZ` | `scanAndSpawnDueJobs` | __export | 87679 | v0.2.0 |
| `uRt` | `fireDueWakeRecords` | inferred | 87767 | v0.8.2 |
| `cRt` | `createJobScheduler` | __export | 87835 | v0.2.0 |
| `SCe` | `initJobSchedulerModule` | inferred | 87891 | v0.2.0 |
| `dRt` | `isJobOrMetaOutboxRecord` | inferred | 87902 | v0.2.0 |
| `fRt` | `createOutboxDeliveryManager` | __export | 87906 | v0.2.0 |

## 09-memory

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `lv` | `partitionInboxDir` | __export | 33009 | v0.5.3 |
| `lc` | `partitionInboxDirFromVar` | __export | 33013 | v0.5.6 |
| `$i` | `resolveMemoryDirs` | inferred | 68821 | v0.5.5 |
| `FO` | `bytesToKibCeil` | inferred | 68831 | v0.5.5 |
| `gp` | `scanWikiLinkOccurrences` | inferred | 68835 | v0.5.5 |
| `yp` | `resolveMemoryLinkTargets` | inferred | 68860 | v0.5.5 |
| `xr` | `compareStringsAscending` | inferred | 68866 | v0.5.5 |
| `yEe` | `countDatedStampLines` | inferred | 68870 | v0.5.5 |
| `zO` | `countNewlineChars` | inferred | 68877 | v0.5.5 |
| `Ho` | `splitLinesDropTrailingEmpty` | inferred | 68884 | v0.5.5 |
| `So` | `recordUnreadableMemoryPath` | inferred | 68899 | v0.7.1 |
| `bEe` | `countUnreadableMemoryPaths` | inferred | 68903 | v0.7.1 |
| `Rn` | `readMemoryFileSyncOrNull` | inferred | 68911 | v0.5.5 |
| `Qc` | `isMemoryPathFile` | inferred | 68919 | v0.5.5 |
| `by` | `isMemoryPathDirectory` | inferred | 68927 | v0.5.5 |
| `au` | `listMarkdownSlugsSync` | inferred | 68935 | v0.5.5 |
| `UO` | `measureUtf8ByteLength` | inferred | 68947 | v0.5.5 |
| `wEe` | `normalizeSignalKindVersion` | inferred | 68955 | v0.5.6 |
| `Wo` | `initMemorySignalKindsModule` | inferred | 68959 | v0.5.6 |
| `iyt` | `parseEffectivenessTrajectory` | inferred | 68978 | v0.5.5 |
| `oyt` | `parseEffectivenessCounts` | inferred | 68988 | v0.5.5 |
| `syt` | `parseUpdaterGuidanceVerdict` | inferred | 69007 | v0.5.5 |
| `ayt` | `classifyTopicNodeFormat` | inferred | 69027 | v0.5.5 |
| `uyt` | `classifyTopicNodeType` | inferred | 69035 | v0.5.5 |
| `SEe` | `rankEffectivenessTrajectory` | inferred | 69046 | v0.5.5 |
| `lyt` | `compareBoardLintTargets` | inferred | 69059 | v0.5.5 |
| `kEe` | `collectBoardLintReport` | inferred | 69110 | v0.5.5 |
| `myt` | `buildBoardLintTarget` | inferred | 69143 | v0.5.5 |
| `hyt` | `runBoardLint` | inferred | 69174 | v0.5.5 |
| `xEe` | `initBoardLintModule` | inferred | 69196 | v0.5.5 |
| `JW` | `isSafeMemorySlug` | inferred | 69204 | v0.5.5 |
| `ed` | `createMemorySlugReader` | inferred | 69208 | v0.5.5 |
| `td` | `walkReachableMemory` | inferred | 69223 | v0.5.5 |
| `_yt` | `renderEntityConvergeSignalBody` | inferred | 69266 | v0.5.5 |
| `TEe` | `runEntityLint` | inferred | 69274 | v0.5.5 |
| `$Ee` | `initEntityLintModule` | inferred | 69314 | v0.5.5 |
| `vyt` | `isAllowedNodeSection` | inferred | 69324 | v0.5.5 |
| `Syt` | `renderNodeConvergeSignalBody` | inferred | 69339 | v0.5.5 |
| `PEe` | `runNodeLint` | inferred | 69351 | v0.5.5 |
| `qO` | `buildNodeSignalKey` | inferred | 69400 | v0.5.5 |
| `CEe` | `initNodeLintModule` | inferred | 69410 | v0.5.5 |
| `rk` | `initGapSpanModule` | inferred | 69546 | v0.8.4 |
| `eJ` | `readPartitionContract` | inferred | 69554 | v0.5.6 |
| `jEe` | `listPartitionContractStatuses` | inferred | 69608 | v0.5.6 |
| `NEe` | `isPlainJsonObject` | inferred | 69631 | v0.5.6 |
| `HO` | `getCachedPartitionContract` | inferred | 69644 | v0.5.6 |
| `WO` | `postMemorySignalsToInboxes` | inferred | 69650 | v0.5.6 |
| `JO` | `enforceContractGate` | inferred | 69703 | v0.5.6 |
| `FEe` | `reconcileMemorySignalInboxes` | inferred | 69734 | v0.7.1 |
| `zEe` | `hasAnyMemorySignalConsumer` | inferred | 69777 | v0.5.6 |
| `UEe` | `isOrphanWarningDeliverable` | inferred | 69786 | v0.5.6 |
| `iJ` | `initMemorySignalDeliveryModule` | inferred | 69789 | v0.5.6 |
| `ZO` | `recordUnreadableUnlessMissing` | inferred | 69811 | v0.8.0 |
| `zyt` | `listMemoryFragmentDates` | inferred | 69836 | v0.8.0 |
| `Vyt` | `readOrSeedGapHandedDays` | inferred | 69893 | v0.8.0 |
| `BEe` | `appendGapHandedSpan` | inferred | 69935 | v0.8.0 |
| `VEe` | `readGapLintDayEvents` | inferred | 69943 | v0.8.0 |
| `WEe` | `mergeContiguousHourRanges` | inferred | 69984 | v0.5.8 |
| `Wyt` | `renderScanGapSignalBody` | inferred | 70003 | v0.5.8 |
| `Jyt` | `buildScanGapSignal` | inferred | 70009 | v0.8.0 |
| `KO` | `buildGapReadFaultResult` | inferred | 70018 | v0.8.0 |
| `Gyt` | `runGapLint` | inferred | 70036 | v0.8.0 |
| `YEe` | `deliverScanGapSignal` | inferred | 70072 | v0.8.0 |
| `XEe` | `initGapLintModule` | inferred | 70116 | v0.8.0 |
| `sJ` | `readMemoryMaxLinesLimit` | inferred | 70180 | v0.5.3 |
| `n0e` | `runBroadcastBudgetLint` | inferred | 70190 | v0.8.0 |
| `aJ` | `initBroadcastBudgetLintModule` | inferred | 70229 | v0.5.3 |
| `l_t` | `listEventPartitionDates` | inferred | 70242 | v0.8.0 |
| `r0e` | `escapeRegExpSource` | inferred | 70257 | v0.8.0 |
| `d_t` | `scanActivationWindowTouches` | inferred | 70269 | v0.8.0 |
| `f_t` | `renderActivationReportHeader` | inferred | 70346 | v0.8.0 |
| `p_t` | `renderBoardTemperatureSection` | inferred | 70351 | v0.8.0 |
| `m_t` | `renderHotOrphansSection` | inferred | 70361 | v0.8.0 |
| `h_t` | `renderActivationReportBody` | inferred | 70368 | v0.8.0 |
| `s0e` | `runActivationLint` | inferred | 70374 | v0.8.0 |
| `pJ` | `initActivationLintModule` | inferred | 70473 | v0.8.0 |
| `c0e` | `readIntuitionWeaverLastFinishedMs` | inferred | 70483 | v0.8.0 |
| `g_t` | `findNewestFragmentMtimeMs` | inferred | 70489 | v0.8.0 |
| `y_t` | `renderFoldGapBody` | inferred | 70519 | v0.8.0 |
| `d0e` | `runFoldGapLint` | inferred | 70525 | v0.8.0 |
| `f0e` | `initFoldGapLintModule` | inferred | 70542 | v0.8.0 |
| `w_t` | `extractBoardSlugLinks` | inferred | 70551 | v0.5.3 |
| `x_t` | `formatSlugLinkLocations` | inferred | 70574 | v0.5.3 |
| `p0e` | `runBroadcastLinkLint` | inferred | 70588 | v0.8.0 |
| `m0e` | `initBroadcastLinkLintModule` | inferred | 70609 | v0.5.3 |
| `C_t` | `findBoardHeadingLines` | inferred | 70616 | v0.8.0 |
| `h0e` | `runBroadcastFlattenLint` | inferred | 70641 | v0.8.0 |
| `g0e` | `initBroadcastFlattenLintModule` | inferred | 70662 | v0.8.0 |
| `mJ` | `runKernelGitCommand` | inferred | 70679 | v0.2.0 |
| `XO` | `buildKernelGitEnv` | inferred | 70697 | v0.2.0 |
| `v0e` | `buildSafeDirectoryGitArgs` | inferred | 70709 | v0.5.2 |
| `j_t` | `isKernelGitToplevel` | inferred | 70712 | v0.2.0 |
| `w0e` | `ensureKernelGitRepo` | inferred | 70725 | v0.2.0 |
| `L_t` | `mergeKernelGitignoreEntries` | inferred | 70734 | v0.2.0 |
| `hJ` | `initKernelGitModule` | inferred | 70753 | v0.2.0 |
| `U_t` | `computeOrphanTopicNodes` | inferred | 70781 | v0.5.5 |
| `x0e` | `detectOrphanMemory` | inferred | 70830 | v0.5.5 |
| `E0e` | `buildOrphanNewbornSignals` | inferred | 70853 | v0.5.5 |
| `R0e` | `forgetMemoryEntry` | inferred | 70862 | v0.5.5 |
| `q_t` | `listKernelGitTrackedPaths` | inferred | 70875 | v0.5.5 |
| `B_t` | `renderOrphanIslandsBody` | inferred | 70888 | v0.5.5 |
| `I0e` | `filterOrphanIslands` | inferred | 70902 | v0.5.5 |
| `T0e` | `buildOrphanIslandsSignal` | inferred | 70906 | v0.5.5 |
| `V_t` | `computeMemoryLinkIndegree` | inferred | 70915 | v0.5.5 |
| `H_t` | `listMemorySlugReferrers` | inferred | 70926 | v0.5.5 |
| `gJ` | `routeContractDecision` | inferred | 70943 | v0.5.5 |
| `$0e` | `initOrphanMemoryModule` | inferred | 70954 | v0.5.5 |
| `_J` | `isTruthyEnvFlag` | inferred | 70972 | v0.5.5 |
| `vJ` | `resolveMemoryCheckFlags` | __export | 70977 | v0.5.5 |
| `wJ` | `buildMemoryCheckStatus` | __export | 70993 | v0.5.6 |
| `J_t` | `runMemoryCheckTick` | __export | 71007 | v0.5.5 |
| `bJ` | `runMemoryCheckSubStep` | inferred | 71123 | v0.5.5 |
| `ia` | `runReadAuditedMemoryCheckStep` | inferred | 71131 | v0.7.1 |
| `G_t` | `evaluatePredicateOrFalse` | inferred | 71138 | v0.5.6 |
| `SJ` | `initMemoryCheckTickModule` | inferred | 71145 | v0.5.6 |
| `EZ` | `computeBoardLayerHash` | __export | 83736 | v0.5.10 |

## 10-runtime-host

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `uv` | `resolveRuntimePaths` | __export | 32934 | v0.2.0 |
| `df` | `SUN_PATH_MAX_BYTES` | __export | 33016 |  |
| `Da` | `initPackageRootModule` | inferred | 33016 | v0.3.3 |
| `ki` | `isEffortLevel` | inferred | 33065 | v0.6.0 |
| `VR` | `isAgentRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33202 | v0.5.0 |
| `JR` | `isKnownRuntimeValue` | inferred | 33340 | v0.7.1 |
| `ff` | `isSupportedRuntime` | inferred | 33344 | v0.8.4 |
| `rq` | `validateKnownRuntimeValue` | inferred | 33348 | v0.8.4 |
| `pf` | `validateRunnableRuntimeValue` | inferred | 33361 | v0.8.4 |
| `co` | `resolveDefaultRuntime` | inferred | 33375 | v0.5.3 |
| `qu` | `initRuntimeValidationModule` | inferred | 33384 | v0.8.4 |
| `mf` | `attachStreamLineReader` | inferred | 33427 | v0.8.0 |
| `nce` | `parseLogLevelName` | inferred | 33553 | v0.2.0 |
| `oh` | `parseEnvBooleanFlag` | inferred | 33559 | v0.2.0 |
| `ytt` | `resolveLogLevel` | inferred | 33572 | v0.3.3 |
| `_tt` | `isLogLevelEnabled` | inferred | 33576 | v0.2.0 |
| `btt` | `formatLogPrefix` | inferred | 33580 | v0.2.0 |
| `hf` | `writeLogLine` | inferred | 33584 | v0.2.0 |
| `je` | `logErrorMessage` | inferred | 33588 | v0.2.0 |
| `Q` | `logWarnMessage` | inferred | 33592 | v0.2.0 |
| `ce` | `logInfoMessage` | inferred | 33596 | v0.2.0 |
| `xe` | `logDebugMessage` | inferred | 33600 | v0.2.0 |
| `rce` | `logTraceMessage` | inferred | 33604 | v0.3.6 |
| `vtt` | `isSessionLifecycleLoggingEnabled` | inferred | 33608 | v0.2.0 |
| `xt` | `logSessionLifecycleMessage` | inferred | 33612 | v0.2.0 |
| `gt` | `logAlwaysAtLevel` | inferred | 33616 | v0.2.0 |
| `ht` | `initLogLevelModule` | inferred | 33621 | v0.2.0 |
| `Ztt` | `appendTelemetryRecord` | inferred | 34302 | v0.3.0 |
| `Ytt` | `isTelemetryEnabled` | inferred | 34307 | v0.4.5 |
| `fs` | `recordTelemetryMetric` | inferred | 34310 | v0.3.0 |
| `Co` | `formatYamlErrorMessage` | inferred | 36393 | v0.7.0 |
| `Rf` | `normalizePromptMode` | inferred | 36439 | v0.2.0 |
| `got` | `parseClaudeModelProfiles` | inferred | 36559 | v0.7.0 |
| `Ov` | `parseClaudeFrontmatterBlock` | inferred | 36633 | v0.5.10 |
| `Vfe` | `readFrontmatterStringList` | inferred | 36733 | v0.2.0 |
| `Av` | `listFrontmatterKeyAliases` | inferred | 36747 | v0.5.10 |
| `jq` | `parseSdkConfigFrontmatter` | inferred | 36751 | v0.2.0 |
| `vot` | `parseChannelRuntimeField` | inferred | 36762 | v0.8.4 |
| `qa` | `resolveLayeredChannelRuntime` | inferred | 36771 | v0.8.4 |
| `vI` | `parseChannelConfigFields` | inferred | 36808 | v0.5.10 |
| `gr` | `initChannelConfigFrontmatterModule` | inferred | 36837 | v0.5.10 |
| `spe` | `readEventSourceChannelDescriptor` | inferred | 37314 | v0.2.0 |
| `ri` | `loadGlobalRuntimeConfig` | inferred | 37990 | v0.7.0 |
| `Ja` | `loadChannelKindConfig` | inferred | 38018 | v0.7.0 |
| `Ga` | `initChannelConfigLoaderModule` | inferred | 38034 | v0.7.0 |
| `QC` | `initNodeExecPathModule` | inferred | 64529 | v0.9.0 |
| `pgt` | `buildEffectiveRuntimeFields` | inferred | 67888 | v0.8.4 |
| `TO` | `foldConfigLayersByKey` | inferred | 67907 | v0.7.0 |
| `nxe` | `mergeRuntimeModelLayers` | inferred | 67936 | v0.8.1 |
| `rxe` | `mergeRuntimeEffortLayers` | inferred | 67946 | v0.8.1 |
| `JS` | `readRuntimeModelSetting` | inferred | 67956 | v0.8.1 |
| `GS` | `readRuntimeEffortSetting` | inferred | 67960 | v0.8.1 |
| `iu` | `mergeGlobalModelConfigLayers` | inferred | 67974 | v0.7.0 |
| `yW` | `overlayConfigEntriesByKey` | inferred | 68010 | v0.7.0 |
| `oxe` | `appendPiConfigIssues` | inferred | 68053 | v0.8.0 |
| `sxe` | `buildEffectiveChannelConfig` | inferred | 68057 | v0.2.0 |
| `ou` | `resolveEffectiveChannelConfig` | inferred | 68150 | v0.2.0 |
| `KS` | `isBusinessSourceKind` | inferred | 68165 | v0.7.0 |
| `bW` | `resolveEffectiveChannelConfigForEvent` | inferred | 68178 | v0.2.0 |
| `su` | `resolveChannelConfigBySession` | inferred | 68195 | v0.5.10 |
| `eA` | `parseDotEnv` | __export | 71189 | v0.3.3 |
| `dl` | `hostDotEnvPath` | __export | 71204 | v0.4.3 |
| `X_t` | `isHostModelEnvKey` | inferred | 71220 | v0.4.3 |
| `M0e` | `removeHostModelEnvLines` | inferred | 71224 | v0.4.3 |
| `j0e` | `removeDotEnvKeyLines` | inferred | 71231 | v0.5.1 |
| `tA` | `writeHostDotEnvLines` | inferred | 71243 | v0.4.3 |
| `EJ` | `clearHostModelEnvVars` | __export | 71267 | v0.4.3 |
| `L0e` | `applyHostModelEnvVars` | __export | 71271 | v0.4.3 |
| `F0e` | `writeHostModelEnvConfig` | __export | 71274 | v0.4.3 |
| `U0e` | `clearHostModelEnvConfig` | __export | 71299 | v0.4.3 |
| `ebt` | `readHostDaemonToken` | __export | 71310 | v0.7.0 |
| `tbt` | `writeHostDaemonToken` | __export | 71322 | v0.7.0 |
| `q0e` | `readHostDotEnvFile` | __export | 71333 | v0.4.3 |
| `B0e` | `loadHostDotEnv` | __export | 71342 | v0.4.3 |
| `nbt` | `loadDaemonHostDotEnv` | __export | 71355 | v0.8.10 |
| `xJ` | `HOST_MODEL_ENV_KEYS` | __export | 71360 |  |
| `Sk` | `pathExistsAsync` | inferred | 72014 | v0.2.0 |
| `lkt` | `isDirEmptyOrMissing` | inferred | 72161 | v0.2.0 |
| `DG` | `copyDirTreeOverwrite` | inferred | 72169 | v0.2.0 |
| `MG` | `copyDirTreeMissingOnly` | inferred | 72180 | v0.2.0 |
| `dkt` | `refreshBootstrapDuoduoMdFiles` | inferred | 72191 | v0.2.0 |
| `fkt` | `copyBootstrapIntoKernel` | inferred | 72206 | v0.2.0 |
| `pkt` | `initializeRuntime` | __export | 72244 | v0.2.0 |
| `iTe` | `initRuntimeInitializationModule` | inferred | 72272 | v0.2.0 |
| `Oxt` | `parsePiToolResultDetails` | inferred | 74887 | v0.8.0 |
| `nK` | `readPiSkipToolReason` | inferred | 74894 | v0.9.1 |
| `jTe` | `handlePiToolEndObservation` | inferred | 74902 | v0.8.0 |
| `oK` | `encodePiWorkerFrame` | inferred | 74928 | v0.8.0 |
| `Tk` | `resolvePiWorkerCommand` | inferred | 74997 | v0.8.0 |
| `jxt` | `buildPiSystemPromptSpec` | inferred | 75009 | v0.8.0 |
| `tN` | `createPiWorkerAdapter` | inferred | 75034 | v0.8.0 |
| `aK` | `initPiWorkerAdapterModule` | inferred | 75380 | v0.8.0 |
| `kW` | `CHANNEL_CONFIG_KEY_TYPES` | inferred | 89004 |  |
| `bgt` | `validateConfigValue` | inferred | 89042 | v0.5.10 |
| `gxe` | `checkAgyPromptOverrideLayer` | inferred | 89238 | v0.9.0 |
| `RW` | `setClaudeModelAliasEntry` | inferred | 89415 | v0.7.0 |
| `$xe` | `updateInstanceClaudeBlockCas` | inferred | 89494 | v0.7.0 |
| `Dxe` | `writeInstanceModelAlias` | inferred | 89549 |  |
| `rbt` | `isClaudeAuthSource` | inferred | 90370 | v0.4.3 |
| `IJ` | `readClaudeAuthSourceEnv` | inferred | 90374 | v0.4.3 |
| `Lr` | `resolveEnvConfigEntry` | inferred | 93893 | v0.3.3 |
| `SRt` | `buildSdkConfigReport` | inferred | 93924 | v0.3.3 |
| `kRt` | `buildSystemConfigReport` | inferred | 93942 | v0.3.3 |
| `NCe` | `formatLayerModelAliases` | inferred | 94987 | v0.7.0 |
| `LZ` | `formatModelConfigIssues` | inferred | 95010 | v0.7.0 |
| `n_` | `appendConfigChangedEvent` | inferred | 95225 | v0.5.10 |

## 11-runtime-grok

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `ZC` | `initAcpProcessConstantsModule` | inferred | 63475 | v0.9.1 |
| `rn` | `coerceToPlainObject` | inferred | 64610 | v0.7.1 |
| `cSe` | `initGrokTelemetryEnvModule` | inferred | 64759 | v0.9.0 |
| `A6` | `isGrokAvailable` | __export | 64788 | v0.7.1 |
| `hmt` | `grokUnavailableReason` | __export | 64792 | v0.7.1 |
| `gmt` | `primeGrokAvailability` | __export | 64795 | v0.7.1 |
| `ymt` | `__setGrokAvailabilityForTests` | __export | 64800 | v0.7.1 |
| `Gc` | `checkGrokAvailability` | __export | 64803 | v0.7.1 |
| `fSe` | `grokAgentProfile` | __export | 64812 | v0.9.0 |
| `pSe` | `grokClientHooks` | __export | 64820 | v0.9.0 |
| `Smt` | `decideGrokToolGate` | inferred | 64829 | v0.9.0 |
| `AS` | `grokAcpExtMethod` | __export | 64849 | v0.7.1 |
| `xmt` | `resolveGrokToolCallName` | inferred | 64854 | v0.7.1 |
| `gSe` | `canonicalGrokToolName` | __export | 64859 | v0.9.0 |
| `Emt` | `mapGrokUsageToDrainUsage` | inferred | 64866 | v0.7.1 |
| `NS` | `createGrokAcpAdapter` | __export | 64925 | v0.7.1 |
| `hSe` | `GROK_ACP_COMPACT` | __export | 65286 |  |
| `mSe` | `GROK_ACP_EXT_PREFIX` | __export | 65286 |  |
| `dSe` | `GROK_PARTITION_DISALLOWED_TOOLS` | __export | 65286 |  |
| `N6` | `GROK_SESSION_DISALLOWED_TOOLS` | __export | 65286 |  |
| `ay` | `initGrokAcpRuntimeModule` | inferred | 65286 | v0.9.0 |

## 12-runtime-agy

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Jpt` | `toAcpJsonRpcError` | inferred | 63347 | v0.9.1 |
| `ty` | `spawnAcpJsonRpcProcess` | inferred | 63356 | v0.9.0 |
| `Gpt` | `renderEffortNoticeText` | inferred | 63487 | v0.9.0 |
| `Hwe` | `createEffortNoticeDeduper` | inferred | 63493 | v0.9.0 |
| `iy` | `probeRuntimeCliVersion` | inferred | 63519 | v0.9.1 |
| `YC` | `initCliVersionProbeModule` | inferred | 63542 | v0.9.1 |
| `fp` | `initAladuoMcpServerNameModule` | inferred | 64553 | v0.9.0 |
| `eO` | `buildMcpBridgeServerSpec` | inferred | 64581 | v0.9.0 |
| `$6` | `initMcpBridgeModule` | inferred | 64599 | v0.9.0 |
| `Jc` | `flattenAcpContentText` | inferred | 64618 | v0.7.1 |
| `nO` | `createAcpTurnTracker` | inferred | 64643 | v0.9.1 |
| `_Se` | `initAgyTelemetryArgsModule` | inferred | 65318 | v0.9.0 |
| `q6` | `isAgyAvailable` | __export | 65341 | v0.9.0 |
| `$mt` | `agyUnavailableReason` | __export | 65345 |  |
| `Pmt` | `primeAgyAvailability` | __export | 65348 | v0.9.0 |
| `Cmt` | `__setAgyAvailabilityForTests` | __export | 65353 | v0.9.0 |
| `Kc` | `checkAgyAvailability` | __export | 65356 | v0.9.0 |
| `DS` | `formatAgyAgentName` | inferred | 65368 | v0.9.0 |
| `xSe` | `resolveAgyRuntimeDir` | inferred | 65372 | v0.9.0 |
| `Nmt` | `writeAgyAgentFiles` | __export | 65385 | v0.9.0 |
| `Dmt` | `writeAgyAgentDefinitions` | inferred | 65393 | v0.9.0 |
| `ISe` | `unwrapAgyCallMcpTool` | inferred | 65417 | v0.9.0 |
| `F6` | `canonicalAgyToolName` | __export | 65427 | v0.9.0 |
| `Lmt` | `resolveAgyToolInput` | inferred | 65434 | v0.9.0 |
| `L6` | `parseAgyConfigOptions` | inferred | 65438 | v0.9.0 |
| `Fmt` | `mapAgyUsageToDrainUsage` | inferred | 65450 | v0.9.0 |
| `MS` | `createAgyAcpAdapter` | __export | 65474 | v0.9.0 |
| `aO` | `AGY_JOBS_SERVER_NAME` | __export | 65770 |  |
| `ESe` | `AGY_LAZY_JOBS_NOTE` | __export | 65770 |  |
| `ly` | `initAgyAcpRuntimeModule` | inferred | 65770 | v0.9.0 |
