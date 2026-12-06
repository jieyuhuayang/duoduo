# duoduo 首字符还原：符号名映射表（daemon）

下表把 esbuild `--minify` 后的短标识符映射回**真实原名**。名字来源：`__export()` 助手保留的导出符号名（权威）+ 少量逆向推断的内部函数名（标注 *inferred*；其中标注 *published source* 的名字是上游在同作者的公开源码包里的拼写，由 `maps/published_daemon.json` 记录；标注 *historical export* 的名字是上游在旧版本 `__export` 块里的拼写，经版本配对追到本版本，由 `maps/historical_daemon.json` 记录）。“原行号”指反混淆后的 `daemon.pretty.js`。“首见版本”是 npm 上最早含有该声明的发行版（`maps/history_daemon.json`，由 `tools/history.sh` 逐版本配对得出）。

共 930 个一等公民符号，覆盖 12 个子系统。基于 `@openduo/duoduo` v0.8.10。

## 00-daemon-entry

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `zU` | `isChannelSentParams` | inferred | 33027 | v0.8.10 |
| `Sle` | `setSessionArchivedListener` | inferred | 33694 | v0.5.0 |
| `kI` | `statusPath` | inferred, historical export (v0.2.0..v0.3.7) | 34318 | v0.2.0 |
| `tq` | `buildInitialStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34322 | v0.2.0 |
| `nq` | `writeStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34349 | v0.2.0 |
| `dv` | `readStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34352 | v0.2.0 |
| `Gu` | `updateStatus` | inferred, historical export (v0.2.0..v0.3.7) | 34360 | v0.2.0 |
| `gfe` | `setSessionFileChangedListener` | inferred | 36915 | v0.5.0 |
| `Vq` | `replaceSessionIndexEntry` | inferred | 38291 | v0.5.0 |
| `Yfe` | `createVoidAwareAttachmentCallbacks` | inferred | 38321 | v0.8.4 |
| `Emt` | `daemonRestartReasonPath` | inferred | 67694 | v0.6.2 |
| `lke` | `claimDaemonRestartReason` | inferred | 67697 | v0.6.2 |
| `cke` | `setPendingRestartReason` | inferred | 67723 | v0.6.2 |
| `dke` | `getPendingRestartReason` | inferred | 67727 | v0.8.0 |
| `mke` | `renderRestartWakeMessage` | inferred | 67769 | v0.8.0 |
| `iW` | `resolveRuntimeWriterLockPath` | inferred | 91036 | v0.2.0 |
| `jmt` | `isProcessAliveByPid` | inferred | 91040 | v0.2.0 |
| `Lmt` | `computeHostBootId` | inferred | 91050 | v0.3.0 |
| `kke` | `getCachedHostBootId` | inferred | 91067 | v0.3.0 |
| `Fmt` | `isRuntimeWriterLockStale` | inferred | 91071 | v0.2.0 |
| `sW` | `acquireRuntimeWriterLock` | inferred | 91083 | v0.2.0 |
| `xke` | `refreshRuntimeWriterLockHeartbeat` | inferred | 91131 | v0.2.0 |
| `eA` | `releaseRuntimeWriterLock` | inferred | 91136 | v0.2.0 |
| `l$e` | `readEnvIntegerOrFallback` | inferred | 93250 | v0.2.0 |
| `Fxt` | `computeRuntimeId` | inferred | 93430 | v0.2.0 |
| `Wxt` | `reconcileMainSession` | __export | 93686 | v0.8.7 |
| `Zxt` | `deliverDaemonRestartWakes` | __export | 93974 | v0.8.0 |
| `aEt` | `parseHostHeaderHostname` | inferred | 94759 | v0.7.0 |
| `uEt` | `parseOriginHostname` | inferred | 94769 | v0.7.0 |
| `fEt` | `createDaemon` | __export | 94819 | v0.2.0 |
| `pEt` | `shutdownDaemon` | __export | 95994 | v0.8.10 |
| `mEt` | `main` | __export | 95997 | v0.2.0 |

## 01-spine-wal

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Es` | `iterateStreamLines` | inferred | 33236 | v0.8.0 |
| `Yi` | `stringifyJsonlRecord` | inferred | 33270 | v0.8.0 |
| `Vu` | `memoizeIndexLoad` | inferred | 33277 | v0.8.0 |
| `Hu` | `isIndexLoadStillCurrent` | inferred | 33282 | v0.8.0 |
| `Dt` | `writeFileAtomic` | inferred | 33294 | v0.2.0 |
| `qt` | `writeJsonFileAtomic` | inferred | 33310 | v0.2.0 |
| `Me` | `ensureDirectoryExists` | inferred | 33323 | v0.2.0 |
| `NQe` | `enqueuePartitionAppend` | inferred | 33429 | v0.2.0 |
| `DQe` | `generateSpineEventId` | inferred | 33434 | v0.2.0 |
| `th` | `formatEventPartitionName` | inferred | 33438 | v0.2.0 |
| `Xt` | `createSpineEvent` | inferred | 33442 | v0.2.0 |
| `jQe` | `appendEventToPartition` | inferred | 33449 | v0.2.0 |
| `tv` | `resolveEventIdIndexPath` | inferred | 33472 | v0.2.0 |
| `LQe` | `appendEventIdIndexEntry` | inferred | 33475 | v0.2.0 |
| `Qt` | `atomicAppendEvent` | inferred | 33484 | v0.2.0 |
| `Lo` | `readEventById` | inferred | 33493 | v0.3.1 |
| `FQe` | `readEventAtIndexedOffset` | inferred | 33501 | v0.3.1 |
| `zQe` | `scanPartitionsForEventId` | inferred | 33519 | v0.2.0 |
| `nv` | `lookupEventIdIndexEntry` | inferred | 33536 | v0.2.0 |
| `UQe` | `getOrCreateEventIdIndexCache` | inferred | 33550 | v0.2.0 |
| `qQe` | `isUsableEventIndexEntry` | inferred | 33560 | v0.8.2 |
| `BQe` | `loadEventIdIndex` | inferred | 33563 | v0.2.0 |
| `yle` | `findEventInPartitionFile` | inferred | 33600 | v0.8.0 |
| `_le` | `readSpineIndexRetentionDays` | inferred | 33614 | v0.8.0 |
| `ble` | `pruneEventIdIndexByRetention` | inferred | 33620 | v0.8.0 |
| `Fo` | `initSpineEventLogModule` | inferred | 33662 | v0.8.0 |
| `get` | `resolveConsumerOffsetPath` | inferred | 34293 | v0.2.0 |
| `yet` | `writeConsumerOffsetFile` | inferred | 34296 | v0.2.0 |
| `Ju` | `advanceConsumerWatermark` | inferred | 34299 | v0.2.0 |
| `vI` | `spineEventDedupStore` | inferred | 88865 | v0.2.0 |
| `wI` | `computeDedupKey` | inferred | 88925 | v0.2.0 |
| `Cv` | `loadRegistryDedupStore` | inferred | 89088 | v0.2.0 |
| `aW` | `readPartitionByteRange` | inferred | 91150 | v0.8.2 |
| `Pke` | `iteratePartitionLinesBackward` | inferred | 91162 | v0.8.2 |
| `zmt` | `resolveTailCursorEndOffset` | inferred | 91174 | v0.8.2 |
| `Eke` | `readPartitionTail` | inferred | 91189 | v0.8.2 |
| `$ke` | `readSpineTail` | inferred | 91228 | v0.3.2 |
| `b_t` | `shouldKeepRouteDeliverEvent` | inferred | 93099 | v0.8.4 |
| `s0e` | `stripSpineEventToEnvelope` | inferred | 93103 | v0.8.4 |
| `v_t` | `redactSpineEventForExternal` | inferred | 93117 | v0.8.4 |
| `w_t` | `checkReservedRecordSource` | inferred | 93162 | v0.8.4 |
| `l0e` | `recordExternalSpineEvent` | inferred | 93173 | v0.8.4 |

## 02-gateway-rpc

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Yb` | `isJsonRpcRequest` | inferred | 32833 | v0.2.0 |
| `Te` | `isRecord` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 32839 | v0.2.0 |
| `gi` | `isOptionalString` | inferred, published source (@openduo/protocol@0.8.4 rpc.ts) | 32843 | v0.2.0 |
| `CU` | `initProtocolEffortModule` | inferred, published source (@openduo/protocol@0.8.4 effort.ts) | 32853 | v0.8.0 |
| `IR` | `isSystemRuntimeInfo` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32858 | v0.2.0 |
| `TR` | `isRuntimeInfoParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32862 | v0.2.0 |
| `PR` | `isSessionArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32869 | v0.5.0 |
| `OU` | `isSessionListKind` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32873 | v0.5.4 |
| `$R` | `isSessionListParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32877 | v0.5.4 |
| `CR` | `isSessionSetAliasParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32881 | v0.5.4 |
| `OR` | `isSessionWakeParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32885 | v0.8.2 |
| `AR` | `isSessionNotifyParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32889 | v0.5.4 |
| `NR` | `isSessionModelParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32893 | v0.8.0 |
| `DR` | `isSessionEffortParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32897 | v0.8.0 |
| `MR` | `isSessionCompactParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32901 | v0.5.8 |
| `jR` | `isSessionConfigParams` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32905 | v0.5.10 |
| `wQe` | `isNonEmptyText` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32917 | v0.8.4 |
| `AU` | `unknownKeyProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32921 | v0.8.4 |
| `sle` | `textKeysProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32926 | v0.8.4 |
| `Km` | `renderParamsProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32934 | v0.8.4 |
| `ale` | `describeConversationProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32941 | v0.8.4 |
| `NU` | `describeMemoryReadProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32945 | v0.8.4 |
| `DU` | `describeSpineCatProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32949 | v0.8.4 |
| `MU` | `describeSpineRecordProblem` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32961 | v0.8.4 |
| `jU` | `initProtocolSystemModule` | inferred, published source (@openduo/protocol@0.8.4 system.ts) | 32964 | v0.7.1 |
| `LU` | `isModelRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32991 | v0.8.4 |
| `UR` | `isChannelIngressParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32995 | v0.2.0 |
| `qR` | `isChannelFileUploadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32999 | v0.2.0 |
| `BR` | `isChannelFileDownloadParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33003 | v0.2.0 |
| `Ym` | `isChannelPullParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33007 | v0.2.0 |
| `VR` | `isChannelCommandParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33011 | v0.2.0 |
| `HR` | `isChannelAckParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33015 | v0.2.0 |
| `WR` | `isChannelDescribeParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33019 | v0.5.0 |
| `JR` | `isChannelSpawnParams` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33023 | v0.5.0 |
| `kQe` | `isAttachmentArray` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33031 | v0.2.0 |
| `xQe` | `isChannelCapabilities` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33035 | v0.2.0 |
| `EQe` | `isMimePattern` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 33042 | v0.2.0 |
| `ule` | `initChannelProtocolModule` | inferred | 33045 |  |
| `GR` | `isJobCreateParams` | inferred | 33056 | v0.2.0 |
| `KR` | `isJobGetParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33060 | v0.2.0 |
| `ZR` | `isJobListParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33064 | v0.2.0 |
| `YR` | `isJobArchiveParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33068 | v0.8.2 |
| `XR` | `isJobRescheduleParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33072 | v0.8.2 |
| `QR` | `isJobInterruptParams` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33076 | v0.8.2 |
| `cle` | `initProtocolJobModule` | inferred, published source (@openduo/protocol@0.8.4 job.ts) | 33079 | v0.7.1 |
| `eI` | `isSystemStatusParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33088 |  |
| `tI` | `isSystemConfigParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33092 |  |
| `nI` | `isSpineTailParams` | inferred, published source (@openduo/protocol@0.8.4 dashboard.ts) | 33096 | v0.3.2 |
| `rI` | `isSpineActivityParams` | inferred | 33100 | v0.8.9 |
| `UU` | `isDashboardShareStopParams` | inferred, published source (@openduo/protocol@0.8.10 dashboard.ts) | 33104 | v0.8.10 |
| `iI` | `isDashboardShareParams` | inferred | 33108 | v0.8.9 |
| `wh` | `isValidChannelId` | inferred | 37167 | v0.2.0 |
| `Sh` | `assertValidChannelId` | inferred | 37171 | v0.2.0 |
| `Ps` | `readChannelDescriptor` | inferred | 37211 | v0.2.0 |
| `Wrt` | `generateOutboxRecordId` | inferred | 37398 | v0.2.0 |
| `Tv` | `resolveOutboxRecordPath` | inferred | 37402 | v0.2.0 |
| `Za` | `createOutboxRecord` | inferred | 37406 | v0.2.0 |
| `Ya` | `persistOutboxRecord` | inferred | 37438 | v0.2.0 |
| `Mq` | `indexOutboxRecordByEventId` | inferred | 37444 | v0.2.0 |
| `Xa` | `readOutboxRecord` | inferred | 37452 | v0.2.0 |
| `Pv` | `listAllOutboxRecords` | inferred | 37477 | v0.2.0 |
| `xh` | `findOutboxRecordByEventId` | inferred | 37509 | v0.2.0 |
| `xf` | `recordOutboxDeliveryAttempt` | inferred | 37517 | v0.2.0 |
| `jq` | `resolveOutboxByEventIndexPath` | inferred | 37541 | v0.2.0 |
| `Ife` | `resolveOutboxSentIdsPath` | inferred | 37545 | v0.2.0 |
| `Zrt` | `loadOutboxByEventIndex` | inferred | 37558 | v0.2.0 |
| `Yrt` | `appendOutboxByEventIndexEntry` | inferred | 37575 | v0.2.0 |
| `Eh` | `recordOutboxSentId` | inferred | 37605 | v0.2.0 |
| `qI` | `resolveOutboxReplayDir` | inferred | 37611 | v0.3.0 |
| `$s` | `resolveOutboxReplayFilePath` | inferred | 37619 | v0.3.0 |
| `Lq` | `resolveOutboxByIdIndexPath` | inferred | 37630 | v0.3.0 |
| `da` | `lookupOutboxByIdIndexEntry` | inferred | 37682 | v0.3.0 |
| `rit` | `ensureOutboxRecordInReplay` | inferred | 37735 | v0.3.0 |
| `BI` | `backfillOutboxByIdIndexFromReplay` | inferred | 37907 | v0.3.0 |
| `mc` | `resolveOutboxPendingQueuePath` | inferred | 37943 | v0.3.1 |
| `sit` | `hasUnqueuedPendingOutboxRecords` | inferred | 37993 | v0.3.1 |
| `Ffe` | `listRetryableOutboxRecords` | inferred | 38062 | v0.3.1 |
| `Ho` | `initOutboxStoreModule` | inferred | 38080 | v0.2.0 |
| `Ih` | `refreshSessionIndexEntry` | inferred | 38299 | v0.5.4 |
| `Xfe` | `listVoidChannelSessions` | inferred | 38333 | v0.8.4 |
| `KI` | `writeVoidSessionOutboxRecord` | inferred | 38345 | v0.8.4 |
| `Lwe` | `updateDeliveryCursorFile` | inferred | 66004 | v0.5.6 |
| `gpt` | `hashDeliveryCursorKey` | inferred | 66021 | v0.2.0 |
| `zwe` | `resolveDeliveryCursorPath` | inferred | 66025 | v0.2.0 |
| `kS` | `loadDeliveryCursorWithTelemetry` | inferred | 66028 | v0.2.0 |
| `Uwe` | `readDeliveryCursorFile` | inferred | 66037 | v0.8.0 |
| `I6` | `advanceOptimisticDeliveryCursor` | inferred | 66080 | v0.3.0 |
| `ES` | `readOutboxRecordsPastCursor` | inferred | 66180 | v0.2.0 |
| `Vwe` | `replayOutboxBacklogToSubscriber` | inferred | 66238 | v0.2.0 |
| `Gwe` | `listSessionDeliveryCursors` | inferred | 66274 | v0.8.2 |
| `PO` | `readLatestDeliveryCursorUpdate` | inferred | 66324 | v0.8.2 |
| `Hc` | `hasNonEmptyDisplayName` | inferred | 66470 | v0.5.4 |
| `Ipt` | `filterDeliverableSessions` | inferred | 66514 | v0.8.4 |
| `Dpt` | `isPlainObjectRecord` | inferred | 66665 | v0.8.4 |
| `zs` | `deliverRouteEventToSession` | inferred | 66668 | v0.2.0 |
| `py` | `DAEMON_TOKEN_ENV_KEY` | __export | 70751 |  |
| `qfe` | `lookupInjectionPrompt` | inferred | 89055 | v0.5.7 |
| `ape` | `readRoutingTarget` | inferred | 89094 | v0.2.0 |
| `fpe` | `canonicalizeGatewayCommand` | inferred | 89107 | v0.2.0 |
| `ZI` | `parseInjectionPromptCommand` | inferred | 89120 | v0.5.7 |
| `ppe` | `expandInjectionPromptCommand` | inferred | 89136 | v0.5.7 |
| `$v` | `parseGatewayCommandText` | inferred | 89145 | v0.2.0 |
| `Xq` | `classifyGatewayCommandIntent` | inferred | 89161 | v0.2.0 |
| `Eit` | `resolveRoutingTarget` | inferred | 89174 | v0.2.0 |
| `mpe` | `ingestChannelMessage` | inferred | 89180 | v0.2.0 |
| `Ov` | `ingestChannelCommand` | inferred | 89205 | v0.2.0 |
| `hpe` | `appendBeforeExecuteGateway` | inferred | 89233 | v0.2.0 |
| `gpe` | `probeEventsAppendable` | inferred | 89384 | v0.2.0 |
| `Rit` | `replyToGatewayCommandEvent` | inferred | 89399 | v0.2.0 |
| `Cit` | `executeGatewayCommand` | inferred | 89522 | v0.2.0 |
| `Oit` | `writeIngressSnapshot` | inferred | 89830 | v0.2.0 |
| `_Se` | `saveChannelUploadToInbox` | inferred | 89895 | v0.2.0 |
| `bSe` | `readFileAsBase64` | inferred | 89919 | v0.2.0 |
| `imt` | `sanitizeUploadFileName` | inferred | 89923 | v0.2.0 |
| `ike` | `formatSessionAliasCommand` | inferred | 90531 | v0.8.7 |
| `bmt` | `listMainAliasHolderKeys` | inferred | 90537 | v0.8.7 |
| `vmt` | `checkMainAliasCallerAuthority` | inferred | 90541 | v0.8.7 |
| `wmt` | `renderNewMainSessionNotice` | inferred | 90561 | v0.8.7 |
| `Smt` | `renderFormerMainSessionNotice` | inferred | 90566 | v0.8.7 |
| `X6` | `deliverMainRoleNoticeSafely` | inferred | 90570 | v0.8.7 |
| `oke` | `announceMainSessionChange` | inferred | 90584 | v0.8.7 |
| `XO` | `setSessionAliasAndReindex` | inferred | 90593 | v0.5.4 |
| `ske` | `setSessionAliasWithMainRole` | inferred | 90610 | v0.8.7 |
| `kmt` | `renderAmbiguousMainAliasNotice` | inferred | 90646 | v0.8.7 |
| `ake` | `reconcileMainSessionAtBoot` | inferred | 90650 | v0.8.7 |
| `nW` | `createSessionSubscriptionRegistry` | inferred | 90844 | v0.2.0 |
| `Cke` | `readSpineActivityWindow` | inferred | 91299 | v0.8.9 |
| `Xc` | `MemoryReadRpcError` | inferred | 91336 | v0.8.4 |
| `sEe` | `readMemoryFileForRpc` | inferred | 91342 | v0.8.4 |
| `RA` | `TAILCAT_PINNED_VERSION` | inferred | 91388 |  |
| `aEe` | `DASHBOARD_SHARE_DEFAULT_TTL_MINUTES` | inferred | 91390 |  |
| `Qgt` | `DASHBOARD_SHARE_DEFAULT_MAX_VIEWERS` | inferred | 91391 |  |
| `uo` | `DashboardShareError` | inferred | 91397 | v0.8.9 |
| `eyt` | `generateSharePin` | inferred | 91400 | v0.8.10 |
| `tyt` | `buildTailcatServeArgs` | inferred | 91404 | v0.8.9 |
| `ryt` | `buildDashboardShareLinks` | inferred | 91413 | v0.8.9 |
| `iyt` | `buildDashboardShareUrl` | inferred | 91422 | v0.8.10 |
| `fEe` | `createDashboardShareManager` | inferred | 91489 | v0.8.9 |
| `pEe` | `renderDashboardShareNotice` | inferred | 91613 | v0.8.10 |
| `wEe` | `computeEarliestCreatedMonth` | inferred | 91742 | v0.8.10 |
| `IA` | `createShareRequestCoalescer` | inferred | 91934 | v0.8.10 |
| `TA` | `openDashboardShareListener` | inferred | 91958 | v0.8.10 |
| `$Ee` | `openPublicShareListener` | inferred | 92089 | v0.8.10 |
| `NEe` | `describeShareSpineCatProblem` | inferred | 92135 | v0.8.10 |
| `YEe` | `runSpineCatCommand` | inferred | 92593 | v0.8.4 |
| `pp` | `SpineRpcParamsError` | inferred | 93094 | v0.8.4 |
| `u0e` | `runSpineCatRpc` | inferred | 93137 | v0.8.4 |
| `gt` | `JsonRpcInvalidParamsError` | inferred | 93218 | v0.2.0 |
| `XPe` | `bindSessionSourceChannel` | inferred | 93221 | v0.8.4 |
| `e$e` | `DASHBOARD_SHARE_PARAMS_ERROR` | inferred | 93228 |  |
| `t$e` | `READ_ONLY_METHOD_ERROR` | inferred | 93229 |  |
| `n$e` | `assertWsChannelIdentityParams` | inferred | 93235 | v0.2.0 |
| `HK` | `normalizeReturnMask` | inferred | 93367 | v0.2.0 |
| `jxt` | `normalizeChannelCapabilityDeclarations` | inferred | 93397 | v0.3.3 |
| `Lxt` | `recordChannelCapabilityDeclaration` | inferred | 93407 | v0.2.0 |
| `kp` | `resolveExistingDirRealpath` | inferred | 93442 | v0.2.0 |
| `c$e` | `ensureAbsoluteWorkspaceDir` | inferred | 93452 | v0.2.0 |
| `r$e` | `resolveIngressWorkspace` | inferred | 93459 | v0.2.0 |
| `qxt` | `describeChannelInstance` | inferred | 93527 | v0.5.0 |
| `Bxt` | `archiveSessionIfQuiescent` | inferred | 93591 | v0.5.0 |
| `Hxt` | `runSessionSetAliasRpc` | inferred | 93669 | v0.8.7 |
| `d$e` | `buildMainRoleContext` | inferred | 93673 | v0.8.7 |
| `Jxt` | `resolveSessionByExactKey` | inferred | 93690 | v0.8.4 |
| `xp` | `resolveSessionByKeyOrAlias` | inferred | 93702 | v0.5.4 |
| `Gxt` | `scheduleSessionWakeRecord` | inferred | 93749 | v0.8.2 |
| `aD` | `deliverExternalSessionNotify` | inferred | 93809 | v0.5.4 |
| `Kxt` | `replayIdempotentSessionNotify` | inferred | 93949 | v0.8.4 |
| `Yxt` | `readOrSetSessionModel` | inferred | 93999 | v0.8.0 |
| `Xxt` | `readOrSetSessionEffort` | inferred | 94029 | v0.8.0 |
| `Qxt` | `enqueueSessionCompactCommand` | inferred | 94059 | v0.5.8 |
| `p$e` | `checkChannelRuntimeRebindConflict` | inferred | 94170 | v0.8.3 |
| `tEt` | `applySessionConfigVerb` | inferred | 94179 | v0.5.10 |
| `sEt` | `upsertChannelSpawnDescriptor` | inferred | 94645 | v0.5.0 |
| `lEt` | `isLoopbackBindHost` | __export | 94778 | v0.7.0 |
| `cEt` | `resolveRemoteListenerConfig` | __export | 94785 | v0.7.0 |
| `dEt` | `wsDefaultMaxPayload` | __export | 94811 | v0.8.7 |

## 03-session-actor

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Nt` | `classifySessionKey` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32806 | v0.5.0 |
| `nle` | `isMainSessionCandidate` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32810 | v0.8.7 |
| `Zb` | `resolveMainSession` | inferred, published source (@openduo/protocol@0.8.6 main-session.ts) | 32814 | v0.8.7 |
| `$U` | `initMainSessionAliasModule` | inferred | 32828 | v0.8.7 |
| `uf` | `moveFileIntoDirectory` | inferred | 33678 | v0.5.6 |
| `Uo` | `hashSessionKey` | inferred | 33698 | v0.2.0 |
| `tr` | `resolveSessionDir` | inferred | 33702 | v0.2.0 |
| `JQe` | `resolveSessionsArchiveRoot` | inferred | 33706 | v0.4.5 |
| `nh` | `resolveArchivedSessionDir` | inferred | 33710 | v0.4.5 |
| `qo` | `isSessionArchived` | inferred | 33714 | v0.5.6 |
| `rv` | `resolveSessionInboxDir` | inferred | 33718 | v0.2.0 |
| `pI` | `resolveSessionMailboxMarkdownPath` | inferred | 33722 | v0.2.0 |
| `kle` | `resolveSessionMailboxDir` | inferred | 33726 | v0.3.1 |
| `lf` | `resolveSessionMailboxPendingDir` | inferred | 33730 | v0.3.1 |
| `iv` | `resolveSessionMailboxNotesPath` | inferred | 33734 | v0.3.1 |
| `Wa` | `resolveSessionMetaPath` | inferred | 33738 | v0.2.0 |
| `Rs` | `resolveSessionStatePath` | inferred | 33742 | v0.2.0 |
| `ov` | `listPendingInboxFiles` | inferred | 33752 | v0.5.6 |
| `sv` | `probeSessionPendingWork` | inferred | 33767 | v0.6.0 |
| `xle` | `rehydrateSessionState` | inferred | 33781 | v0.4.0 |
| `av` | `moveSessionDirToArchive` | inferred | 33821 | v0.4.5 |
| `Xi` | `runWithSessionMutex` | inferred | 33851 | v0.3.1 |
| `hI` | `tryMarkSessionArchiving` | inferred | 33864 | v0.5.0 |
| `gI` | `clearSessionArchiving` | inferred | 33868 | v0.5.0 |
| `nr` | `isSessionArchiving` | inferred | 33872 | v0.5.0 |
| `cc` | `assertSessionNotArchiving` | inferred | 33876 | v0.5.0 |
| `aa` | `initSessionLockAndArchivingModule` | inferred | 33879 | v0.5.0 |
| `Tle` | `isMailboxMergeReadError` | inferred | 33903 |  |
| `QU` | `ensureSessionMailboxPendingDir` | inferred | 33985 | v0.3.1 |
| `la` | `enqueueSessionInboxLine` | inferred | 33988 | v0.2.0 |
| `_I` | `mergeInboxIntoMailbox` | inferred | 33999 | v0.2.0 |
| `lv` | `listMailboxPendingItems` | inferred | 34058 | v0.3.1 |
| `Bo` | `deleteMailboxPendingItemsByEventIds` | inferred | 34080 | v0.3.1 |
| `$le` | `removeOrphanMailboxItemFiles` | inferred | 34109 | v0.4.2 |
| `cv` | `appendSessionMailboxNote` | inferred | 34136 | v0.3.1 |
| `bI` | `renderSessionMailboxFile` | inferred | 34146 | v0.3.1 |
| `gh` | `notifySessionFileChanged` | inferred | 36919 | v0.5.0 |
| `vf` | `stripUndefinedFieldsDeep` | inferred | 36939 | v0.2.0 |
| `xv` | `isReservedMainAliasChange` | inferred | 36948 | v0.8.7 |
| `yh` | `ensureSessionDescriptorAndStateFiles` | inferred | 36951 | v0.2.0 |
| `Vo` | `readSessionMetaFile` | inferred | 36986 | v0.2.0 |
| `Rq` | `updateSessionDisplayName` | inferred | 36995 | v0.5.4 |
| `it` | `readSessionRuntimeState` | inferred | 37020 | v0.2.0 |
| `_h` | `readAllSessionStateFiles` | inferred | 37028 | v0.4.0 |
| `Qe` | `patchSessionRuntimeState` | inferred | 37046 | v0.2.0 |
| `wf` | `mutateSessionRuntimeState` | inferred | 37083 | v0.5.0 |
| `ca` | `clearSessionRuntimeStateField` | inferred | 37119 | v0.5.0 |
| `Rr` | `initReservedMainAliasModule` | inferred | 37145 | v0.2.0 |
| `Bq` | `isUserVisibleSessionKey` | inferred | 38202 | v0.5.0 |
| `Rh` | `buildSessionIndexFromDisk` | inferred | 38205 | v0.5.0 |
| `Gfe` | `createEmptySessionIndex` | inferred | 38215 | v0.5.0 |
| `Kfe` | `buildSessionIndexEntry` | inferred | 38219 | v0.5.0 |
| `Zfe` | `createMapBackedSessionIndex` | inferred | 38244 | v0.5.0 |
| `Th` | `resolveSessionChannelRuntime` | inferred | 38308 | v0.8.4 |
| `Xu` | `isVoidRuntimeSession` | inferred | 38316 | v0.8.4 |
| `Ef` | `initVoidRuntimeModule` | inferred | 38362 | v0.8.4 |
| `Gq` | `readAllSessionSummaries` | __export | 38525 | v0.2.0 |
| `hC` | `initCallerSessionEnvModule` | inferred | 56506 | v0.8.4 |
| `OC` | `issueWorkerToolContextToken` | inferred | 57377 | v0.8.0 |
| `ewe` | `assertJobWorkspaceUsable` | inferred | 63088 | v0.5.5 |
| `swe` | `extractJobSdkConfig` | inferred | 63225 | v0.6.2 |
| `OO` | `listSessionIndexSummaries` | inferred | 66486 | v0.5.4 |
| `Qwe` | `formatViewSessionsListLine` | inferred | 66534 | v0.8.2 |
| `$pt` | `renderActiveSessionsListing` | inferred | 66538 | v0.8.2 |
| `ny` | `runViewSessionsTool` | inferred | 66571 | v0.2.0 |
| `PS` | `initViewSessionsToolModule` | inferred | 66583 | v0.8.2 |
| `bke` | `archiveSessionDirUnlessAlreadyArchiving` | inferred | 67780 | v0.5.6 |
| `vke` | `archiveSessionAndArtifacts` | inferred | 67796 | v0.5.0 |
| `gke` | `readStateSourceChannelId` | inferred | 67937 | v0.5.0 |
| `_ke` | `listArchivedCopiesNewestFirst` | inferred | 67958 | v0.5.0 |
| `O0e` | `archiveLegacyRegistrySessionsDir` | __export | 71203 | v0.5.0 |
| `L0e` | `extractUrlHost` | inferred | 71485 | v0.7.0 |
| `V0e` | `acquireSessionDrainLock` | inferred | 71703 | v0.2.0 |
| `H0e` | `refreshSessionDrainLockHeartbeat` | inferred | 71726 | v0.2.0 |
| `W0e` | `releaseSessionDrainLock` | inferred | 71731 | v0.2.0 |
| `NJ` | `resolveSessionDrainLockPath` | inferred | 71743 | v0.2.0 |
| `J0e` | `readDrainLockFile` | inferred | 71746 | v0.2.0 |
| `xRe` | `drainSessionMailbox` | inferred | 72203 | v0.2.0 |
| `fo` | `classifySessionKeyOrUnknown` | inferred | 73287 | v0.3.0 |
| `Ibt` | `clearPendingGatewayNotice` | inferred | 73640 | v0.2.0 |
| `Tbt` | `setPendingInterruptedContext` | inferred | 73643 | v0.2.0 |
| `Pbt` | `clearPendingInterruptedContext` | inferred | 73649 | v0.2.0 |
| `$bt` | `clearPendingSkipRewind` | inferred | 73652 | v0.2.0 |
| `yy` | `buildSessionInfoFromState` | inferred | 74199 | v0.2.0 |
| `tvt` | `classifySessionPlane` | inferred | 74244 | v0.2.0 |
| `BRe` | `requestPiWorkerCatalog` | inferred | 74550 | v0.8.0 |
| `ok` | `resolvePiAgentDir` | inferred | 75013 | v0.8.0 |
| `sk` | `readPiAgentSettings` | inferred | 75017 | v0.8.0 |
| `JRe` | `selectInstructionsFingerprint` | inferred | 75043 | v0.8.0 |
| `nG` | `canonicalizeJsonValue` | inferred | 75047 | v0.8.0 |
| `GRe` | `buildPiConfigSignature` | inferred | 75056 | v0.8.0 |
| `qTe` | `stringifyExecutionToolInput` | inferred | 82104 | v0.2.0 |
| `BTe` | `computeStreamEventDedupKey` | inferred | 82114 | v0.2.0 |
| `VTe` | `buildSessionExecutionPayload` | inferred | 82118 | v0.2.0 |
| `Mk` | `channelKindFromSessionKey` | inferred | 82148 | v0.2.0 |
| `JTe` | `listDefaultClaudeToolNames` | inferred | 82161 | v0.2.0 |
| `wK` | `inferActorOriginFromSessionKey` | inferred | 82165 | v0.4.0 |
| `GTe` | `classifySessionPoolKind` | inferred | 82177 | v0.2.0 |
| `KTe` | `isAvailableWorkspacePath` | inferred | 82181 | v0.2.0 |
| `By` | `SESSION_SCHEMA_VERSION` | __export | 82189 |  |
| `ZTe` | `createJobSessionFinalizer` | inferred | 82194 | v0.8.0 |
| `qk` | `computeInstructionsFingerprint` | __export | 84283 | v0.4.5 |
| `MK` | `computeNonBoardInstructionsFingerprint` | __export | 84292 | v0.5.10 |
| `ZN` | `diffStreamingConfigSignature` | __export | 84299 | v0.5.10 |
| `EPe` | `computeMissionFingerprint` | __export | 84332 | v0.5.1 |
| `YN` | `runInstructionsFingerprintGuard` | __export | 84337 | v0.4.5 |
| `IPe` | `collectInstructionsInputs` | inferred | 84491 | v0.5.1 |
| `Bk` | `initInstructionsFingerprintModule` | inferred | 84526 | v0.2.0 |
| `jK` | `narrowToModelSettableAdapter` | inferred | 84540 | v0.8.0 |
| `LK` | `computeStreamingConfigSignature` | inferred | 84544 | v0.8.0 |
| `XN` | `readLiveStreamContextToken` | inferred | 84562 | v0.8.0 |
| `FK` | `isLiveStreamRebuildRequired` | inferred | 84572 | v0.8.0 |
| `QN` | `flagStreamRecreationOnModelReject` | inferred | 84578 | v0.8.0 |
| `PPe` | `createModelCommandResolvers` | inferred | 84596 | v0.8.0 |
| `Zkt` | `recordPendingInterruptMarker` | inferred | 84734 | v0.8.2 |
| `APe` | `prependPendingInterruptMarker` | inferred | 84756 | v0.8.2 |
| `nD` | `interruptActorQuery` | inferred | 84777 | v0.8.0 |
| `zK` | `triggerDeferredPreempt` | inferred | 84781 | v0.8.0 |
| `Vk` | `requestBoundaryAwarePreempt` | inferred | 84790 | v0.8.0 |
| `NPe` | `snapshotInflightEventIds` | inferred | 84799 | v0.8.0 |
| `Sp` | `teardownStreamingSession` | inferred | 84804 | v0.8.0 |
| `UK` | `waitForWakeOrIdleTimeout` | inferred | 84819 | v0.8.0 |
| `rD` | `shutdownActorRuntimeAdapter` | inferred | 84833 | v0.8.0 |
| `jPe` | `memoizeAvailabilityProbeUntilOk` | inferred | 85598 | v0.8.3 |
| `ixt` | `createSessionManager` | __export | 85605 | v0.2.0 |
| `yxt` | `createMetaSession` | __export | 87823 | v0.2.0 |
| `_xt` | `sweepTombstonedSessionRecords` | __export | 88415 | v0.5.6 |
| `Jc` | `resolveMainSessionFromIndex` | inferred | 90527 | v0.8.7 |
| `wke` | `createIdleCompactSweeper` | inferred | 90685 | v0.5.10 |
| `KK` | `resolvePreemptFromCommandText` | inferred | 93379 | v0.2.0 |
| `zxt` | `classifySessionPlaneByKey` | inferred | 93435 | v0.2.0 |
| `f$e` | `resolveIsolatedPlaneKind` | inferred | 93745 | v0.8.2 |

## 04-cognition-prompt

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Qw` | `resolveMetaPromptText` | __export | 56885 | v0.2.0 |
| `sH` | `resolveRolePromptText` | __export | 56896 | v0.8.7 |
| `RC` | `composeIdentityLayer` | __export | 56907 | v0.8.7 |
| `plt` | `renderJobAcceptanceBlock` | inferred | 56914 | v0.8.0 |
| `Y_e` | `renderJobMissionBlock` | __export | 56920 | v0.4.5 |
| `X_e` | `renderPromptLayers` | __export | 56927 | v0.7.1 |
| `Mg` | `buildSystemPromptForChannelConfig` | __export | 56954 | v0.2.0 |
| `dwe` | `extractSystemPromptAppend` | __export | 63858 | v0.4.4 |
| `fke` | `decideRestartHintInjection` | inferred | 67735 | v0.5.2 |
| `pke` | `renderDaemonRestartHint` | inferred | 67764 | v0.5.2 |
| `qA` | `formatLocalTimestampWithZone` | inferred | 71967 | v0.5.0 |
| `nRe` | `decideBoardUpdatedInjection` | inferred | 71990 | v0.5.10 |
| `rRe` | `renderBoardUpdatedHint` | inferred | 72014 | v0.5.10 |
| `SRe` | `projectJobPromptContext` | inferred | 72069 | v0.8.0 |
| `jt` | `escapeXmlText` | inferred | 73268 | v0.2.0 |
| `gbt` | `renderJobCompleteReceiptGuidance` | inferred | 73291 | v0.4.0 |
| `qJ` | `extractStandInOwnerInfo` | inferred | 73299 | v0.8.7 |
| `BJ` | `renderForOwnerAttribute` | inferred | 73305 | v0.8.7 |
| `RRe` | `describeStandInJobOwner` | inferred | 73309 | v0.8.7 |
| `ybt` | `renderJobFailureNotification` | inferred | 73317 | v0.4.0 |
| `HA` | `renderMailboxEventPrompt` | inferred | 73353 | v0.2.0 |
| `bbt` | `renderSkipRewindBlock` | inferred | 73438 | v0.2.0 |
| `wbt` | `resolvePendingCompactNotice` | inferred | 73452 | v0.5.10 |
| `Sbt` | `renderSmartCompactNoticeBlock` | inferred | 73475 | v0.5.10 |
| `IRe` | `formatElapsedDuration` | inferred | 73484 | v0.3.0 |
| `TRe` | `computeTimeGapContext` | inferred | 73495 | v0.8.0 |
| `kbt` | `renderTimeGapContextBlock` | inferred | 73504 | v0.3.0 |
| `Ebt` | `renderJobTickBlock` | inferred | 73518 | v0.4.5 |
| `PRe` | `buildTransientUserBlocks` | inferred | 73532 | v0.2.0 |
| `vPe` | `transcludeBroadcastBoard` | inferred | 84132 | v0.5.2 |
| `zkt` | `renderTranscludedFiles` | inferred | 84140 | v0.5.2 |
| `wPe` | `resolveBoardIncludes` | inferred | 84147 | v0.5.2 |
| `qkt` | `realpathOrSelf` | inferred | 84181 | v0.5.2 |
| `gPe` | `normalizeIncludePathKey` | inferred | 84189 | v0.5.2 |
| `Bkt` | `stripBoardIncludeFrontmatter` | inferred | 84194 | v0.5.2 |
| `Vkt` | `parseBoardFileContent` | inferred | 84202 | v0.5.2 |
| `Hkt` | `stripBoardHtmlComments` | inferred | 84213 | v0.5.2 |
| `Wkt` | `collectBoardIncludePaths` | inferred | 84230 | v0.5.2 |
| `Jkt` | `normalizeBoardIncludeToken` | inferred | 84259 | v0.5.2 |
| `Gkt` | `isBoardIncludePathCandidate` | inferred | 84265 | v0.5.2 |
| `Kkt` | `resolveBoardIncludePath` | inferred | 84269 | v0.5.2 |
| `SPe` | `initBoardTransclusionModule` | inferred | 84272 | v0.5.2 |
| `RPe` | `selectSessionRolePrompt` | inferred | 84485 | v0.8.7 |

## 05-drain-turn

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Wq` | `detectInProcessBreak` | __export | 38393 | v0.5.10 |
| `bit` | `sanitizeDrainRecordSegment` | inferred | 38401 | v0.2.0 |
| `tu` | `drainRecordPath` | __export | 38405 | v0.2.0 |
| `If` | `appendDrainRecord` | __export | 38408 | v0.2.0 |
| `npe` | `iterateDrainRecords` | inferred | 38425 | v0.8.2 |
| `Ch` | `readDrainRecords` | __export | 38437 | v0.2.0 |
| `Ph` | `createEmptyUsageSummary` | inferred | 38443 | v0.8.2 |
| `Jq` | `accumulateDrainRecordIntoSummary` | inferred | 38503 | v0.8.2 |
| `$h` | `summarizeDrainRecords` | __export | 38515 | v0.2.0 |
| `rpe` | `aggregateSessionDrainSummary` | inferred | 38520 | v0.8.2 |
| `ipe` | `addUsageSummaryTotals` | inferred | 38543 | v0.8.10 |
| `Kq` | `readGlobalUsageTotals` | __export | 38546 | v0.4.4 |
| `wit` | `accumulateNewLedgerBytes` | inferred | 38563 | v0.8.10 |
| `Zq` | `createUsageSummaryCache` | __export | 38590 | v0.8.10 |
| `Sit` | `readRecentDrainRecords` | __export | 38638 | v0.2.0 |
| `epe` | `IN_PROCESS_BREAK_HIT_RATIO_FLOOR` | __export | 38655 |  |
| `Qu` | `initDrainRecordModule` | inferred | 38655 | v0.5.10 |
| `mC` | `runSkipTool` | inferred | 56472 | v0.2.0 |
| `il` | `initSkipToolModule` | inferred | 56496 | v0.2.0 |
| `Dg` | `isAbortLikeError` | __export | 56784 |  |
| `Zg` | `selectInterruptMarkerText` | inferred | 63730 | v0.8.2 |
| `Yg` | `normalizeTurnAbortReason` | inferred | 63734 | v0.8.2 |
| `hS` | `initInterruptMarkerTextModule` | inferred | 63737 | v0.8.2 |
| `cwe` | `computeCodexTurnUsage` | __export | 63834 | v0.5.6 |
| `Y0e` | `normalizeInputTokenTotals` | inferred | 71930 | v0.5.6 |
| `X0e` | `computeCacheHitRate` | inferred | 71946 | v0.5.6 |
| `zJ` | `addToNumericField` | inferred | 72026 | v0.3.0 |
| `No` | `runTimedDrainPhase` | inferred | 72034 | v0.3.0 |
| `aRe` | `resolveTurnModelWithLayer` | inferred | 72079 | v0.8.1 |
| `uRe` | `resolveTurnEffortWithLayer` | inferred | 72092 | v0.8.1 |
| `cRe` | `extractServedModelFromUsage` | inferred | 72108 | v0.8.1 |
| `VA` | `isChannelMessageEvent` | inferred | 72113 | v0.8.1 |
| `GJ` | `prepareDrainTurnContext` | inferred | 72116 | v0.3.7 |
| `kRe` | `buildTurnSdkRunConfig` | inferred | 72168 | v0.2.0 |
| `dRe` | `resolveDrainContextProfileOrRefuse` | inferred | 72184 | v0.7.0 |
| `co` | `isNonNullObject` | inferred | 73202 | v0.2.0 |
| `en` | `readStringProperty` | inferred | 73206 | v0.2.0 |
| `LJ` | `readNonNegativeNumberField` | inferred | 73211 | v0.5.10 |
| `KJ` | `extractPayloadMediaRefs` | inferred | 73217 | v0.2.0 |
| `Rbt` | `mergeInterruptedContextTexts` | inferred | 73634 | v0.2.0 |
| `Cbt` | `hasSkipRewindRecordSince` | inferred | 73655 | v0.5.6 |
| `pRe` | `markTurnSkippedFromSkipRecord` | inferred | 73661 | v0.8.0 |
| `BA` | `clearPendingOutboundAttachments` | inferred | 73664 | v0.2.0 |
| `ZJ` | `readPendingOutboundAttachments` | inferred | 73667 | v0.2.0 |
| `YJ` | `batchDrainItems` | inferred | 73671 | v0.2.0 |
| `$Re` | `loadDrainItemEventCached` | inferred | 73708 | v0.2.0 |
| `mRe` | `parseEventTimestampMs` | inferred | 73720 | v0.2.0 |
| `Abt` | `isMergeableDrainBatch` | inferred | 73726 | v0.5.5 |
| `Nbt` | `isMergeableChannelMessageBatch` | inferred | 73730 | v0.5.5 |
| `CRe` | `hasUniformDrainCoalesceKey` | inferred | 73738 | v0.5.5 |
| `ORe` | `isWorkerTaskNotifyDelivery` | inferred | 73744 | v0.5.5 |
| `HJ` | `extractJobCompletePayload` | inferred | 73752 | v0.8.0 |
| `ARe` | `extractJobCompletionJobId` | inferred | 73758 | v0.8.0 |
| `hRe` | `classifyDrainBatchClass` | inferred | 73765 | v0.8.1 |
| `Mbt` | `computeDrainCoalesceKey` | inferred | 73773 | v0.2.0 |
| `jbt` | `resolveEventSourceChannelId` | inferred | 73781 | v0.2.0 |
| `Lbt` | `renderJobCompletionReceipt` | inferred | 73793 | v0.8.0 |
| `Fbt` | `collectJobCompletionReceipts` | inferred | 73810 | v0.8.1 |
| `zbt` | `renderCoalescedDrainPrompt` | inferred | 73838 | v0.8.1 |
| `DRe` | `createDrainExecutionEventRecorder` | inferred | 73850 | v0.2.0 |
| `gRe` | `renderTurnOutputText` | inferred | 73906 | v0.2.0 |
| `qbt` | `renderManualCompactNotice` | inferred | 73910 | v0.5.5 |
| `Bbt` | `isStaleIdleCompactEvent` | inferred | 73916 | v0.5.10 |
| `yRe` | `countCompactGapIntervals` | inferred | 73921 | v0.5.10 |
| `_Re` | `buildCompactStatsRecord` | inferred | 73945 | v0.5.10 |
| `Wbt` | `recordIdleCompactFireMetric` | inferred | 73978 | v0.5.10 |
| `Jbt` | `runHistoryControlCommand` | inferred | 73986 | v0.5.2 |
| `MRe` | `resolveReplyTargetSessionKeys` | inferred | 74008 | v0.2.0 |
| `ed` | `emitDrainOutputRecords` | inferred | 74020 | v0.2.0 |
| `Gbt` | `renderDrainErrorRuntimeHint` | inferred | 74077 | v0.5.6 |
| `nk` | `handleDrainError` | inferred | 74104 | v0.5.0 |
| `Kbt` | `clearModelOverrideOnRuntimeFlip` | inferred | 74160 | v0.5.6 |
| `Zbt` | `resolvePendingModelFork` | inferred | 74177 | v0.5.6 |
| `Ybt` | `describeWorkspaceProblem` | inferred | 74216 | v0.2.0 |
| `Xbt` | `renderWorkspaceUnavailableNotice` | inferred | 74220 | v0.2.0 |
| `Qbt` | `renderRuntimeUnavailableGuidance` | inferred | 74225 | v0.5.4 |
| `evt` | `renderRuntimeMismatchGuidance` | inferred | 74233 | v0.8.3 |
| `bRe` | `runDrainQueryAndCollectOutboundAttachments` | inferred | 74259 | v0.2.0 |
| `jRe` | `mergeOutboundAttachmentLists` | inferred | 74340 | v0.5.0 |
| `svt` | `runDrainTurnWithResumeFallback` | inferred | 74350 | v0.2.0 |
| `rk` | `initMailboxDrainRunnerModule` | inferred | 74482 | v0.2.0 |
| `kvt` | `extractSessionKeyChannelKind` | inferred | 75086 | v0.2.0 |
| `by` | `runQueueOutboundAttachmentTool` | inferred | 75142 | v0.2.0 |
| `ak` | `initQueueOutboundAttachmentModule` | inferred | 75173 | v0.2.0 |

## 06-runtime-claude

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Kf` | `hasParentToolUseId` | inferred | 56519 | v0.5.7 |
| `Cg` | `createAbortErrorWithCause` | inferred | 56525 | v0.2.0 |
| `gC` | `extractSdkMessageTextChunks` | inferred | 56530 | v0.3.0 |
| `yC` | `extractStreamTextDeltas` | inferred | 56563 | v0.3.0 |
| `_C` | `extractStreamThinkingText` | inferred | 56591 | v0.3.0 |
| `bC` | `parseToolUseBlockStart` | inferred | 56613 | v0.3.2 |
| `vC` | `parseInputJsonDelta` | inferred | 56628 | v0.3.2 |
| `wC` | `stringifyToolResultContent` | inferred | 56641 | v0.3.0 |
| `olt` | `selectDominantModelByInputTokens` | inferred | 56652 | v0.5.6 |
| `Og` | `mapClaudeResultToDrainUsage` | inferred | 56677 | v0.3.0 |
| `SC` | `resolveClaudeCostBaseline` | inferred | 56700 | v0.8.4 |
| `kC` | `buildClaudeCostBaseline` | inferred | 56709 | v0.8.4 |
| `W_e` | `findDeadAllowedToolEntries` | __export | 56761 | v0.5.10 |
| `J_e` | `splitDisallowedToolsForClaude` | __export | 56766 | v0.5.10 |
| `Zw` | `isAgentSdkTurnInterruptedError` | __export | 56776 |  |
| `Yw` | `isAgentSdkPromptNotAcceptedAbortError` | __export | 56780 |  |
| `Yf` | `normalizeOptionalEnvString` | inferred | 56797 | v0.2.0 |
| `K_e` | `probeClaudeAvailability` | __export | 56806 | v0.5.3 |
| `oH` | `isClaudeAvailable` | __export | 56836 | v0.5.3 |
| `Xw` | `claudeUnavailableReason` | __export | 56840 | v0.5.3 |
| `clt` | `primeClaudeAvailability` | __export | 56843 | v0.5.3 |
| `dlt` | `__resetClaudeProbeCacheForTest` | __export | 56847 | v0.5.3 |
| `flt` | `__setClaudeVerifierForTest` | __export | 56851 | v0.5.3 |
| `Z_e` | `verifyClaudeCodeRuntimeAvailable` | __export | 56855 | v0.5.0 |
| `aH` | `eventToMessageGenerator` | __export | 56992 | v0.2.0 |
| `IC` | `stringToMessageGenerator` | __export | 57020 | v0.2.0 |
| `tH` | `parsePositiveMsEnv` | __export | 57030 | v0.5.8 |
| `_lt` | `disableSystemPromptSnapshot` | inferred | 57036 | v0.8.1 |
| `Xf` | `createAgentSdkAdapter` | __export | 57047 | v0.2.0 |
| `Ar` | `AgentSdkPromptNotAcceptedAbortError` | __export | 57352 |  |
| `Wr` | `AgentSdkTurnInterruptedError` | __export | 57352 |  |
| `Ng` | `CLAUDE_CORE_TOOLS` | __export | 57352 |  |
| `$o` | `initAgentSdkAdapterModule` | inferred | 57352 | v0.5.10 |
| `Xpt` | `buildClaudeSettingsEnvOverrides` | inferred | 67257 | v0.7.0 |
| `gSe` | `materializeClaudeSettingsFile` | inferred | 67310 | v0.7.0 |
| `DS` | `computeContextProfileSignature` | inferred | 67321 | v0.7.0 |
| `MS` | `initMaterializedClaudeSettingsModule` | inferred | 67333 | v0.7.0 |
| `vSe` | `mergeClaudeToolLists` | inferred | 67365 | v0.5.10 |
| `q6` | `applyJobSdkConfigOverride` | inferred | 67495 | v0.6.2 |
| `tEe` | `writeHostClaudeCodeExecutableEnvConfig` | __export | 70677 | v0.5.1 |
| `VW` | `CLAUDE_CODE_EXECUTABLE_ENV_KEY` | __export | 70751 |  |
| `mp` | `resolveContextCapToken` | inferred | 71438 | v0.7.0 |
| `NA` | `describeContextProfileSource` | inferred | 71448 | v0.7.0 |
| `DA` | `extractProfiledEndpointFields` | inferred | 71462 | v0.7.0 |
| `MA` | `listSortedAliasKeys` | inferred | 71493 | v0.7.0 |
| `D0e` | `buildProfiledExternalRequirement` | inferred | 71502 | v0.7.0 |
| `CJ` | `classifyModelContextRequirement` | inferred | 71532 | v0.7.0 |
| `my` | `selectProfileIssuesForModel` | inferred | 71558 | v0.7.0 |
| `hy` | `resolveClaudeContextRequirement` | inferred | 71674 | v0.7.0 |
| `tk` | `isClaudeRuntimeOrDefault` | inferred | 71768 | v0.8.0 |
| `FA` | `prepareClaudeContextProfile` | inferred | 71771 | v0.7.0 |
| `oRe` | `normalizeDirPathForCompare` | inferred | 72058 | v0.5.2 |
| `sRe` | `resolveAdditionalDirClaudeMdAutoload` | inferred | 72063 | v0.5.2 |
| `Uy` | `createAladuoMcpServer` | inferred | 81830 | v0.2.0 |
| `OPe` | `initAbortableAsyncQueueModule` | inferred | 84694 | v0.3.0 |
| `DPe` | `createClaudeStreamingSessionFactory` | inferred | 84852 | v0.8.0 |

## 07-runtime-codex

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `h6` | `buildCodexDirectOnlyToolConfig` | inferred | 63774 | v0.7.1 |
| `ap` | `isCodexAvailable` | __export | 63780 | v0.5.0 |
| `_ft` | `codexUnavailableReason` | __export | 63784 |  |
| `bft` | `primeCodexAvailability` | __export | 63787 | v0.5.0 |
| `vft` | `__setCodexAvailabilityForTests` | __export | 63792 | v0.5.0 |
| `Xg` | `resolveCodexSandbox` | __export | 63796 | v0.4.4 |
| `Bc` | `checkCodexAvailability` | __export | 63800 | v0.4.4 |
| `b6` | `ensureAgentsMdSymlink` | __export | 63820 | v0.4.4 |
| `lwe` | `codexNotificationFilterDecision` | __export | 63830 | v0.5.4 |
| `fwe` | `buildBaseInstructions` | __export | 63862 | v0.4.4 |
| `pwe` | `buildDeveloperInstructions` | __export | 63880 | v0.4.4 |
| `g6` | `buildCodexTurnInput` | __export | 63894 | v0.7.0 |
| `yS` | `createCodexAppServerAdapter` | __export | 63907 | v0.4.4 |
| `kft` | `resolveCodexSandboxForPermissionMode` | inferred | 64360 | v0.4.4 |
| `gS` | `isCodexPlainObject` | inferred | 64373 |  |
| `mwe` | `isImageGenerationItemType` | inferred | 64377 | v0.5.0 |
| `hwe` | `hasImageGenerationRecord` | __export | 64384 | v0.5.7 |
| `gwe` | `extractCodexGeneratedImageAttachment` | __export | 64400 | v0.5.0 |
| `ywe` | `capitalizeFirstChar` | inferred | 64428 | v0.6.0 |
| `_we` | `warnUnmappedCodexItemOnce` | inferred | 64451 | v0.6.0 |
| `bwe` | `mapItemStartedToExecEvent` | __export | 64459 | v0.4.4 |
| `vwe` | `mapItemCompletedToExecEvent` | __export | 64570 | v0.4.4 |
| `_O` | `ALADUO_TOOL_NAMESPACE` | __export | 64643 |  |
| `up` | `initCodexAppServerModule` | inferred | 64643 | v0.4.4 |
| `F_t` | `generatePartitionCodexAgents` | __export | 71077 | v0.5.3 |
| `T0e` | `parseAgentMarkdown` | __export | 71151 | v0.5.3 |
| `P0e` | `renderAgentToml` | __export | 71166 | v0.5.3 |
| `Z_t` | `generateAllPartitionCodexAgents` | inferred | 71385 | v0.5.3 |
| `qy` | `buildCodexStringInputSchema` | inferred | 81960 | v0.4.4 |
| `zN` | `buildCodexDynamicTools` | inferred | 81980 | v0.4.4 |

## 08-cadence-subconscious

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `WI` | `containsWhitespaceChar` | inferred | 38186 | v0.5.6 |
| `JI` | `isProviderQualifiedModelId` | inferred | 38190 | v0.8.0 |
| `rH` | `PARTITION_CORE_TOOLS` | __export | 57352 |  |
| `dS` | `parseScheduleDurationMs` | inferred | 62885 | v0.6.1 |
| `o6` | `assertScheduleDurationRepresentable` | inferred | 62896 | v0.6.1 |
| `s6` | `isOneShotJobSchedule` | inferred | 62900 | v0.4.5 |
| `Wve` | `validateJobScheduleExpression` | inferred | 62904 | v0.6.1 |
| `fS` | `parseJobRearmTime` | inferred | 62921 | v0.5.6 |
| `Jve` | `computeJobNextDue` | inferred | 62933 | v0.8.9 |
| `tft` | `computeScheduleNextDue` | inferred | 62951 | v0.8.9 |
| `Gve` | `isJobScheduleDue` | inferred | 63010 | v0.2.0 |
| `a6` | `resolveJobScheduleAnchor` | inferred | 63015 | v0.8.9 |
| `Kve` | `computeJobNextRunAt` | inferred | 63023 | v0.8.9 |
| `pS` | `initJobScheduleModule` | inferred | 63030 | v0.8.9 |
| `Zve` | `isPathWithinDir` | inferred | 63042 | v0.2.0 |
| `ift` | `normalizeJobCwdRelText` | inferred | 63053 | v0.2.0 |
| `Qve` | `resolveJobCwdRel` | inferred | 63057 | v0.2.0 |
| `twe` | `resolveJobExecutionWorkspace` | inferred | 63097 | v0.2.0 |
| `nwe` | `prepareJobExecutionWorkspace` | inferred | 63114 | v0.2.0 |
| `Uc` | `buildJobSessionKey` | inferred | 63164 | v0.2.0 |
| `iwe` | `parseJobFileFrontmatter` | inferred | 63186 | v0.2.0 |
| `cft` | `renderJobFileMarkdown` | inferred | 63207 | v0.2.0 |
| `cl` | `initJobManagerModule` | inferred | 63271 | v0.2.0 |
| `sp` | `redactJobModelProfileTokens` | inferred | 63710 | v0.7.0 |
| `wO` | `renderManageJobToolDescription` | inferred | 65657 | v0.8.0 |
| `SO` | `renderJobSessionToolDescription` | inferred | 65664 |  |
| `Qft` | `renderJobPromptModeDescription` | inferred | 65675 | v0.8.0 |
| `ept` | `renderJobExtraToolsDescription` | inferred | 65682 | v0.8.0 |
| `Nwe` | `buildJobPromptModeExtraToolsSchema` | inferred | 65686 | v0.8.0 |
| `ipt` | `listSelectableJobRuntimes` | inferred | 65693 | v0.5.4 |
| `Mwe` | `buildJobRuntimeSchemaField` | inferred | 65702 | v0.5.4 |
| `kO` | `buildManageJobInputSchema` | inferred | 65710 |  |
| `xO` | `buildJobSessionInputSchema` | inferred | 65719 |  |
| `ty` | `runManageJobTool` | inferred | 65727 | v0.2.0 |
| `SS` | `initManageJobToolModule` | inferred | 65866 | v0.8.0 |
| `Ywe` | `classifyConsumerStaleness` | inferred | 66349 | v0.8.2 |
| `C6` | `resolveNotifyUnconsumedHours` | inferred | 66362 | v0.8.2 |
| `O6` | `initNotifyConsumerStalenessModule` | inferred | 66368 | v0.8.2 |
| `dl` | `evaluateNotifyConsumerRefusal` | inferred | 66376 | v0.8.2 |
| `Ept` | `listSessionsWithRecentConsumer` | inferred | 66403 | v0.8.2 |
| `CO` | `renderNotifyRefusalMessage` | inferred | 66438 | v0.8.2 |
| `ry` | `runRemindDuoduoTool` | inferred | 66603 | v0.8.2 |
| `CS` | `initRemindDuoduoToolModule` | inferred | 66636 | v0.8.2 |
| `zO` | `normalizeNotifyChannelTarget` | inferred | 66649 | v0.2.0 |
| `lSe` | `classifyNotifySessionKind` | inferred | 66835 | v0.2.0 |
| `cSe` | `isJobSessionKeyKind` | inferred | 66843 | v0.2.0 |
| `Lpt` | `renderMetaNotifyModeGuidance` | inferred | 66862 | v0.3.0 |
| `nSe` | `renderChannelNotifyModeGuidance` | inferred | 66867 | v0.3.0 |
| `Fpt` | `renderSystemNotifyModeGuidance` | inferred | 66872 | v0.3.0 |
| `BO` | `renderNotifyToolDescription` | inferred | 66877 | v0.2.0 |
| `VO` | `buildNotifyInputSchema` | inferred | 66896 | v0.2.0 |
| `dSe` | `isOrphanJobSessionKey` | inferred | 66922 | v0.6.2 |
| `qpt` | `computeBoundedEditDistance` | inferred | 66959 | v0.5.0 |
| `Bpt` | `matchNearMissSessionKey` | inferred | 66978 | v0.5.0 |
| `j6` | `groupNotifyTargetCandidates` | inferred | 67020 | v0.2.0 |
| `L6` | `renderNotifyTargetCandidateLines` | inferred | 67038 | v0.5.0 |
| `Hpt` | `resolveJobOwnerNotifyTarget` | inferred | 67058 | v0.2.0 |
| `Wpt` | `resolveNotifyTargetSessionKey` | inferred | 67067 | v0.2.0 |
| `aSe` | `renderNotifyDeliveryReport` | inferred | 67111 | v0.2.0 |
| `oy` | `runNotifyTool` | inferred | 67125 | v0.2.0 |
| `NS` | `initNotifyToolModule` | inferred | 67227 | v0.2.0 |
| `BS` | `loadSubconsciousPartitions` | inferred | 67996 | v0.2.0 |
| `Vmt` | `parsePartitionDefinition` | inferred | 68020 | v0.2.0 |
| `sy` | `readPlaylistRound` | inferred | 68061 | v0.2.0 |
| `Hmt` | `parsePlaylistCurrentRound` | inferred | 68079 | v0.2.0 |
| `nA` | `markPlaylistItemExecuted` | inferred | 68098 | v0.2.0 |
| `Ake` | `rebuildPlaylistRound` | inferred | 68116 | v0.2.0 |
| `Nke` | `readPartitionInboxEntries` | inferred | 68160 | v0.2.0 |
| `rA` | `initSubconsciousPlaylistModule` | inferred | 68203 | v0.2.0 |
| `Mke` | `resolvePartitionStatePath` | inferred | 68223 | v0.3.1 |
| `cp` | `readPartitionRunState` | inferred | 68226 | v0.3.1 |
| `dW` | `writePartitionRunState` | inferred | 68249 | v0.3.1 |
| `fW` | `isPartitionBackedOff` | inferred | 68253 | v0.3.1 |
| `pW` | `computePartitionBackoffUntil` | inferred | 68257 | v0.3.1 |
| `iA` | `initPartitionRunStateModule` | inferred | 68269 | v0.3.1 |
| `Wxe` | `resolveCadenceIntervalMs` | __export | 70377 | v0.8.0 |
| `P_t` | `computeLegacyJobSessionKey` | inferred | 70875 | v0.8.0 |
| `$_t` | `rewriteSessionKeyInStateAndMeta` | inferred | 70896 | v0.8.0 |
| `b0e` | `migrateLegacyJobSessionKeys` | inferred | 70930 | v0.8.0 |
| `k0e` | `retireListedPartitions` | inferred | 70983 | v0.8.0 |
| `D_t` | `retirePartitionOnce` | inferred | 70996 | v0.8.0 |
| `M_t` | `isPathAccessible` | inferred | 71033 | v0.8.0 |
| `x0e` | `initPartitionRetirementModule` | inferred | 71048 | v0.8.0 |
| `WTe` | `isAutoArchivedJobSchedule` | inferred | 82153 | v0.4.0 |
| `jk` | `classifyJobScheduleType` | inferred | 82157 | v0.4.0 |
| `zPe` | `normalizePartitionOutputText` | inferred | 87701 | v0.2.0 |
| `lxt` | `stringifyPartitionToolInput` | inferred | 87706 | v0.2.0 |
| `dxt` | `detectEmptyRequiredPartitionOutput` | inferred | 87716 | v0.2.0 |
| `fxt` | `appendPartitionToolEvent` | inferred | 87719 | v0.2.0 |
| `pxt` | `hashActivityFingerprint` | inferred | 87758 | v0.2.0 |
| `mxt` | `readLatestExternalEventId` | inferred | 87761 | v0.5.3 |
| `iD` | `readNewestMtimeRecursive` | inferred | 87780 | v0.5.3 |
| `hxt` | `renderPartitionRuntimeContext` | inferred | 87806 | v0.2.0 |
| `gxt` | `renderPartitionInboxSection` | inferred | 87813 | v0.5.3 |
| `qPe` | `initMetaSessionModule` | inferred | 88380 | v0.8.0 |
| `bxt` | `runCadenceTick` | __export | 88475 | v0.2.0 |
| `BK` | `scanAndSpawnDueJobs` | __export | 88506 | v0.2.0 |
| `vxt` | `fireDueWakeRecords` | inferred | 88594 | v0.8.2 |
| `Sxt` | `createJobScheduler` | __export | 88664 | v0.2.0 |
| `KPe` | `initJobSchedulerModule` | inferred | 88720 | v0.2.0 |
| `kxt` | `isJobOrMetaOutboxRecord` | inferred | 88731 | v0.2.0 |
| `xxt` | `createOutboxDeliveryManager` | __export | 88735 | v0.2.0 |

## 09-memory

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `Kb` | `partitionInboxDir` | __export | 32794 | v0.5.3 |
| `ac` | `partitionInboxDirFromVar` | __export | 32798 | v0.5.6 |
| `zi` | `resolveMemoryDirs` | inferred | 68285 | v0.5.5 |
| `aA` | `bytesToKibCeil` | inferred | 68295 | v0.5.5 |
| `dp` | `scanWikiLinkOccurrences` | inferred | 68299 | v0.5.5 |
| `fp` | `resolveMemoryLinkTargets` | inferred | 68324 | v0.5.5 |
| `Dr` | `compareStringsAscending` | inferred | 68330 | v0.5.5 |
| `jke` | `countDatedStampLines` | inferred | 68334 | v0.5.5 |
| `uA` | `countNewlineChars` | inferred | 68341 | v0.5.5 |
| `rs` | `splitLinesDropTrailingEmpty` | inferred | 68348 | v0.5.5 |
| `Ao` | `recordUnreadableMemoryPath` | inferred | 68363 | v0.7.1 |
| `Fke` | `countUnreadableMemoryPaths` | inferred | 68367 | v0.7.1 |
| `Cn` | `readMemoryFileSyncOrNull` | inferred | 68375 | v0.5.5 |
| `Gc` | `isMemoryPathFile` | inferred | 68383 | v0.5.5 |
| `uy` | `isMemoryPathDirectory` | inferred | 68391 | v0.5.5 |
| `du` | `listMarkdownSlugsSync` | inferred | 68399 | v0.5.5 |
| `lA` | `measureUtf8ByteLength` | inferred | 68411 | v0.5.5 |
| `Uke` | `normalizeSignalKindVersion` | inferred | 68419 | v0.5.6 |
| `is` | `initMemorySignalKindsModule` | inferred | 68423 | v0.5.6 |
| `Xmt` | `parseEffectivenessTrajectory` | inferred | 68442 | v0.5.5 |
| `Qmt` | `parseEffectivenessCounts` | inferred | 68452 | v0.5.5 |
| `eht` | `parseUpdaterGuidanceVerdict` | inferred | 68471 | v0.5.5 |
| `tht` | `classifyTopicNodeFormat` | inferred | 68491 | v0.5.5 |
| `nht` | `classifyTopicNodeType` | inferred | 68499 | v0.5.5 |
| `qke` | `rankEffectivenessTrajectory` | inferred | 68510 | v0.5.5 |
| `rht` | `compareBoardLintTargets` | inferred | 68523 | v0.5.5 |
| `Bke` | `collectBoardLintReport` | inferred | 68574 | v0.5.5 |
| `uht` | `buildBoardLintTarget` | inferred | 68607 | v0.5.5 |
| `lht` | `runBoardLint` | inferred | 68638 | v0.5.5 |
| `Vke` | `initBoardLintModule` | inferred | 68660 | v0.5.5 |
| `_W` | `isSafeMemorySlug` | inferred | 68668 | v0.5.5 |
| `Kc` | `createMemorySlugReader` | inferred | 68672 | v0.5.5 |
| `Zc` | `walkReachableMemory` | inferred | 68687 | v0.5.5 |
| `fht` | `renderEntityConvergeSignalBody` | inferred | 68730 | v0.5.5 |
| `Gke` | `runEntityLint` | inferred | 68738 | v0.5.5 |
| `Kke` | `initEntityLintModule` | inferred | 68778 | v0.5.5 |
| `mht` | `isAllowedNodeSection` | inferred | 68788 | v0.5.5 |
| `ght` | `renderNodeConvergeSignalBody` | inferred | 68803 | v0.5.5 |
| `Zke` | `runNodeLint` | inferred | 68815 | v0.5.5 |
| `cA` | `buildNodeSignalKey` | inferred | 68864 | v0.5.5 |
| `Yke` | `initNodeLintModule` | inferred | 68874 | v0.5.5 |
| `JS` | `initGapSpanModule` | inferred | 69010 | v0.8.4 |
| `GS` | `readPartitionContract` | inferred | 69018 | v0.5.6 |
| `exe` | `isPlainJsonObject` | inferred | 69095 | v0.5.6 |
| `mA` | `getCachedPartitionContract` | inferred | 69109 | v0.5.6 |
| `hA` | `postMemorySignalsToInboxes` | inferred | 69115 | v0.5.6 |
| `gA` | `enforceContractGate` | inferred | 69168 | v0.5.6 |
| `oxe` | `reconcileMemorySignalInboxes` | inferred | 69199 | v0.7.1 |
| `sxe` | `hasAnyMemorySignalConsumer` | inferred | 69242 | v0.5.6 |
| `axe` | `isOrphanWarningDeliverable` | inferred | 69251 | v0.5.6 |
| `IW` | `initMemorySignalDeliveryModule` | inferred | 69254 | v0.5.6 |
| `bA` | `recordUnreadableUnlessMissing` | inferred | 69276 | v0.8.0 |
| `Nht` | `listMemoryFragmentDates` | inferred | 69301 | v0.8.0 |
| `Lht` | `readOrSeedGapHandedDays` | inferred | 69358 | v0.8.0 |
| `lxe` | `appendGapHandedSpan` | inferred | 69400 | v0.8.0 |
| `cxe` | `readGapLintDayEvents` | inferred | 69408 | v0.8.0 |
| `fxe` | `mergeContiguousHourRanges` | inferred | 69449 | v0.5.8 |
| `zht` | `renderScanGapSignalBody` | inferred | 69468 | v0.5.8 |
| `Uht` | `buildScanGapSignal` | inferred | 69474 | v0.8.0 |
| `_A` | `buildGapReadFaultResult` | inferred | 69483 | v0.8.0 |
| `qht` | `runGapLint` | inferred | 69501 | v0.8.0 |
| `yxe` | `deliverScanGapSignal` | inferred | 69537 | v0.8.0 |
| `_xe` | `initGapLintModule` | inferred | 69581 | v0.8.0 |
| `PW` | `readMemoryMaxLinesLimit` | inferred | 69645 | v0.5.3 |
| `Sxe` | `runBroadcastBudgetLint` | inferred | 69655 | v0.8.0 |
| `$W` | `initBroadcastBudgetLintModule` | inferred | 69694 | v0.5.3 |
| `rgt` | `listEventPartitionDates` | inferred | 69707 | v0.8.0 |
| `kxe` | `escapeRegExpSource` | inferred | 69722 | v0.8.0 |
| `ogt` | `scanActivationWindowTouches` | inferred | 69734 | v0.8.0 |
| `sgt` | `renderActivationReportHeader` | inferred | 69811 | v0.8.0 |
| `agt` | `renderBoardTemperatureSection` | inferred | 69816 | v0.8.0 |
| `ugt` | `renderHotOrphansSection` | inferred | 69826 | v0.8.0 |
| `lgt` | `renderActivationReportBody` | inferred | 69833 | v0.8.0 |
| `Rxe` | `runActivationLint` | inferred | 69839 | v0.8.0 |
| `MW` | `initActivationLintModule` | inferred | 69938 | v0.8.0 |
| `$xe` | `readIntuitionWeaverLastFinishedMs` | inferred | 69948 | v0.8.0 |
| `cgt` | `findNewestFragmentMtimeMs` | inferred | 69954 | v0.8.0 |
| `dgt` | `renderFoldGapBody` | inferred | 69984 | v0.8.0 |
| `Cxe` | `runFoldGapLint` | inferred | 69990 | v0.8.0 |
| `Oxe` | `initFoldGapLintModule` | inferred | 70007 | v0.8.0 |
| `hgt` | `extractBoardSlugLinks` | inferred | 70016 | v0.5.3 |
| `_gt` | `formatSlugLinkLocations` | inferred | 70039 | v0.5.3 |
| `Axe` | `runBroadcastLinkLint` | inferred | 70053 | v0.8.0 |
| `Nxe` | `initBroadcastLinkLintModule` | inferred | 70074 | v0.5.3 |
| `Egt` | `findBoardHeadingLines` | inferred | 70081 | v0.8.0 |
| `Dxe` | `runBroadcastFlattenLint` | inferred | 70106 | v0.8.0 |
| `Mxe` | `initBroadcastFlattenLintModule` | inferred | 70127 | v0.8.0 |
| `Tgt` | `computeOrphanTopicNodes` | inferred | 70145 | v0.5.5 |
| `Fxe` | `detectOrphanMemory` | inferred | 70194 | v0.5.5 |
| `zxe` | `buildOrphanNewbornSignals` | inferred | 70217 | v0.5.5 |
| `Uxe` | `forgetMemoryEntry` | inferred | 70226 | v0.5.5 |
| `Pgt` | `resolveGitToplevelSync` | inferred | 70262 | v0.5.5 |
| `$gt` | `renderOrphanIslandsBody` | inferred | 70276 | v0.5.5 |
| `qxe` | `filterOrphanIslands` | inferred | 70290 | v0.5.5 |
| `Bxe` | `buildOrphanIslandsSignal` | inferred | 70294 | v0.5.5 |
| `Cgt` | `computeMemoryLinkIndegree` | inferred | 70303 | v0.5.5 |
| `Ogt` | `listMemorySlugReferrers` | inferred | 70314 | v0.5.5 |
| `jW` | `routeContractDecision` | inferred | 70331 | v0.5.5 |
| `Ngt` | `formatForgetCommitMessage` | inferred | 70343 | v0.5.5 |
| `Vxe` | `initOrphanMemoryModule` | inferred | 70346 | v0.5.5 |
| `FW` | `isTruthyEnvFlag` | inferred | 70363 | v0.5.5 |
| `UW` | `resolveMemoryCheckFlags` | __export | 70368 | v0.5.5 |
| `qW` | `buildMemoryCheckStatus` | __export | 70384 | v0.5.6 |
| `Dgt` | `runMemoryCheckTick` | __export | 70398 | v0.5.5 |
| `zW` | `runMemoryCheckSubStep` | inferred | 70514 | v0.5.5 |
| `va` | `runReadAuditedMemoryCheckStep` | inferred | 70522 | v0.7.1 |
| `Mgt` | `evaluatePredicateOrFalse` | inferred | 70529 | v0.5.6 |
| `BW` | `initMemoryCheckTickModule` | inferred | 70536 | v0.5.6 |
| `kJ` | `runKernelGitCommand` | inferred | 70780 | v0.2.0 |
| `p0e` | `buildKernelGitEnv` | inferred | 70798 | v0.2.0 |
| `m0e` | `buildSafeDirectoryGitArgs` | inferred | 70810 | v0.5.2 |
| `I_t` | `isKernelGitToplevel` | inferred | 70813 | v0.2.0 |
| `h0e` | `ensureKernelGitRepo` | inferred | 70826 | v0.2.0 |
| `T_t` | `mergeKernelGitignoreEntries` | inferred | 70835 | v0.2.0 |
| `g0e` | `initKernelGitModule` | inferred | 70854 | v0.2.0 |
| `DK` | `computeBoardLayerHash` | __export | 84288 | v0.5.10 |

## 10-runtime-host

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `ele` | `resolveRuntimePaths` | __export | 32709 | v0.2.0 |
| `rf` | `SUN_PATH_MAX_BYTES` | __export | 32801 |  |
| `Ai` | `isEffortLevel` | inferred | 32850 | v0.6.0 |
| `zR` | `isAgentRuntime` | inferred, published source (@openduo/protocol@0.8.4 channel.ts) | 32987 | v0.5.0 |
| `sI` | `isKnownRuntimeValue` | inferred | 33131 | v0.7.1 |
| `ev` | `isSupportedRuntime` | inferred | 33135 | v0.8.4 |
| `qU` | `validateKnownRuntimeValue` | inferred | 33139 | v0.8.4 |
| `sf` | `validateRunnableRuntimeValue` | inferred | 33152 | v0.8.4 |
| `So` | `resolveDefaultRuntime` | inferred | 33166 | v0.5.3 |
| `Bu` | `initRuntimeValidationModule` | inferred | 33175 | v0.8.4 |
| `uc` | `attachStreamLineReader` | inferred | 33218 | v0.8.0 |
| `ple` | `parseLogLevelName` | inferred | 33344 | v0.2.0 |
| `eh` | `parseEnvBooleanFlag` | inferred | 33350 | v0.2.0 |
| `PQe` | `resolveLogLevel` | inferred | 33363 | v0.3.3 |
| `$Qe` | `isLogLevelEnabled` | inferred | 33367 | v0.2.0 |
| `CQe` | `formatLogPrefix` | inferred | 33371 | v0.2.0 |
| `af` | `writeLogLine` | inferred | 33375 | v0.2.0 |
| `qe` | `logErrorMessage` | inferred | 33379 | v0.2.0 |
| `Z` | `logWarnMessage` | inferred | 33383 | v0.2.0 |
| `ie` | `logInfoMessage` | inferred | 33387 | v0.2.0 |
| `Re` | `logDebugMessage` | inferred | 33391 | v0.2.0 |
| `mle` | `logTraceMessage` | inferred | 33395 | v0.3.6 |
| `OQe` | `isSessionLifecycleLoggingEnabled` | inferred | 33399 | v0.2.0 |
| `ut` | `logSessionLifecycleMessage` | inferred | 33403 | v0.2.0 |
| `St` | `logAlwaysAtLevel` | inferred | 33407 | v0.2.0 |
| `pt` | `initLogLevelModule` | inferred | 33412 | v0.2.0 |
| `uet` | `appendTelemetryRecord` | inferred | 34252 | v0.3.0 |
| `cet` | `isTelemetryEnabled` | inferred | 34257 | v0.4.5 |
| `ko` | `logLatencyStageTelemetry` | inferred | 34265 | v0.2.0 |
| `Is` | `recordTelemetryMetric` | inferred | 34273 | v0.3.0 |
| `eo` | `formatYamlErrorMessage` | inferred | 36431 | v0.7.0 |
| `wv` | `normalizePromptMode` | inferred | 36477 | v0.2.0 |
| `Sv` | `parseClaudeFrontmatterBlock` | inferred | 36678 | v0.5.10 |
| `hh` | `listFrontmatterKeyAliases` | inferred | 36792 | v0.5.10 |
| `Eq` | `parseSdkConfigFrontmatter` | inferred | 36796 | v0.2.0 |
| `Frt` | `parseChannelRuntimeField` | inferred | 36810 | v0.8.4 |
| `Ga` | `resolveLayeredChannelRuntime` | inferred | 36819 | v0.8.4 |
| `jI` | `parseChannelConfigFields` | inferred | 36856 | v0.5.10 |
| `qr` | `initChannelConfigFrontmatterModule` | inferred | 36887 | v0.5.10 |
| `yi` | `loadGlobalRuntimeConfig` | inferred | 38134 | v0.7.0 |
| `Qa` | `loadChannelKindConfig` | inferred | 38162 | v0.7.0 |
| `eu` | `initChannelConfigLoaderModule` | inferred | 38178 | v0.7.0 |
| `amt` | `buildEffectiveRuntimeFields` | inferred | 67350 | v0.8.4 |
| `ZO` | `foldConfigLayersByKey` | inferred | 67369 | v0.7.0 |
| `kSe` | `mergeRuntimeModelLayers` | inferred | 67398 | v0.8.1 |
| `xSe` | `mergeRuntimeEffortLayers` | inferred | 67408 | v0.8.1 |
| `jS` | `readRuntimeModelSetting` | inferred | 67418 | v0.8.1 |
| `LS` | `readRuntimeEffortSetting` | inferred | 67422 | v0.8.1 |
| `uu` | `mergeGlobalModelConfigLayers` | inferred | 67436 | v0.7.0 |
| `U6` | `overlayConfigEntriesByKey` | inferred | 67472 | v0.7.0 |
| `RSe` | `appendPiConfigIssues` | inferred | 67516 | v0.8.0 |
| `ISe` | `buildEffectiveChannelConfig` | inferred | 67520 | v0.2.0 |
| `lu` | `resolveEffectiveChannelConfig` | inferred | 67615 | v0.2.0 |
| `FS` | `isBusinessSourceKind` | inferred | 67630 | v0.7.0 |
| `B6` | `resolveEffectiveChannelConfigForEvent` | inferred | 67643 | v0.2.0 |
| `cu` | `resolveChannelConfigBySession` | inferred | 67660 | v0.5.10 |
| `SA` | `parseDotEnv` | __export | 70580 | v0.3.3 |
| `hl` | `hostDotEnvPath` | __export | 70595 | v0.4.3 |
| `zgt` | `isHostModelEnvKey` | inferred | 70611 | v0.4.3 |
| `Yxe` | `removeHostModelEnvLines` | inferred | 70615 | v0.4.3 |
| `Xxe` | `removeDotEnvKeyLines` | inferred | 70622 | v0.5.1 |
| `kA` | `writeHostDotEnvLines` | inferred | 70634 | v0.4.3 |
| `WW` | `clearHostModelEnvVars` | __export | 70658 | v0.4.3 |
| `Qxe` | `applyHostModelEnvVars` | __export | 70662 | v0.4.3 |
| `eEe` | `writeHostModelEnvConfig` | __export | 70665 | v0.4.3 |
| `nEe` | `clearHostModelEnvConfig` | __export | 70690 | v0.4.3 |
| `qgt` | `readHostDaemonToken` | __export | 70701 | v0.7.0 |
| `Bgt` | `writeHostDaemonToken` | __export | 70713 | v0.7.0 |
| `JW` | `readHostDotEnvFile` | __export | 70724 | v0.4.3 |
| `rEe` | `loadHostDotEnv` | __export | 70733 | v0.4.3 |
| `Vgt` | `loadDaemonHostDotEnv` | __export | 70746 | v0.8.10 |
| `HW` | `HOST_MODEL_ENV_KEYS` | __export | 70751 |  |
| `qs` | `pathExistsAsync` | inferred | 70759 | v0.2.0 |
| `H_t` | `isDirEmptyOrMissing` | inferred | 71292 | v0.2.0 |
| `TJ` | `copyDirTreeOverwrite` | inferred | 71300 | v0.2.0 |
| `PJ` | `copyDirTreeMissingOnly` | inferred | 71311 | v0.2.0 |
| `J_t` | `refreshBootstrapDuoduoMdFiles` | inferred | 71322 | v0.2.0 |
| `G_t` | `copyBootstrapIntoKernel` | inferred | 71337 | v0.2.0 |
| `K_t` | `initializeRuntime` | __export | 71375 | v0.2.0 |
| `N0e` | `initRuntimeInitializationModule` | inferred | 71408 | v0.2.0 |
| `QJ` | `encodePiWorkerFrame` | inferred | 74529 | v0.8.0 |
| `ik` | `resolvePiWorkerCommand` | inferred | 74598 | v0.8.0 |
| `dvt` | `buildPiSystemPromptSpec` | inferred | 74610 | v0.8.0 |
| `JA` | `createPiWorkerAdapter` | inferred | 74635 | v0.8.0 |
| `XRe` | `parsePiToolResultDetails` | inferred | 75216 | v0.8.0 |
| `QRe` | `handlePiToolEndObservation` | inferred | 75222 | v0.8.0 |
| `J6` | `CHANNEL_CONFIG_KEY_TYPES` | inferred | 89967 |  |
| `pmt` | `validateConfigValue` | inferred | 90005 | v0.5.10 |
| `tke` | `writeInstanceModelAlias` | inferred | 90500 |  |
| `Hgt` | `isClaudeAuthSource` | inferred | 91323 | v0.4.3 |
| `KW` | `readClaudeAuthSourceEnv` | inferred | 91327 | v0.4.3 |
| `Yn` | `resolveEnvConfigEntry` | inferred | 93268 | v0.3.3 |
| `Axt` | `buildSdkConfigReport` | inferred | 93299 | v0.3.3 |
| `Nxt` | `buildSystemConfigReport` | inferred | 93317 | v0.3.3 |
| `a$e` | `formatLayerModelAliases` | inferred | 94376 | v0.7.0 |
| `GK` | `formatModelConfigIssues` | inferred | 94399 | v0.7.0 |
| `Hy` | `appendConfigChangedEvent` | inferred | 94614 | v0.5.10 |

## 11-runtime-grok

| minified | 还原名 | 来源 | pretty 行 | 首见版本 |
|---|---|---|---|---|
| `x6` | `isGrokAvailable` | __export | 64883 | v0.7.1 |
| `Tft` | `grokUnavailableReason` | __export | 64887 | v0.7.1 |
| `Pft` | `primeGrokAvailability` | __export | 64890 | v0.7.1 |
| `$ft` | `__setGrokAvailabilityForTests` | __export | 64895 | v0.7.1 |
| `Vc` | `checkGrokAvailability` | __export | 64898 | v0.7.1 |
| `bS` | `grokAcpExtMethod` | __export | 64919 | v0.7.1 |
| `Li` | `coerceToPlainObject` | inferred | 64928 | v0.7.1 |
| `$we` | `collectGrokToolCallNames` | inferred | 64971 | v0.7.1 |
| `Mft` | `isGrokSkipToolCall` | inferred | 64980 | v0.7.1 |
| `jft` | `mapGrokUsageToDrainUsage` | inferred | 64984 | v0.7.1 |
| `vS` | `createGrokAcpAdapter` | __export | 65043 | v0.7.1 |
| `Rwe` | `GROK_ACP_COMPACT` | __export | 65601 |  |
| `xwe` | `GROK_ACP_EXT_PREFIX` | __export | 65601 |  |
| `Ewe` | `GROK_ACP_SDK_CALL` | __export | 65601 |  |
| `kwe` | `GROK_AGENT_PROFILE` | __export | 65601 |  |
| `Swe` | `GROK_DISALLOWED_TOOLS` | __export | 65601 |  |
| `Iwe` | `GROK_MCP_SDK_META` | __export | 65601 |  |
| `Twe` | `GROK_MCP_SERVERS_META` | __export | 65601 |  |
| `Pwe` | `GROK_MCP_SERVER_NAME` | __export | 65601 |  |
| `ey` | `initGrokAcpRuntimeModule` | inferred | 65601 | v0.7.1 |
