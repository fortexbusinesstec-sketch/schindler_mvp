# Schindler Field (iOS)

Native SwiftUI app (iOS 17+) for Schindler technicians: offline-first work orders against `/api/mobile/v1`.

## Requirements

- Xcode 26+ / Swift 6.2
- iOS 17 simulator or device
- Backend from this monorepo with mobile migrations applied and technician passwords hashed
- Never embed `TURSO_TOKEN`, R2 keys, or server secrets in the app

## Open in Xcode

```bash
open ios/SchindlerField/SchindlerField.xcodeproj
```

Scheme environment (Debug):

```text
API_BASE_URL=http://127.0.0.1:3000
```

For a physical device, use your Mac’s LAN IP (and HTTPS/ATS exceptions only for local debug).

## Run unit tests

```bash
xcodebuild test \
  -project ios/SchindlerField/SchindlerField.xcodeproj \
  -scheme SchindlerField \
  -destination 'platform=iOS Simulator,name=iPhone 16'
```

## Architecture (short)

| Layer | Role |
|-------|------|
| UI | SwiftUI reads SwiftData only (Hoy / Calendario / Perfil + detalle OT) |
| Auth | Login + Keychain tokens; refresh before sync |
| Sync | `syncAll()` = pending uploads → mutation drain → incremental pull |
| Execution | Local validation before enqueue; stable `mutation_id` |
| Evidence | prepare → PUT → confirm; delete local file only after confirm |

## MVP acceptance checklist (spec §13)

Reproduce against a development backend (not production Turso until confirmed):

1. **Login** with a development technician account.
2. **Pull** an assigned work order with tasks (`template_version` present).
3. **Airplane mode:** start OT (GPS or justification), answer tasks, add photo if required, materials, signature, finalize; force-quit and reopen → local data intact (`Completada · pendiente de envío`).
4. **Online again:** sync (pull-to-refresh, Reintentar, or reconnect) → exactly **one** complete execution on the server (verify via pull or admin).
5. **Conflict:** simulate reassignment/cancel while offline → after sync, UI shows *“Tu trabajo se conservó para revisión administrativa”* without discarding the local draft.

## TestFlight checklist (no secrets)

- [ ] Apple Developer team + bundle id configured
- [ ] Release `API_BASE_URL` points to HTTPS production/staging API
- [ ] Archive → Upload → TestFlight internal group
- [ ] Smoke: login, pull one OT, offline complete, sync once
- [ ] Confirm Keychain/session survives kill; tokens never logged

## Spec & plan

- Design: `docs/superpowers/specs/2026-07-20-schindler-field-ios-design.md`
- Plan: `docs/superpowers/plans/2026-07-20-schindler-field-ios.md`
- Status: `docs/implementation-status.md`
