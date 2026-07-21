# Schindler Field iOS Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir la app nativa Schindler Field (SwiftUI, iOS 17+) offline-first que autentica técnicos, descarga OTs asignadas, ejecuta tareas/fotos/repuestos/firma/GPS y sincroniza de forma idempotente contra `/api/mobile/v1`.

**Architecture:** La UI lee solo SwiftData. `Core` provee red (URLSession), Keychain y configuración. `Auth` renueva tokens. `Sync` hace pull incremental, cola de mutaciones y uploads prepare→PUT→confirm. `Execution` valida reglas locales antes de encolar. El backend Next.js ya existe; este plan solo añade un parche mínimo de contrato (`template_version` + GPS con justificación) y el cliente iOS en `ios/SchindlerField/`.

**Tech Stack:** Swift 6.2, SwiftUI, SwiftData, Swift Testing, URLSession, Keychain Services, PhotosUI/AVFoundation, CoreLocation, Xcode 26 folder-synchronized targets. Skills de apoyo: `swiftui-expert-skill`, `swiftui-pro`, `swiftdata-pro`, `swift-testing-pro`, `xcode-project-setup`, `ios-networking`, `ios-accessibility`.

## Global Constraints

- Spec aprobada: `docs/superpowers/specs/2026-07-20-schindler-field-ios-design.md`.
- Backend contrato: `lib/mobile/contracts.ts`, `lib/mobile/sync/*`, `lib/mobile/uploads/upload-service.ts`.
- Mínimo iOS 17; sin dependencias SPM de terceros salvo aprobación explícita.
- Nunca embeber `TURSO_TOKEN`, claves R2 ni secretos de servidor en la app.
- Tokens solo en Keychain; no en UserDefaults ni logs.
- Mutaciones locales usan `mutation_id` UUID v4 y se reenvían sin regenerar id.
- Orden de push: START → respuestas/materiales → REGISTER_ATTACHMENT → SAVE_SIGNATURE → COMPLETE.
- Fotos/firmas: escribir a Application Support → prepare → PUT → confirm → encolar mutación; borrar archivo local solo tras confirmación + `applied`/`duplicate`.
- Tipos de imagen: `image/jpeg`, `image/heic`, `image/png`; máx 15 MiB.
- Access token ~15 min; refresh ~30 días; URL de upload 10 min.
- Máximo 100 mutaciones por lote push.
- UI: modo claro, rojo Schindler `#DC0000`, tab bar con 3 destinos (Hoy, Calendario, Perfil), targets ≥44 pt, Dynamic Type.
- TDD: prueba roja → implementación mínima → verde → commit por tarea.
- `xcode-project-setup`: no editar `.pbxproj` a mano para añadir fuentes; usar carpetas sincronizadas. No Ruby/`xcodeproj`.
- Antes de tocar Turso desde iOS smoke tests, confirmar entorno de desarrollo (igual que plan backend).

## División del programa

Este es el plan 2 de 3.

1. `2026-07-20-schindler-mobile-backend.md` — backend (completo).
2. `2026-07-20-schindler-field-ios.md` — este plan.
3. `2026-07-20-schindler-admin-mobile-operations.md` — admin plantillas/conflictos/informe.

## File map (cliente)

```
ios/SchindlerField/
  project.yml                          # XcodeGen (opcional) o settings documentados
  SchindlerField.xcodeproj/            # generado; fuentes vía folder sync
  SchindlerField/
    App/SchindlerFieldApp.swift
    App/AppModel.swift
    Core/Config/AppConfig.swift
    Core/Keychain/KeychainStore.swift
    Core/Network/APIClient.swift
    Core/Network/APIError.swift
    Core/Network/MobileDTO.swift
    Auth/AuthService.swift
    Auth/LoginView.swift
    Models/LocalModels.swift           # SwiftData @Model
    Orders/OrdersRepository.swift
    Orders/TodayView.swift
    Orders/CalendarView.swift
    Orders/WorkOrderDetailView.swift
    Execution/ExecutionValidator.swift
    Execution/ExecutionStore.swift
    Execution/TaskFormView.swift
    Materials/MaterialsEditor.swift
    Evidence/PhotoCaptureService.swift
    Evidence/SignaturePadView.swift
    Evidence/FileStore.swift
    Location/LocationService.swift
    Sync/SyncEngine.swift
    Sync/MutationQueue.swift
    Sync/UploadPipeline.swift
    Profile/ProfileView.swift
    Design/Theme.swift
  SchindlerFieldTests/
    AuthServiceTests.swift
    ExecutionValidatorTests.swift
    MutationQueueTests.swift
    SyncEngineTests.swift
    OrdersRepositoryTests.swift
    MobileDTODecodingTests.swift
```

---

### Task 0: Alinear contrato backend faltante (prerrequisito)

**Files:**
- Modify: `lib/mobile/contracts.ts`
- Modify: `lib/mobile/sync/pull-service.ts`
- Modify: `lib/mobile/sync/mutation-handlers.ts`
- Modify: `tests/mobile/pull-service.test.ts` (o fixture existente)
- Modify: `tests/mobile/push-service.test.ts`
- Test: ampliar casos en esos archivos

**Interfaces:**
- Produces: `tasks[].template_version: number` en pull; `START_ORDER` acepta GPS **o** `location_justification`.
- Consumes: esquema `work_order_tasks.template_version` ya migrado.

- [ ] **Step 1: Escribir prueba roja de pull**

Añadir assertion:

```ts
expect(order.tasks[0]).toMatchObject({ id: 'task-1', template_version: 1 })
```

Y caso START sin GPS:

```ts
expect(parseMutationPayload({
  mutation_id: '00000000-0000-4000-8000-000000000099',
  work_order_id: 'order-1',
  base_revision: 1,
  type: 'START_ORDER',
  occurred_at: '2026-07-20T12:00:00.000Z',
  payload: { location_justification: 'GPS denegado por el cliente' },
}).value).toEqual({ location_justification: 'GPS denegado por el cliente' })
```

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/pull-service.test.ts tests/mobile/push-service.test.ts`

Expected: FAIL porque `template_version` no se serializa / payload GPS-only.

- [ ] **Step 3: Implementar**

En `contracts.ts` añadir `template_version: number` a cada task.

En `pull-service.ts` SELECT e incluir `template_version` desde `work_order_tasks`.

En `mutation-handlers.ts` cambiar `StartOrderPayload` a:

```ts
type StartOrderPayload =
  | { latitude: number; longitude: number; accuracy_meters?: number; location_justification?: string }
  | { location_justification: string }
```

Validar: o bien coords finitas válidas, o bien `location_justification` no vacío. Persistir el objeto completo en `geolocation` JSON como hoy.

- [ ] **Step 4: Verificar**

```bash
npm test -- tests/mobile/pull-service.test.ts tests/mobile/push-service.test.ts tests/mobile/backend-flow.test.ts
npx tsc --noEmit
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add lib/mobile/contracts.ts lib/mobile/sync/pull-service.ts lib/mobile/sync/mutation-handlers.ts tests/mobile
git commit -m "fix: expose task template_version and GPS justification for iOS"
```

---

### Task 1: Proyecto Xcode y shell de app

**Files:**
- Create: `ios/SchindlerField/SchindlerField/App/SchindlerFieldApp.swift`
- Create: `ios/SchindlerField/SchindlerField/Design/Theme.swift`
- Create: `ios/SchindlerField/SchindlerField/Core/Config/AppConfig.swift`
- Create: `ios/SchindlerField/project.yml` (si se usa XcodeGen) **o** documentar creación manual en README iOS
- Modify: `.gitignore` (DerivedData, `xcuserdata`, `*.xcuserstate`)
- Test: build smoke vía `xcodebuild`

**Interfaces:**
- Produces: target `SchindlerField` iOS 17+, test target `SchindlerFieldTests`, `AppConfig.apiBaseURL`.
- Consumes: toolchain local Xcode/Swift.

- [ ] **Step 1: Verificar toolchain**

```bash
swift --version
xcodebuild -version
```

Expected: Swift ≥ 6.x, Xcode disponible. Si falta, detenerse.

- [ ] **Step 2: Crear estructura**

Crear carpetas bajo `ios/SchindlerField/SchindlerField/{App,Core,Auth,Models,Orders,Execution,Materials,Evidence,Location,Sync,Profile,Design}` y `SchindlerFieldTests/`.

`Theme.swift`:

```swift
import SwiftUI

enum SchindlerTheme {
  static let brandRed = Color(red: 220/255, green: 0, blue: 0)
  static let canvas = Color(red: 0.96, green: 0.96, blue: 0.97)
  static let card = Color.white
  static let minTap: CGFloat = 44
}
```

`AppConfig.swift`:

```swift
import Foundation

struct AppConfig: Sendable {
  var apiBaseURL: URL
  static var current: AppConfig {
    // Debug: Scheme env API_BASE_URL or localhost; Release: production HTTPS host
    if let raw = ProcessInfo.processInfo.environment["API_BASE_URL"], let url = URL(string: raw) {
      return AppConfig(apiBaseURL: url)
    }
    return AppConfig(apiBaseURL: URL(string: "http://127.0.0.1:3000")!)
  }
}
```

`SchindlerFieldApp.swift`: placeholder `WindowGroup { Text("Schindler Field") }`.

- [ ] **Step 3: Generar/abrir proyecto**

Preferir Xcode 16+ **folder-synchronized** root group apuntando a `SchindlerField/`. No editar `.pbxproj` para cada archivo nuevo.

Info.plist keys mínimos:

- `NSCameraUsageDescription`
- `NSPhotoLibraryUsageDescription` (si hace falta picker)
- `NSLocationWhenInUseUsageDescription`
- `UIBackgroundModes` opcional `fetch` (más adelante)
- ATS: permitir localhost solo en Debug.

- [ ] **Step 4: Smoke build**

```bash
xcodebuild -project ios/SchindlerField/SchindlerField.xcodeproj -scheme SchindlerField -destination 'platform=iOS Simulator,name=iPhone 16' -quiet build
```

Expected: BUILD SUCCEEDED.

- [ ] **Step 5: Commit**

```bash
git add ios .gitignore
git commit -m "chore: scaffold Schindler Field iOS project"
```

---

### Task 2: DTOs Codable y cliente HTTP

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Core/Network/MobileDTO.swift`
- Create: `ios/SchindlerField/SchindlerField/Core/Network/APIError.swift`
- Create: `ios/SchindlerField/SchindlerField/Core/Network/APIClient.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/MobileDTODecodingTests.swift`

**Interfaces:**
- Produces: `MobileDTO.*`, `APIClient.request(_:authenticated:)`, `APIError`.
- Consumes: JSON snake_case del backend.

- [ ] **Step 1: Prueba roja de decoding**

```swift
import Testing
import Foundation
@testable import SchindlerField

@Test func decodesAuthTokens() throws {
  let json = """
  {"access_token":"a","refresh_token":"r","access_expires_at":"2026-07-20T12:15:00.000Z","refresh_expires_at":"2026-08-19T12:00:00.000Z","technician":{"id":"t1","full_name":"Ada","email":"ada@example.test"}}
  """.data(using: .utf8)!
  let tokens = try JSONDecoder.mobile.decode(MobileDTO.AuthTokens.self, from: json)
  #expect(tokens.technician.email == "ada@example.test")
}

@Test func decodesPullPayload() throws {
  let json = """
  {"cursor":3,"server_time":"2026-07-20T12:00:00.000Z","work_orders":[{"id":"o1","server_revision":1,"status":"assigned","review_status":"none","work_order_type":"CORRECTIVE","visit_date_time":null,"client":{"id":"c","name":"C"},"cost_center":{"id":"cc","name":"CC","address":"Addr"},"equipment":{"id":"e","code":"E1","type":null},"component":null,"action_type":null,"tasks":[{"id":"task","title":"T","response_type":"TEXT","required":true,"options":[],"requires_photo":false,"photo_category":null,"order_index":0,"template_version":1}],"responses":[],"materials":[],"attachments":[]}],"deleted_work_order_ids":[]}
  """.data(using: .utf8)!
  let pull = try JSONDecoder.mobile.decode(MobileDTO.PullResponse.self, from: json)
  #expect(pull.work_orders[0].tasks[0].templateVersion == 1)
}
```

- [ ] **Step 2: Confirmar fallo**

Run tests en el scheme `SchindlerFieldTests`. Expected: FAIL (tipos inexistentes).

- [ ] **Step 3: Implementar DTOs y APIClient**

Definir (nombres Swift camelCase con `CodingKeys` snake_case):

```swift
enum MobileDTO {
  struct AuthTokens: Codable, Sendable {
    var accessToken: String
    var refreshToken: String
    var accessExpiresAt: String
    var refreshExpiresAt: String
    var technician: Technician
  }
  struct Technician: Codable, Sendable { var id: String; var fullName: String; var email: String }
  struct PullResponse: Codable, Sendable {
    var cursor: Int
    var serverTime: String
    var workOrders: [WorkOrder]
    var deletedWorkOrderIds: [String]
  }
  struct WorkOrder: Codable, Sendable { /* mirror MobilePullWorkOrderPayload */ }
  struct Mutation: Codable, Sendable {
    var mutationId: String
    var workOrderId: String
    var baseRevision: Int
    var type: String
    var occurredAt: String
    var payload: [String: JSONValue]
  }
  struct MutationResult: Codable, Sendable {
    var mutationId: String
    var status: String
    var serverRevision: Int
    var message: String?
  }
  struct PreparedUpload: Codable, Sendable {
    var uploadId: String
    var method: String
    var uploadUrl: URL
    var requiredHeaders: [String: String]
    var expiresAt: String
  }
}
```

`APIClient`:

- `Authorization: Bearer <access>` en rutas autenticadas
- Decode `{ error: { code, message } }`
- Mapeo 401→`.unauthorized`, 403→`.forbidden`, 400→`.invalidRequest`

- [ ] **Step 4: Verificar y commit**

```bash
xcodebuild test -project ios/SchindlerField/SchindlerField.xcodeproj -scheme SchindlerField -destination 'platform=iOS Simulator,name=iPhone 16' -only-testing:SchindlerFieldTests/MobileDTODecodingTests
```

```bash
git add ios/SchindlerField
git commit -m "feat(ios): add mobile API DTOs and HTTP client"
```

---

### Task 3: Keychain y AuthService

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Core/Keychain/KeychainStore.swift`
- Create: `ios/SchindlerField/SchindlerField/Auth/AuthService.swift`
- Create: `ios/SchindlerField/SchindlerField/Auth/LoginView.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/AuthServiceTests.swift`

**Interfaces:**
- Produces: `AuthService.login`, `refreshIfNeeded`, `logout`, `currentSession`.
- Consumes: `POST /api/mobile/v1/auth/{login,refresh,logout}`, Keychain.

- [ ] **Step 1: Pruebas rojas**

```swift
@Test func loginStoresTokensInKeychain() async throws {
  let http = FakeAPIClient()
  http.stubLogin(MobileDTO.AuthTokens(/* ... */))
  let keychain = InMemoryKeychain()
  let auth = AuthService(client: http, keychain: keychain, config: .current)
  try await auth.login(email: "ada@example.test", password: "secret", deviceId: "iphone-sim")
  #expect(keychain.accessToken != nil)
  #expect(keychain.refreshToken != nil)
  #expect(!keychain.accessToken!.isEmpty)
}

@Test func expiredAccessTriggersRefresh() async throws {
  // arrange near-expired access; expect refresh endpoint called once then retry
}
```

- [ ] **Step 2: Confirmar fallo / implementar**

Login body: `{ "email", "password", "device_id" }` (email lowercased trim en cliente).

Persistir access+refresh+expiraciones+technician id/name/email.

`refreshIfNeeded`: si access expira en <60s, `POST /auth/refresh` con `{ "refresh_token" }`, rotar ambos tokens.

`logout`: `POST /auth/logout` con Bearer; borrar Keychain; **no** borrar SwiftData borradores.

LoginView: correo, contraseña, CTA rojo, errores sin filtrar existencia de email.

- [ ] **Step 3: Verificar y commit**

```bash
git add ios/SchindlerField
git commit -m "feat(ios): add Keychain-backed technician authentication"
```

---

### Task 4: Modelos SwiftData y repositorio de OTs

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Models/LocalModels.swift`
- Create: `ios/SchindlerField/SchindlerField/Orders/OrdersRepository.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/OrdersRepositoryTests.swift`

**Interfaces:**
- Produces: `@Model` entities + `OrdersRepository.upsert(from: MobileDTO.PullResponse)` / `delete`.
- Consumes: DTOs de Task 2.

- [ ] **Step 1: Prueba roja in-memory**

```swift
@Test func upsertPullInsertsWorkOrderAndTasks() throws {
  let container = try ModelContainer(for: LocalWorkOrder.self, LocalTask.self, /*...*/, configurations: ModelConfiguration(isStoredInMemoryOnly: true))
  let repo = OrdersRepository(context: ModelContext(container))
  try repo.apply(pullFixture())
  #expect(try repo.activeOrders().count == 1)
  #expect(try repo.order(id: "o1")?.tasks.count == 1)
}
```

- [ ] **Step 2: Modelos**

Entidades mínimas:

- `LocalWorkOrder`: id, serverRevision, status, reviewStatus, type, visitDateTime, client/costCenter/equipment JSON o campos, component, actionType, localExecutionStatus (`downloaded|inProgress|completedPendingSync|synced|conflict`), pendingCount
- `LocalTask`: id, workOrderId, title, responseType, required, optionsJSON, requiresPhoto, photoCategory, orderIndex, templateVersion
- `LocalResponse`, `LocalMaterial`, `LocalAttachmentMeta`
- `LocalPendingMutation`: mutationId, workOrderId, baseRevision, type, occurredAt, payloadJSON, state (`queued|inFlight|acked|failed`), sortIndex
- `LocalUpload`: uploadId, workOrderId, taskId, kind, localFilePath, contentType, fileSize, checksum, remoteAttachmentId, state
- `LocalSyncState`: singleton cursor, lastSyncAt, lastError

Relaciones con `deleteRule: .cascade` donde corresponda (`swiftdata-pro`).

- [ ] **Step 3: apply pull**

- Upsert OTs por id
- Reemplazar hijos tasks/responses/materials/attachments confirmados del servidor
- Borrar locales en `deleted_work_order_ids` solo si no hay mutaciones pendientes locales (si hay pendientes → marcar `conflict` visible)
- Actualizar cursor

- [ ] **Step 4: Verificar y commit**

```bash
git commit -m "feat(ios): add SwiftData models and orders repository"
```

---

### Task 5: Motor de sync pull

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Sync/SyncEngine.swift`
- Modify: `App/AppModel.swift` (hooks foreground)
- Test: `ios/SchindlerField/SchindlerFieldTests/SyncEngineTests.swift`

**Interfaces:**
- Produces: `SyncEngine.pullNow()`, triggers on login/foreground/manual refresh.
- Consumes: Auth + OrdersRepository + `GET /api/mobile/v1/sync/pull?cursor=`

- [ ] **Step 1: Prueba roja**

Fake client devuelve pull cursor 0→5; expect repo cursor 5 y 1 OT.

- [ ] **Step 2: Implementar**

- Leer cursor local (default 0)
- Autenticar; ante 401 refrescar una vez y reintentar
- Aplicar respuesta en una transacción SwiftData
- Exponer `lastSyncAt` y banner offline si falla red

- [ ] **Step 3: Verificar y commit**

```bash
git commit -m "feat(ios): add authorized incremental pull sync"
```

---

### Task 6: Validador de ejecución y cola de mutaciones

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Execution/ExecutionValidator.swift`
- Create: `ios/SchindlerField/SchindlerField/Execution/ExecutionStore.swift`
- Create: `ios/SchindlerField/SchindlerField/Sync/MutationQueue.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/ExecutionValidatorTests.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/MutationQueueTests.swift`

**Interfaces:**
- Produces: `canComplete(order:)`, `enqueueStart/Response/Material/Complete`, `MutationQueue.drain()`.
- Consumes: modelos locales + `POST /sync/push`.

- [ ] **Step 1: Pruebas rojas de validación**

```swift
@Test func completeRequiresSignatureAndRequiredTasks() {
  var order = LocalWorkOrder.fixture(requiredTasks: 1, hasResponse: false, hasPhoto: false, hasSignature: false)
  #expect(ExecutionValidator().validateCompletion(order).isEmpty == false)
  order = LocalWorkOrder.fixture(requiredTasks: 1, hasResponse: true, hasPhoto: true, hasSignature: true)
  #expect(ExecutionValidator().validateCompletion(order).isEmpty)
}
```

Reglas (spec §8): firma+nombre, fotos solo si `requiresPhoto`, tareas required, quantity > 0, GPS o justificación.

- [ ] **Step 2: Cola**

Al iniciar OT:

```swift
PendingMutation(
  mutationId: UUID().uuidString.lowercased(),
  type: "START_ORDER",
  baseRevision: order.serverRevision,
  payload: ["latitude": lat, "longitude": lon, "accuracy_meters": acc]
  // o ["location_justification": text]
)
```

`SAVE_RESPONSE` payload:

```json
{ "task_id", "response", "notes", "task_template_version" }
```

`ADD_MATERIAL`:

```json
{ "component_id", "sap_part_code", "action_type", "description", "quantity", "unit", "observation" }
```

`drain()`: ordenar por `sortIndex`, lotes ≤100, POST push, marcar `applied`/`duplicate` como acked, `conflict` → `localExecutionStatus=conflict` conservando borrador, `rejected` → error recuperable sin borrar.

Idempotencia: reintentos reenvían el **mismo** `mutation_id`.

- [ ] **Step 3: Verificar y commit**

```bash
git commit -m "feat(ios): add execution validation and idempotent mutation queue"
```

---

### Task 7: Pipeline de evidencias (foto y firma)

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Evidence/FileStore.swift`
- Create: `ios/SchindlerField/SchindlerField/Evidence/PhotoCaptureService.swift`
- Create: `ios/SchindlerField/SchindlerField/Evidence/SignaturePadView.swift`
- Create: `ios/SchindlerField/SchindlerField/Sync/UploadPipeline.swift`
- Test: `ios/SchindlerField/SchindlerFieldTests/` (upload state machine con fakes)

**Interfaces:**
- Produces: `UploadPipeline.uploadPhoto`, `uploadSignature`.
- Consumes: `POST /uploads/prepare`, PUT URL, `POST /uploads/confirm`, luego mutaciones `REGISTER_ATTACHMENT` / `SAVE_SIGNATURE`.

- [ ] **Step 1: Prueba roja de máquina de estados**

Fake prepare→put→confirm; expect attachmentId; archivo local eliminado solo al final; si put falla, archivo permanece y estado `failed`.

- [ ] **Step 2: Implementar**

1. Comprimir JPEG ≤15 MiB; preferir `image/jpeg`.
2. SHA-256 hex del archivo para `checksum` si se declara.
3. Prepare body:

```json
{
  "work_order_id": "...",
  "task_id": "...",
  "category": "AFTER",
  "kind": "PHOTO",
  "content_type": "image/jpeg",
  "file_size": 12345,
  "checksum": "..."
}
```

4. PUT con `required_headers` exactos.
5. Confirm `{ work_order_id, upload_id }`.
6. Encolar `REGISTER_ATTACHMENT` con `attachment_id` del confirm (fotos) o `SAVE_SIGNATURE` con `upload_id`, `signer_name`, `signer_title`.

Firma: canvas SwiftUI → PNG en Application Support → kind `SIGNATURE`, `task_id`/`category` null.

Espacio insuficiente: bloquear captura con mensaje (spec §10).

- [ ] **Step 3: Verificar y commit**

```bash
git commit -m "feat(ios): add photo and signature upload pipeline"
```

---

### Task 8: Ubicación

**Files:**
- Create: `ios/SchindlerField/SchindlerField/Location/LocationService.swift`
- Test: unit con CLLocation fake wrapper

**Interfaces:**
- Produces: `LocationService.currentFix() async throws -> LocationFix`.
- Consumes: CoreLocation when-in-use.

- [ ] **Step 1–3:** Solicitar permiso; timeout corto (~8s); si denegado/fallo → UI pide `location_justification` (no inventar coords). Commit: `feat(ios): add location capture with justification fallback`.

---

### Task 9: UI — Login, tabs Hoy / Calendario / Perfil

**Files:**
- Modify/Create: `LoginView`, `TodayView`, `CalendarView`, `ProfileView`, `AppModel`, `SchindlerFieldApp`
- Skills: `swiftui-expert-skill`, `swiftui-pro`, `ios-accessibility`

**Interfaces:**
- Produces: navegación autenticada de 3 tabs.
- Consumes: repos + sync.

- [ ] **Step 1:** AppModel `@Observable` con session, syncStatus, pendingCount.
- [ ] **Step 2:** Hoy — próxima OT + lista priorizada (`visit_date_time`, status). Pull-to-refresh.
- [ ] **Step 3:** Calendario solo lectura mensual/semanal.
- [ ] **Step 4:** Perfil — nombre/email, última sync, pendientes, Reintentar, Logout.
- [ ] **Step 5:** Banner offline discreto; Dynamic Type; contrastes.
- [ ] **Step 6:** Commit `feat(ios): add login and primary tab navigation`

---

### Task 10: UI — Detalle OT y flujo de ejecución

**Files:**
- Create: `WorkOrderDetailView.swift`, `TaskFormView.swift`, `MaterialsEditor.swift`, wiring ExecutionStore
- Test: UI test opcional del flujo feliz (al menos unit del store)

**Flujo (spec §7):**

1. Detalle: cliente, dirección, equipo, componente, riesgos/instrucciones si existen, estado.
2. `Iniciar OT` → LocationService → enqueue START → status local `inProgress`.
3. Tareas en `order_index` con controles BOOLEAN/TEXT/NUMBER/SINGLE_CHOICE; foto condicional.
4. Repuestos: descripción, cantidad >0, opcionales SAP/acción/obs.
5. Observaciones generales (notes en respuestas o campo local agregado a complete notes via last response / material obs — prefer notes en tareas).
6. Firma + nombre (+ cargo opcional).
7. Resumen + `Finalizar OT` → validator → COMPLETE encolado → UI `Completada · pendiente de envío` o sync inmediato.
8. Si `server status completed` y sync OK → readonly.

- [ ] **Commit:** `feat(ios): add work order execution UI`

---

### Task 11: Orquestación sync completa + conflictos visibles

**Files:**
- Modify: `SyncEngine.swift` para `syncAll()` = uploads pendientes → drain mutations → pull
- Modify: UI conflicto

**Orden:** uploads confirmados → push mutaciones → pull.

Triggers: login, foreground, reconnect (`NWPathMonitor`), pull-to-refresh, botón Reintentar.

Conflictos: si result `conflict` o `review_status=pending` tras pull, mostrar explicación “Tu trabajo se conservó para revisión administrativa”.

Backoff exponencial en fallos de red; nunca borrar cola sin ack.

- [ ] **Prueba:** fake secuencia airplane complete → online sync → una sola ejecución.
- [ ] **Commit:** `feat(ios): orchestrate offline sync and conflict messaging`

---

### Task 12: Aceptación, README iOS y TestFlight checklist

**Files:**
- Create: `ios/SchindlerField/README.md`
- Modify: `docs/implementation-status.md`
- Modify: root `README.md` (enlace a app iOS)
- Test: checklist manual + unit suite verde

- [ ] **Step 1: Criterio MVP (spec §13)**

Checklist reproducible:

1. Login técnico de desarrollo.
2. Pull OT asignada con tareas.
3. Modo avión: iniciar, responder, foto, material, firma, finalizar, matar app, reabrir → datos intactos.
4. Recuperar red → sync → exactamente una ejecución en servidor (verificar pull o admin).
5. Simular reasignación → conflicto visible sin pérdida local.

- [ ] **Step 2: Documentar**

```bash
# Simulator
open ios/SchindlerField/SchindlerField.xcodeproj
# Scheme env: API_BASE_URL=http://127.0.0.1:3000
```

Requisitos: backend migrado + passwords hasheados en Turso de desarrollo.

TestFlight: firmar con team, archive, upload — checklist sin secretos.

- [ ] **Step 3: Suite**

```bash
xcodebuild test -project ios/SchindlerField/SchindlerField.xcodeproj -scheme SchindlerField -destination 'platform=iOS Simulator,name=iPhone 16'
npm test && npx tsc --noEmit
```

- [ ] **Step 4: Commit**

```bash
git add ios/SchindlerField/README.md docs/implementation-status.md README.md
git commit -m "docs: add Schindler Field iOS acceptance and TestFlight checklist"
```

## Completion Gate

Antes del plan 3 (admin):

- [ ] Task 0 mergeado (template_version + GPS justification)
- [ ] Login + Keychain + refresh funcionan contra API real de desarrollo
- [ ] Pull no muestra OTs de otros técnicos
- [ ] Flujo offline completo no pierde datos al matar la app
- [ ] Push replay no duplica (mutation_id estable)
- [ ] Foto/firma solo tras confirm R2
- [ ] Conflicto de reasignación visible y conservado
- [ ] `xcodebuild test` verde; backend `npm test` sigue verde
- [ ] Build instalable en simulador y al menos un dispositivo físico

## Self-review notes (author)

- Spec §2–§14 cubiertos por Tasks 1–12; admin de conflictos solo lectura/mensaje en cliente (edición admin = plan 3).
- Gap backend `template_version` / GPS justificación cerrado en Task 0.
- Sin placeholders TBD; payloads alineados a `mutation-handlers.ts`.
- Tipos de mutación y upload kind en mayúsculas exactas del servidor.
