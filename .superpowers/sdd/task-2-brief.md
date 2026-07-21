# Task 2: DTOs Codable y cliente HTTP

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Core/Network/MobileDTO.swift`
- Create: `ios/SchindlerField/SchindlerField/Core/Network/APIError.swift`
- Create: `ios/SchindlerField/SchindlerField/Core/Network/APIClient.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/MobileDTODecodingTests.swift`

**Interfaces:**
- Produces: `MobileDTO.*`, `APIClient.request(_:authenticated:)`, `APIError`.
- Consumes: JSON snake_case del backend.

**Align with backend (Task 0):**
- Tasks include `template_version`
- `PullResponse` / work orders include `responses`, `materials`, `attachments`
- Shapes: `AuthTokens`, `Mutation`, `MutationResult`, `PreparedUpload`

**Steps:**
1. Red: `MobileDTODecodingTests` — `decodesAuthTokens`, `decodesPullPayload` (assert `templateVersion == 1`).
2. Confirm FAIL (types missing).
3. Implement `MobileDTO` (camelCase + snake_case via `JSONDecoder.mobile`), `APIError`, `APIClient`:
   - Bearer on authenticated routes
   - Decode `{ error: { code, message } }`
   - Map 401→`.unauthorized`, 403→`.forbidden`, 400→`.invalidRequest`
4. Green via `xcodebuild test … -only-testing:SchindlerFieldTests/MobileDTODecodingTests`
5. Commit: `feat(ios): add mobile API DTOs and HTTP client`

**Constraints:** Do not hand-edit `.pbxproj` (synced folders). Do not start Task 3. Do not push.
