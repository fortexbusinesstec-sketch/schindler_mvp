# Schindler Mobile Backend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir el backend móvil seguro y offline-first que entrega OTs asignadas, recibe ejecuciones idempotentes y conserva fotos, firma, GPS, tareas, respuestas y repuestos sin perder conflictos.

**Architecture:** Next.js 16 expone una API versionada en `/api/mobile/v1`; los Route Handlers solo adaptan HTTP y delegan en servicios probables. Turso guarda sesiones opacas, plantillas, instantáneas de tareas, respuestas, materiales, mutaciones y conflictos; R2 recibe archivos mediante URLs firmadas preparadas por el servidor. La misma fase reemplaza las cookies web confiadas por una sesión opaca y cierra rutas administrativas peligrosas antes de publicar la API móvil.

**Tech Stack:** Next.js 16.2.10 Route Handlers, TypeScript estricto, `@libsql/client`, Cloudflare R2 vía AWS SDK, Node `crypto`, Vitest, Turso/SQLite.

## Global Constraints

- Leer `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` antes de modificar Route Handlers.
- Mantener compatibilidad funcional con el panel Next.js y migrarlo de cookies de identidad manipulables a una cookie de sesión opaca.
- No exponer `TURSO_TOKEN`, credenciales R2, hashes de sesión ni contraseñas.
- Solo usuarios activos con rol `TECHNICIAN` pueden usar la API móvil.
- Todas las rutas móviles deben ejecutar en runtime Node.js y responder JSON estable.
- Toda mutación móvil usa un `mutation_id` UUID y debe ser idempotente.
- Una OT cancelada, reasignada o modificada conserva la ejecución recibida y crea un conflicto para revisión.
- El backend no controla stock; solo registra componente, código SAP, cantidad, acción y observación.
- Aplicar TDD: prueba roja, implementación mínima, prueba verde y commit por tarea.

## División del programa

Este es el plan 1 de 3. Produce un backend probado y consumible por cualquier cliente HTTP.

1. `2026-07-20-schindler-mobile-backend.md` — este plan.
2. `2026-07-20-schindler-field-ios.md` — app SwiftUI, SwiftData, cámara, GPS, firma y cola local.
3. `2026-07-20-schindler-admin-mobile-operations.md` — editor de plantillas, conflictos e informe completo.

---

### Task 1: Infraestructura de pruebas y contratos públicos

**Files:**
- Modify: `package.json`
- Modify: `package-lock.json`
- Create: `vitest.config.ts`
- Create: `lib/mobile/contracts.ts`
- Create: `lib/mobile/validation.ts`
- Test: `tests/mobile/validation.test.ts`

**Interfaces:**
- Produces: `ValidationResult<T>`, `parseLoginRequest`, `parsePullCursor`, `parsePushRequest`, `MobileMutation`, `MutationResult`, `MobileWorkOrderPayload`.
- Consumes: ninguna interfaz nueva.

- [ ] **Step 1: Instalar el runner y registrar scripts**

Run:

```bash
npm install --save-dev vitest @vitest/coverage-v8 tsx
```

Modificar `package.json` para incluir:

```json
{
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "test:coverage": "vitest run --coverage",
    "db:migrate:mobile": "tsx scripts/migrate-mobile-v1.ts"
  }
}
```

- [ ] **Step 2: Configurar Vitest**

Crear `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'
import path from 'node:path'

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: { reporter: ['text', 'json', 'html'] },
  },
  resolve: { alias: { '@': path.resolve(__dirname, '.') } },
})
```

- [ ] **Step 3: Escribir pruebas rojas de validación**

Crear `tests/mobile/validation.test.ts` con casos concretos:

```ts
import { describe, expect, it } from 'vitest'
import { parseLoginRequest, parsePullCursor, parsePushRequest } from '@/lib/mobile/validation'

describe('mobile request validation', () => {
  it('normaliza correo y acepta contraseña', () => {
    expect(parseLoginRequest({ email: ' TEC@EXAMPLE.COM ', password: 'secret' })).toEqual({
      ok: true,
      value: { email: 'tec@example.com', password: 'secret', deviceId: null },
    })
  })

  it('rechaza login incompleto', () => {
    expect(parseLoginRequest({ email: 'tec@example.com' })).toEqual({
      ok: false,
      error: 'email, password and optional device_id are required',
    })
  })

  it('acepta cursor entero no negativo', () => {
    expect(parsePullCursor('42')).toEqual({ ok: true, value: 42 })
    expect(parsePullCursor('-1').ok).toBe(false)
  })

  it('rechaza mutation_id que no es UUID y lotes vacíos', () => {
    expect(parsePushRequest({ mutations: [] }).ok).toBe(false)
    expect(parsePushRequest({ mutations: [{ mutation_id: 'x', type: 'START_ORDER' }] }).ok).toBe(false)
  })
})
```

- [ ] **Step 4: Confirmar que las pruebas fallan**

Run: `npm test -- tests/mobile/validation.test.ts`

Expected: FAIL porque `lib/mobile/validation.ts` no existe.

- [ ] **Step 5: Implementar contratos y validadores mínimos**

En `lib/mobile/contracts.ts` definir uniones cerradas:

```ts
export type MutationType =
  | 'START_ORDER'
  | 'SAVE_RESPONSE'
  | 'ADD_MATERIAL'
  | 'REMOVE_MATERIAL'
  | 'REGISTER_ATTACHMENT'
  | 'SAVE_SIGNATURE'
  | 'COMPLETE_ORDER'

export interface MobileMutation {
  mutation_id: string
  work_order_id: string
  base_revision: number
  type: MutationType
  occurred_at: string
  payload: Record<string, unknown>
}

export interface PushRequest { mutations: MobileMutation[] }
export interface MutationResult {
  mutation_id: string
  status: 'applied' | 'duplicate' | 'conflict' | 'rejected'
  server_revision: number
  message?: string
}

export interface MobileWorkOrderPayload {
  id: string
  server_revision: number
  status: string
  review_status: 'none' | 'pending' | 'resolved'
  work_order_type: 'CORRECTIVE' | 'EMERGENCY'
  visit_date_time: string | null
  client: { id: string; name: string }
  cost_center: { id: string; name: string; address: string }
  equipment: { id: string; code: string; type: string | null }
  component: { id: string; name: string; sap_part_code: string | null } | null
  action_type: 'REPLACEMENT' | 'REPAIR' | 'SUPPLY' | null
  tasks: Array<{
    id: string
    title: string
    response_type: 'BOOLEAN' | 'TEXT' | 'NUMBER' | 'SINGLE_CHOICE'
    required: boolean
    options: string[]
    requires_photo: boolean
    photo_category: 'BEFORE' | 'DURING' | 'AFTER' | 'EMERGENCY_EVIDENCE' | null
    order_index: number
  }>
}

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; error: string }
```

En `lib/mobile/validation.ts`, validar objetos sin coerced values silenciosos. Usar una expresión UUID v4/5 y un máximo de 100 mutaciones por lote. La salida de `parseLoginRequest` debe coincidir exactamente con las pruebas; `parsePullCursor(null)` devuelve `0`.

- [ ] **Step 6: Verificar pruebas verdes y tipos**

Run:

```bash
npm test -- tests/mobile/validation.test.ts
npx tsc --noEmit
```

Expected: 4 tests PASS y TypeScript sin errores.

- [ ] **Step 7: Commit**

```bash
git add package.json package-lock.json vitest.config.ts lib/mobile/contracts.ts lib/mobile/validation.ts tests/mobile/validation.test.ts
git commit -m "test: add mobile API contracts and validation"
```

### Task 2: Migración idempotente del esquema móvil

**Files:**
- Create: `lib/db/mobile-v1-schema.ts`
- Create: `scripts/migrate-mobile-v1.ts`
- Modify: `lib/init-db.ts`
- Test: `tests/db/mobile-v1-schema.test.ts`

**Interfaces:**
- Produces: `SqlExecutor`, `ensureColumn`, `runMobileV1Migration(executor)`.
- Consumes: `db` de `lib/db.ts`.

- [ ] **Step 1: Escribir prueba roja con ejecutor grabador**

La prueba crea un `RecordingExecutor` que devuelve columnas conocidas para `PRAGMA table_info(work_orders)` y guarda cada SQL. Debe comprobar:

```ts
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS task_templates'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_tasks'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_task_responses'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_materials'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_sessions'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS processed_mutations'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_conflicts'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_change_log'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS web_sessions'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS audit_events'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS work_order_signatures'))
expect(statements).toContainEqual(expect.stringContaining('CREATE TABLE IF NOT EXISTS mobile_uploads'))
expect(statements.some((sql) => sql.includes('ADD COLUMN component_id TEXT'))).toBe(true)
```

Ejecutar dos veces y comprobar que la segunda no vuelve a emitir `ALTER TABLE` cuando el `PRAGMA` simula las columnas ya creadas.

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/db/mobile-v1-schema.test.ts`

Expected: FAIL porque no existe el migrador.

- [ ] **Step 3: Implementar `runMobileV1Migration`**

Definir:

```ts
export interface SqlExecutor {
  execute(statement: string | { sql: string; args?: unknown[] }): Promise<{ rows: Array<Record<string, unknown>> }>
}

export async function ensureColumn(
  executor: SqlExecutor,
  table: string,
  column: string,
  definition: string,
): Promise<void>
```

`ensureColumn` consulta `PRAGMA table_info(<tabla>)`, compara `row.name` y solo ejecuta `ALTER TABLE <tabla> ADD COLUMN <columna> <definición>` cuando falta.

Crear exactamente estas extensiones de `work_orders`:

```ts
const workOrderColumns = {
  component_id: 'TEXT',
  action_type: 'TEXT',
  server_revision: 'INTEGER NOT NULL DEFAULT 1',
  updated_at: "TEXT NOT NULL DEFAULT '1970-01-01T00:00:00.000Z'",
  review_status: "TEXT NOT NULL DEFAULT 'none'",
} as const
```

Crear las doce tablas verificadas por la prueba. Añadir `work_order_task_id TEXT`, `r2_key TEXT`, `content_type TEXT`, `file_size INTEGER`, `checksum TEXT` y `confirmed_at TEXT` a `work_order_attachments`. Las tablas deben incluir claves primarias, índices por `work_order_id`, unicidad de `(work_order_id, template_id)` para tareas copiadas y unicidad de `mutation_id`. `web_sessions` guarda solo hash del token, usuario, expiración, revocación y último uso; `audit_events` guarda actor, acción, entidad, fecha y metadata JSON sin secretos. `mobile_uploads` conserva preparaciones pendientes y expiración; `work_order_signatures` conserva una firma confirmada, nombre/cargo del firmante, clave R2 y `signed_at` sin intentar ampliar los `CHECK` existentes de adjuntos.

- [ ] **Step 4: Añadir ejecutable de migración**

`scripts/migrate-mobile-v1.ts` debe importar `db`, ejecutar `runMobileV1Migration(db)`, escribir solo `Mobile v1 migration complete` y establecer `process.exitCode = 1` al fallar sin imprimir secretos.

Invocar `runMobileV1Migration(db)` al final de `initializeDatabase()` para nuevas instalaciones.

- [ ] **Step 5: Verificar**

Run:

```bash
npm test -- tests/db/mobile-v1-schema.test.ts
npx tsc --noEmit
```

Expected: PASS y sin errores de tipos. No ejecutar todavía contra Turso de producción.

- [ ] **Step 6: Commit**

```bash
git add lib/db/mobile-v1-schema.ts scripts/migrate-mobile-v1.ts lib/init-db.ts tests/db/mobile-v1-schema.test.ts
git commit -m "feat: add idempotent mobile database schema"
```

### Task 3: Contraseñas seguras y tokens opacos

**Files:**
- Create: `lib/mobile/security/passwords.ts`
- Create: `lib/mobile/security/tokens.ts`
- Create: `scripts/hash-user-passwords.ts`
- Modify: `app/login/actions.ts`
- Modify: `lib/seed-db.ts`
- Modify: `app/api/create-users/route.ts`
- Modify: `app/api/seed-all/route.ts`
- Test: `tests/mobile/security.test.ts`

**Interfaces:**
- Produces: `hashPassword`, `verifyPassword`, `isPasswordHash`, `generateOpaqueToken`, `hashToken`, `safeEqual`.
- Consumes: Node `crypto`.

- [ ] **Step 1: Escribir pruebas rojas**

Casos requeridos:

```ts
it('verifica el password correcto y rechaza otro', async () => {
  const encoded = await hashPassword('admin123')
  expect(encoded.startsWith('scrypt$')).toBe(true)
  await expect(verifyPassword('admin123', encoded)).resolves.toBe(true)
  await expect(verifyPassword('wrong', encoded)).resolves.toBe(false)
})

it('genera tokens distintos y solo persiste su hash', () => {
  const a = generateOpaqueToken()
  const b = generateOpaqueToken()
  expect(a).not.toBe(b)
  expect(hashToken(a)).toMatch(/^[a-f0-9]{64}$/)
})
```

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/security.test.ts`

Expected: FAIL por módulos inexistentes.

- [ ] **Step 3: Implementar seguridad**

Formato de contraseña:

```text
scrypt$16384$8$1$<salt-base64url>$<derived-key-base64url>
```

Usar `crypto.scrypt` con `N=16384`, `r=8`, `p=1`, salt aleatorio de 16 bytes y clave de 32 bytes. Comparar con `timingSafeEqual` solo cuando ambas longitudes coinciden. `generateOpaqueToken` usa 32 bytes aleatorios en base64url; `hashToken` usa SHA-256 hex.

- [ ] **Step 4: Crear migrador explícito de passwords**

`scripts/hash-user-passwords.ts` selecciona `id,password`, omite valores con prefijo `scrypt$`, actualiza cada plaintext con `hashPassword`, muestra solo el número migrado y nunca el valor. Si una contraseña es nula, no la inventa y reporta el número omitido.

Actualizar `app/login/actions.ts` para usar `verifyPassword`, eliminar logs de email, longitud o coincidencia de password y rechazar cualquier valor no migrado. Actualizar todos los seeds y creación de usuarios para ejecutar `hashPassword` antes del `INSERT`; ningún código nuevo debe escribir plaintext. Endurecer temporalmente las cookies existentes con `httpOnly: true`, `sameSite: 'lax'`, `secure: process.env.NODE_ENV === 'production'`, `path: '/'` y expiración de ocho horas; Task 9 las sustituye por una única sesión opaca.

- [ ] **Step 5: Verificar**

Run:

```bash
npm test -- tests/mobile/security.test.ts
npx tsc --noEmit
```

Expected: PASS y sin secretos en salida.

- [ ] **Step 6: Commit**

```bash
git add lib/mobile/security scripts/hash-user-passwords.ts app/login/actions.ts lib/seed-db.ts app/api/create-users/route.ts app/api/seed-all/route.ts tests/mobile/security.test.ts package.json
git commit -m "feat: add secure password and token primitives"
```

### Task 4: Servicio y rutas de autenticación móvil

**Files:**
- Create: `lib/mobile/auth/session-repository.ts`
- Create: `lib/mobile/auth/auth-service.ts`
- Create: `lib/mobile/http.ts`
- Create: `app/api/mobile/v1/auth/login/route.ts`
- Create: `app/api/mobile/v1/auth/refresh/route.ts`
- Create: `app/api/mobile/v1/auth/logout/route.ts`
- Test: `tests/mobile/auth-service.test.ts`

**Interfaces:**
- Produces: `AuthService.login`, `AuthService.refresh`, `AuthService.logout`, `requireMobileSession(request)`.
- Consumes: validadores de Task 1, hashes/tokens de Task 3 y tabla `mobile_sessions` de Task 2.

- [ ] **Step 1: Escribir pruebas rojas del servicio**

Usar un repositorio fake e incluir estos casos:

- técnico activo + password válido devuelve access/refresh y perfil;
- administrador recibe `FORBIDDEN`;
- usuario inactivo o credenciales erróneas recibe `INVALID_CREDENTIALS` sin revelar cuál campo falló;
- refresh rota ambos tokens y revoca hashes anteriores;
- logout revoca la sesión actual.

Contrato de salida:

```ts
interface AuthTokens {
  access_token: string
  refresh_token: string
  access_expires_at: string
  refresh_expires_at: string
  technician: { id: string; full_name: string; email: string }
}
```

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/auth-service.test.ts`

Expected: FAIL porque no existe `AuthService`.

- [ ] **Step 3: Implementar repositorio y servicio**

Access token: 15 minutos. Refresh token: 30 días. La base guarda únicamente hashes. `requireMobileSession` lee `Authorization: Bearer <token>`, busca sesión no revocada y no expirada, actualiza `last_used_at` y devuelve `{ sessionId, userId, deviceId }`.

No aceptar cookies como autenticación móvil. No hacer fallback a password plaintext; el script de Task 3 debe ejecutarse antes de probar login contra Turso.

- [ ] **Step 4: Implementar Route Handlers delgados**

Cada `route.ts` debe declarar:

```ts
export const runtime = 'nodejs'
```

Mapeo de errores:

- JSON inválido o validación: 400;
- credenciales incorrectas: 401;
- rol incorrecto: 403;
- error inesperado: 500 con `{ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } }`.

- [ ] **Step 5: Verificar**

Run:

```bash
npm test -- tests/mobile/auth-service.test.ts
npx tsc --noEmit
npm run lint
```

Expected: todas las pruebas PASS, tipos y lint limpios.

- [ ] **Step 6: Commit**

```bash
git add lib/mobile/auth lib/mobile/http.ts app/api/mobile/v1/auth tests/mobile/auth-service.test.ts
git commit -m "feat: add mobile technician authentication"
```

### Task 5: Plantillas automáticas e instantánea de tareas por OT

**Files:**
- Create: `lib/mobile/orders/task-template-repository.ts`
- Create: `lib/mobile/orders/work-order-service.ts`
- Modify: `app/api/work-orders/route.ts`
- Test: `tests/mobile/work-order-service.test.ts`

**Interfaces:**
- Produces: `selectTaskTemplate(input)`, `snapshotTasks(workOrderId, input)`, `createWorkOrder(input)`.
- Consumes: `task_templates`, `work_order_tasks`, contratos de Task 1.

- [ ] **Step 1: Escribir pruebas rojas de prioridad**

Comprobar:

1. correctiva con componente usa plantilla `COMPONENT:<component_id>`;
2. emergencia usa `EMERGENCY_TYPE:<emergency_type>`;
3. si no existe, usa `WORK_ORDER_TYPE:<type>`;
4. la instantánea conserva texto, tipo, opciones, foto y versión aunque luego cambie la plantilla;
5. `component_id` y `action_type` quedan guardados en `work_orders`.

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/work-order-service.test.ts`

Expected: FAIL por servicio inexistente.

- [ ] **Step 3: Implementar selección y snapshot atómicos**

Definir:

```ts
type TemplateScope =
  | { type: 'COMPONENT'; value: string }
  | { type: 'EMERGENCY_TYPE'; value: string }
  | { type: 'WORK_ORDER_TYPE'; value: 'CORRECTIVE' | 'EMERGENCY' }
```

`createWorkOrder` debe ejecutar en un único `db.batch(..., 'write')`: insertar OT incluyendo componente/acción/revisión, insertar sus tareas copiadas y escribir `mobile_change_log` para el técnico asignado. Si no hay plantilla, crear OT con cero tareas, pero registrar una advertencia administrativa estructurada; no inventar tareas.

- [ ] **Step 4: Sustituir inserción directa de la ruta existente**

`POST /api/work-orders` conserva el contrato web actual, valida los campos y llama a `createWorkOrder`. Eliminar la duplicación actual de validación de justificación correctiva. La respuesta mantiene `{ success: true, workOrder }` para no romper la UI.

- [ ] **Step 5: Verificar**

Run:

```bash
npm test -- tests/mobile/work-order-service.test.ts
npx tsc --noEmit
npm run lint
```

Expected: prioridades y snapshot PASS; panel web compila.

- [ ] **Step 6: Commit**

```bash
git add lib/mobile/orders app/api/work-orders/route.ts tests/mobile/work-order-service.test.ts
git commit -m "feat: snapshot automatic tasks when creating work orders"
```

### Task 6: Sincronización pull autorizada

**Files:**
- Create: `lib/mobile/sync/pull-service.ts`
- Create: `app/api/mobile/v1/sync/pull/route.ts`
- Test: `tests/mobile/pull-service.test.ts`

**Interfaces:**
- Produces: `pullChanges({ userId, cursor }) -> PullResponse`.
- Consumes: `requireMobileSession`, `MobileWorkOrderPayload`, `mobile_change_log`.

- [ ] **Step 1: Escribir pruebas rojas**

Casos:

- cursor 0 entrega OTs activas asignadas y completadas de los últimos 30 días;
- nunca entrega OT de otro técnico;
- cursor posterior entrega solo cambios con id mayor;
- incluye tareas copiadas, respuestas confirmadas, materiales y adjuntos;
- devuelve tombstone si una OT deja de pertenecer al técnico.

Contrato:

```ts
interface PullResponse {
  cursor: number
  server_time: string
  work_orders: MobileWorkOrderPayload[]
  deleted_work_order_ids: string[]
}
```

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/pull-service.test.ts`

Expected: FAIL por servicio inexistente.

- [ ] **Step 3: Implementar consulta y serialización**

Usar parámetros SQL para `userId`, fechas y cursor. Agrupar filas por OT en TypeScript para evitar JSON SQL específico. `cursor` de respuesta es el máximo cambio observado o el cursor de entrada cuando no hay cambios.

- [ ] **Step 4: Implementar ruta**

Autenticar antes de consultar. `Cache-Control: no-store`. Responder 401 para token ausente/vencido, 400 para cursor inválido y 200 con contrato estable.

- [ ] **Step 5: Verificar y commit**

```bash
npm test -- tests/mobile/pull-service.test.ts
npx tsc --noEmit
npm run lint
git add lib/mobile/sync/pull-service.ts app/api/mobile/v1/sync/pull/route.ts tests/mobile/pull-service.test.ts
git commit -m "feat: add authorized incremental mobile pull"
```

### Task 7: Sincronización push idempotente y conflictos

**Files:**
- Create: `lib/mobile/sync/mutation-handlers.ts`
- Create: `lib/mobile/sync/push-service.ts`
- Create: `app/api/mobile/v1/sync/push/route.ts`
- Test: `tests/mobile/push-service.test.ts`

**Interfaces:**
- Produces: `pushMutations({ userId, deviceId, mutations }) -> MutationResult[]`.
- Consumes: validación Task 1, sesión Task 4, tablas Task 2.

- [ ] **Step 1: Escribir pruebas rojas**

Casos obligatorios:

- aplica `START_ORDER`, guarda hora/GPS y sube revisión;
- repite el mismo `mutation_id` y devuelve `duplicate` sin segunda escritura;
- rechaza OT de otro técnico;
- guarda respuestas tipadas y materiales con cantidad positiva;
- `COMPLETE_ORDER` falla si faltan tarea obligatoria, foto confirmada o firma;
- revisión desactualizada sin cambio material permite merge de respuesta independiente;
- OT cancelada/reasignada crea `work_order_conflicts`, conserva payload y devuelve `conflict`;
- lote mantiene orden y confirma cada resultado individual.

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/push-service.test.ts`

Expected: FAIL por servicio inexistente.

- [ ] **Step 3: Implementar handlers explícitos**

Crear un mapa exhaustivo:

```ts
const handlers: Record<MutationType, MutationHandler> = {
  START_ORDER: handleStartOrder,
  SAVE_RESPONSE: handleSaveResponse,
  ADD_MATERIAL: handleAddMaterial,
  REMOVE_MATERIAL: handleRemoveMaterial,
  REGISTER_ATTACHMENT: handleRegisterAttachment,
  SAVE_SIGNATURE: handleSaveSignature,
  COMPLETE_ORDER: handleCompleteOrder,
}
```

Cada handler valida payload antes de SQL. `COMPLETE_ORDER` comprueba requisitos desde las instantáneas del servidor, no confía en un booleano enviado por iOS. Todas las escrituras de una mutación, `processed_mutations`, revisión y change log ocurren en un solo batch.

- [ ] **Step 4: Implementar resolución de revisión**

- merge seguro: respuestas/materiales distintos y OT aún asignada;
- conflicto: cancelada, reasignada, completada por otro actor o reglas de tarea cambiadas en la propia instantánea;
- al conflictuar: insertar payload JSON, revisión base/actual y `review_status='pending'`; no cambiar estado operativo.

- [ ] **Step 5: Implementar ruta y límites**

Máximo 100 mutaciones y 1 MiB JSON. Responder 200 si el lote fue procesado aunque contenga resultados `rejected` o `conflict`; usar 400 solo si el sobre del lote es inválido.

- [ ] **Step 6: Verificar y commit**

```bash
npm test -- tests/mobile/push-service.test.ts
npx tsc --noEmit
npm run lint
git add lib/mobile/sync app/api/mobile/v1/sync/push/route.ts tests/mobile/push-service.test.ts
git commit -m "feat: add idempotent mobile mutation sync"
```

### Task 8: Carga segura de fotos y firmas a R2

**Files:**
- Modify: `lib/r2.ts`
- Create: `lib/mobile/uploads/upload-service.ts`
- Create: `app/api/mobile/v1/uploads/prepare/route.ts`
- Create: `app/api/mobile/v1/uploads/confirm/route.ts`
- Test: `tests/mobile/upload-service.test.ts`

**Interfaces:**
- Produces: `prepareUpload`, `confirmUpload`.
- Consumes: sesión Task 4, R2, tareas/OT y mutación `REGISTER_ATTACHMENT`.

- [ ] **Step 1: Añadir presigner y prueba roja**

Run: `npm install @aws-sdk/s3-request-presigner`

Probar:

- solo propietario de OT prepara carga;
- tipos permitidos: `image/jpeg`, `image/heic`, `image/png`;
- tamaño declarado máximo 15 MiB;
- key generada por servidor: `ot/<order>/<uuid>.<ext>`;
- confirmación verifica objeto existente, categoría/tarea y crea metadato una sola vez;
- firma se publica en `work_order_signatures` y solo puede existir una firma activa por OT.

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/mobile/upload-service.test.ts`

Expected: FAIL por servicio inexistente.

- [ ] **Step 3: Implementar flujo en dos fases**

`prepareUpload` devuelve:

```ts
interface PreparedUpload {
  upload_id: string
  method: 'PUT'
  upload_url: string
  required_headers: { 'Content-Type': string }
  expires_at: string
}
```

URL válida 10 minutos. Registrar preparación en `mobile_uploads` sin insertar aún en la tabla final. `confirmUpload` usa `HeadObjectCommand`, comprueba tipo/tamaño y publica en `work_order_attachments` o `work_order_signatures` según el tipo preparado. Nunca aceptar una URL arbitraria proporcionada por el cliente.

- [ ] **Step 4: Implementar rutas autenticadas**

Ambas rutas validan Bearer token y pertenencia de OT. `prepare` devuelve 201; `confirm` devuelve 200 e idempotentemente el mismo adjunto.

- [ ] **Step 5: Verificar y commit**

```bash
npm test -- tests/mobile/upload-service.test.ts
npx tsc --noEmit
npm run lint
git add package.json package-lock.json lib/r2.ts lib/mobile/uploads app/api/mobile/v1/uploads tests/mobile/upload-service.test.ts
git commit -m "feat: add secure mobile evidence uploads"
```

### Task 9: Sesión web segura y cierre de superficies administrativas

**Files:**
- Create: `lib/auth/web-session.ts`
- Create: `lib/auth/guards.ts`
- Modify: `app/login/actions.ts`
- Modify: `components/admin-layout.tsx`
- Modify: `app/api/work-orders/route.ts`
- Modify: `app/api/work-orders/[id]/route.ts`
- Modify: `app/api/attachments/route.ts`
- Modify: `app/api/init-db/route.ts`
- Modify: `app/api/sync-db/route.ts`
- Modify: `app/api/seed-all/route.ts`
- Modify: `app/api/clean-db/route.ts`
- Modify: `app/api/create-users/route.ts`
- Modify: `app/api/test-users/route.ts`
- Test: `tests/auth/web-session.test.ts`
- Test: `tests/auth/admin-guards.test.ts`

**Interfaces:**
- Produces: `createWebSession(userId)`, `readWebSession()`, `revokeWebSession()`, `requireAdminRequest(request)`, `requireTechnicianOrAdminForOrder(request, orderId)`.
- Consumes: hashes de token Task 3, `web_sessions` y `audit_events` Task 2.

- [ ] **Step 1: Escribir pruebas rojas de sesión web**

Casos:

- login crea un token opaco y la base solo recibe SHA-256;
- sesión expirada o revocada no autentica;
- cookie inventada no permite elevar rol;
- técnico no puede crear, editar o borrar OTs administrativas;
- técnico solo puede leer adjuntos de su propia OT;
- `test-users`, `clean-db`, `seed-all`, `init-db` y `sync-db` responden 404 en producción;
- las respuestas de usuario nunca contienen `password`.

- [ ] **Step 2: Confirmar fallo**

Run: `npm test -- tests/auth/web-session.test.ts tests/auth/admin-guards.test.ts`

Expected: FAIL porque no existen sesión ni guardias.

- [ ] **Step 3: Implementar sesión opaca web**

Cookie única:

```ts
const WEB_SESSION_COOKIE = 'schindler_session'
const WEB_SESSION_MAX_AGE_SECONDS = 60 * 60 * 8
```

Guardar solo `hashToken(token)` en `web_sessions`. La cookie usa `httpOnly`, `sameSite: 'lax'`, `secure` en producción, `path: '/'` y `maxAge` de ocho horas. `readWebSession` resuelve usuario y rol desde Turso; nunca confía en `user_id`, `user_role` o `user_name` enviados por el navegador.

- [ ] **Step 4: Migrar login y layout**

Después de verificar password, `loginAction` crea `schindler_session` y elimina las tres cookies antiguas. `logoutAction` revoca la sesión antes de borrar la cookie. `AdminLayout` usa `readWebSession` y redirige si el rol no es `ADMIN`.

- [ ] **Step 5: Proteger APIs y retirar mantenimiento público**

Aplicar `requireAdminRequest` antes de consultar o mutar en endpoints administrativos. Para adjuntos, permitir ADMIN o técnico propietario. En producción, rutas de DDL/seed/test/limpieza devuelven 404 antes de importar lógica destructiva; en desarrollo requieren ADMIN y `ALLOW_MAINTENANCE_ROUTES=true`. `test-users` selecciona únicamente `id,full_name,email,role,is_active`.

- [ ] **Step 6: Verificar y commit**

```bash
npm test -- tests/auth/web-session.test.ts tests/auth/admin-guards.test.ts
npx tsc --noEmit
npm run lint
git add lib/auth app/login/actions.ts components/admin-layout.tsx app/api tests/auth
git commit -m "fix: secure web sessions and administrative APIs"
```

### Task 10: Migración controlada y verificación end-to-end del backend

**Files:**
- Create: `tests/mobile/backend-flow.test.ts`
- Modify: `README.md`
- Modify: `.gitignore`

**Interfaces:**
- Consumes: todos los servicios anteriores.
- Produces: procedimiento reproducible de migración y prueba para el plan iOS.

- [ ] **Step 1: Escribir flujo de integración**

La prueba usa repositorios fakes compartidos y ejecuta:

1. login técnico;
2. pull inicial;
3. start offline recibido por push;
4. respuestas, material y adjunto confirmado;
5. firma;
6. complete;
7. repetición exacta del lote;
8. pull incremental final.

Assertions finales:

```ts
expect(order.status).toBe('completed')
expect(order.completed_at).toBe('2026-07-20T15:00:00.000Z')
expect(processedMutationIds).toHaveLength(uniqueMutationIds.length)
expect(finalPull.work_orders[0].server_revision).toBeGreaterThan(initialRevision)
```

- [ ] **Step 2: Ejecutar suite completa antes de tocar Turso**

Run:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
```

Expected: todas las pruebas PASS, TypeScript/lint limpios y build exit 0.

- [ ] **Step 3: Documentar migración y smoke test**

README debe indicar, sin valores secretos:

```bash
npm run db:migrate:mobile
npx tsx scripts/hash-user-passwords.ts
npm run dev
```

Y un smoke test con `curl` para login/pull usando variables de shell `API_BASE`, `TECH_EMAIL` y lectura interactiva de password; no incluir credenciales reales.

Añadir `/.superpowers/` a `.gitignore` para excluir artefactos visuales locales.

- [ ] **Step 4: Ejecutar migración de desarrollo y smoke test**

Solo después de confirmar que `TURSO_URL` apunta al entorno de desarrollo:

```bash
npm run db:migrate:mobile
npx tsx scripts/hash-user-passwords.ts
```

Expected: `Mobile v1 migration complete` y conteo explícito de passwords migrados. Si la URL no puede identificarse como desarrollo, detenerse y pedir confirmación antes de mutar la base.

- [ ] **Step 5: Repetir verificación final**

Run:

```bash
npm test
npx tsc --noEmit
npm run lint
npm run build
git status --short
```

Expected: suite y build PASS; solo cambios del Task 10 antes del commit.

- [ ] **Step 6: Commit**

```bash
git add tests/mobile/backend-flow.test.ts README.md .gitignore
git commit -m "test: verify mobile backend flow"
```

## Completion Gate

Antes de comenzar el plan iOS:

- login móvil funciona con password hasheado;
- una OT contiene tareas copiadas y conserva componente/acción;
- pull nunca filtra datos de otro técnico;
- push repetido no duplica ningún dato;
- archivos solo se publican tras confirmación R2;
- una finalización offline simulada aparece completada tras sincronizar;
- cancelación/reasignación conserva payload y abre conflicto;
- `npm test`, `npx tsc --noEmit`, `npm run lint` y `npm run build` pasan.
