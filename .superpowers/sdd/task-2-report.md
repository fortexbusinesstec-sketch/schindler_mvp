# Task 2 Report — DTOs Codable y cliente HTTP

**Status:** DONE  
**Branch:** `cursor/schindler-field-ios`  
**Worktree:** `/Users/estebanmacbook/Document/Code/Vite/schindler_mvp/.worktrees/schindler-field-ios`  
**Date:** 2026-07-20

## Summary

Added mobile API Codable DTOs aligned with backend pull/auth/upload contracts (`template_version`, responses/materials/attachments), `APIError` status mapping, and a URLSession-based `APIClient` with Bearer auth. Swift Testing decoding/encoding suite is green (4/4).

## What was created

| Path | Role |
|------|------|
| `ios/SchindlerField/SchindlerField/Core/Network/MobileDTO.swift` | `MobileDTO.*` + `JSONValue` + `JSONDecoder/Encoder.mobile` (snake_case) |
| `ios/SchindlerField/SchindlerField/Core/Network/APIError.swift` | `unauthorized` / `forbidden` / `invalidRequest` / http / decoding / transport |
| `ios/SchindlerField/SchindlerField/Core/Network/APIClient.swift` | `request(_:…authenticated:)` via injected `URLSession` + token provider |
| `ios/SchindlerField/SchindlerFieldTests/MobileDTODecodingTests.swift` | AuthTokens, PullResponse, MutationResult, PreparedUpload, Mutation encode |
| `.superpowers/sdd/task-2-brief.md` | Extracted Task 2 brief |

## Approach notes

- Mirrored `MobilePullWorkOrderPayload` (tasks + `template_version` + responses/materials/attachments) and auth/upload/mutation shapes from backend.
- Used `convertFromSnakeCase` / `convertToSnakeCase` via `JSONDecoder.mobile` / `JSONEncoder.mobile` (matches plan tests).
- `APIClient` validates HTTP status before decode; parses `{ error: { code, message } }` for mapped errors.
- Synced-folder target: new Swift files auto-included; no `.pbxproj` hand edits; no xcodegen regenerate needed.

## Verification

```bash
xcodebuild test \
  -project ios/SchindlerField/SchindlerField.xcodeproj \
  -scheme SchindlerField \
  -destination 'platform=iOS Simulator,name=iPhone 16' \
  -only-testing:SchindlerFieldTests/MobileDTODecodingTests
# ** TEST SUCCEEDED ** (exit 0)
# MobileDTODecodingTests: 4 tests passed
```

## Commit

- `feat(ios): add mobile API DTOs and HTTP client`

## Out of scope (honored)

- Did **not** start Task 3 (Keychain / AuthService).
- Did **not** push.

## Concerns

1. XCTest “Selected tests” filter reports 0 XCTest cases while Swift Testing still runs the suite; gate on `** TEST SUCCEEDED **` / Swift Testing summary.
2. `MobileDTO.Task` nests under `MobileDTO` to avoid clashing with Swift concurrency `Task`; call sites should qualify as `MobileDTO.Task` when ambiguous.
3. Parent agent shell in this session was flaky; verification ran successfully via a dedicated shell worker.
