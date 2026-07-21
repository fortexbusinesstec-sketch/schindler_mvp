# Task 11 Report — Orquestación sync + conflictos

**Commit:** `feat(ios): orchestrate offline sync and conflict messaging`  
**Tests:** 40/40 passed (`xcodebuild test`, iPhone 16 simulator)

## Delivered

| Requirement | Implementation |
|-------------|----------------|
| `syncAll()` = uploads → drain → pull | `SyncEngine.syncAll()` → `UploadPipeline.flushPendingUploads()` → `MutationQueue.drain()` → `pullNow()` |
| Triggers | Login / foreground / pull-to-refresh / Reintentar → `AppModel.refreshQuietly` → `syncAll`; reconnect via `NetworkReconnectMonitor` (NWPathMonitor) |
| Conflict UI | `OrderPresentation.needsAdministrativeReview` + detail banner: “Tu trabajo se conservó para revisión administrativa” |
| Backoff | `SyncBackoffPolicy` + injectable sleeper; transport errors retry with exponential delay |
| Queue safety | Mutations reset `inFlight`→`failed` on push transport error; never deleted without ack; local upload files kept until confirm |

## Tests added/extended

- `syncAllDrainsMutationsThenPullsSingleExecution` (airplane enqueue → online sync → single push)
- `syncAllUsesExponentialBackoffOnTransportThenSucceeds`
- `syncAllSetsConflictNoticeForPendingReview`
- `syncAllPreservesQueueOnConflictResult`
