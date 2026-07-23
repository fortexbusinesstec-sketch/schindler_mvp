# Schindler Center — Resumen del Sistema

Sistema de gestión de operaciones de campo para Schindler, compuesto por un **panel web administrativo** (Next.js 16) y una **app nativa iOS** (Swift/SwiftUI) para técnicos en campo. Arquitectura **offline-first** con sincronización bidireccional.

---

## 1. Stack Tecnológico

| Capa | Tecnología |
|------|-----------|
| Frontend Web | Next.js 16.2, React 19, Tailwind CSS v4 |
| UI Kit | Radix UI + shadcn/ui (estilo `radix-nova`) |
| Animaciones | Framer Motion |
| Tabla | TanStack Table |
| PDF | @react-pdf/renderer |
| Base de datos | Turso (LibSQL, SQLite-compatible) |
| Almacenamiento | Cloudflare R2 (S3-compatible) |
| iOS | Swift 6, SwiftUI, SwiftData |
| Tests | Vitest (web), XCTest (iOS) |
| IA | OpenRouter (default) / OpenAI |

---

## 2. Base de Datos — 28 Tablas

### Tablas principales (init-db.ts)

| Tabla | Propósito |
|-------|-----------|
| `client` | Clientes |
| `cost_center` | Centros de costo por cliente |
| `equipment` | Equipos (ascensores) con especificaciones técnicas |
| `type_equipment`, `model`, `operation_mode`, `environment`, `control_type` | Catálogos de referencia |
| `components` | Componentes de ascensor |
| `equipment_components` | Relación equipo ↔ componente |
| `component_tasks` | Tareas por componente |
| `work_orders` | Órdenes de trabajo (correctivo/emergencia) |
| `work_order_attachments` | Archivos adjuntos (imágenes/videos) |
| `users` | Usuarios (admin/técnico) |
| `maintenance_plans` | Planes de mantenimiento |
| `reports` | Metadatos de informes |
| `company_profile` | Perfil de la empresa (branding, firmas) |

### Tablas del ecosistema mobile (mobile-v1-schema.ts)

| Tabla | Propósito |
|-------|-----------|
| `task_templates` | Plantillas de tareas por tipo de orden |
| `work_order_tasks` | Instantánea de tareas por orden |
| `work_order_task_responses` | Respuestas del técnico a cada tarea |
| `work_order_materials` | Materiales usados en una orden |
| `mobile_sessions` | Sesiones de autenticación mobile |
| `processed_mutations` | Idempotencia de mutaciones sync |
| `work_order_conflicts` | Conflictos de sincronización |
| `mobile_change_log` | Log de cambios para sync incremental |
| `mobile_sync_locks` | Locks distribuidos para escritura |
| `mobile_uploads` | Subidas de fotos/firmas |
| `work_order_signatures` | Firmas digitales |
| `web_sessions` | Sesiones web admin |
| `audit_events` | Auditoría |
| `ai_settings` | Configuración de IA |

---

## 3. API REST — 69 Endpoints

### CRUD principales

| Recurso | Métodos |
|---------|---------|
| `/api/equipment` | GET, POST, GET/:id, PUT/:id |
| `/api/equipment/list` | GET (con filtros) |
| `/api/components` | GET, POST, PUT/:id, DELETE/:id |
| `/api/equipment-components` | POST, PUT, DELETE |
| `/api/work-orders` | GET, POST, GET/:id, PUT/:id, DELETE/:id |
| `/api/clients` | GET, POST, GET/:id, PUT/:id |
| `/api/cost-centers` | GET, POST, PUT/:id, DELETE/:id |
| `/api/references` | GET, POST, PUT, DELETE (tablas catálogo) |
| `/api/reports` | GET, POST, GET/:id/pdf, POST/:id/pdf |
| `/api/company` | GET, POST |
| `/api/technicians` | GET |
| `/api/dashboard` | GET (KPIs) |

### Administración

| Endpoint | Propósito |
|----------|-----------|
| `/api/admin/task-templates` | CRUD de plantillas de tareas |
| `/api/admin/ai-config` | Configuración de IA |
| `/api/admin/conflicts` | Listar/resolver conflictos de sync |
| `/api/admin/work-orders/:id/execution-report` | Datos completos de ejecución |

### Mobile API v1

| Endpoint | Propósito |
|----------|-----------|
| `POST /api/mobile/v1/auth/login` | Autenticación de técnico |
| `POST /api/mobile/v1/auth/logout` | Cerrar sesión |
| `POST /api/mobile/v1/auth/refresh` | Refrescar token |
| `GET /api/mobile/v1/sync/pull` | Pull incremental (cursor) |
| `POST /api/mobile/v1/sync/push` | Push de mutaciones |
| `POST /api/mobile/v1/uploads/prepare` | Obtener URL prefirmada para subida |
| `POST /api/mobile/v1/uploads/confirm` | Confirmar subida completada |

### Utilidades

| Endpoint | Propósito |
|----------|-----------|
| `/api/init-db`, `/api/seed-db`, `/api/sync-db` | Inicialización y migración |
| `/api/seed-all`, `/api/clean-db` | Seed y limpieza |
| `/api/create-users`, `/api/test-users`, `/api/test-db` | Utilidades de desarrollo |

---

## 4. Panel Web — Rutas y Componentes

### Páginas

| Ruta | Propósito |
|------|-----------|
| `/login` | Inicio de sesión |
| `/dashboard` | KPIs: equipos, usuarios, órdenes activas, completadas del mes |
| `/admin/work-orders` | CRUD de órdenes de trabajo con wizard de creación |
| `/admin/clients` | Gestión de clientes |
| `/admin/equipment` | Gestión de equipos |
| `/admin/components` | Gestión de componentes |
| `/admin/equipment-templates` | Plantillas de equipo |
| `/admin/users` | Gestión de usuarios |
| `/admin/company` | Perfil de empresa |
| `/admin/conflicts` | Conflictos de sincronización |
| `/admin/ai-config` | Configuración de IA |
| `/admin/task-templates` | Plantillas de tareas |
| `/inventory/reports` | Lista de órdenes completadas para generar informes |
| `/tecnico` | Dashboard del técnico |
| `/tecnico/orden/[id]` | Detalle de orden para técnico |

### Componentes clave

| Componente | Propósito |
|------------|-----------|
| `wizard/wizard.tsx` | Wizard multi-paso para crear órdenes |
| `table/data-table.tsx` | Tabla genérica con TanStack Table |
| `admin/execution-report-modal.tsx` | Modal con datos de ejecución móvil |
| `admin/conflicts-manager.tsx` | Gestor de conflictos de sync |
| `reports/report-detail-page.tsx` | Editor/vista previa de informe oficial |
| `reports/report-viewer-modal.tsx` | Modal de vista previa de informe |
| `reports/ai-refinement-card.tsx` | Refinamiento de notas con IA |
| `reports/pdf/report-pdf-document.tsx` | Documento PDF con @react-pdf |

---

## 5. App iOS — SchindlerField

### Arquitectura

- **Offline-first**: todas las mutaciones se escriben localmente en SwiftData y se sincronizan en segundo plano
- **State machines**: `LocalWorkOrder` (`downloaded → inProgress → completedPendingSync → synced/conflict`), `LocalUpload`, `LocalPendingMutation`
- **DI**: `AppModel` como singleton observable que inyecta todos los servicios

### Módulos

| Módulo | Archivos clave | Propósito |
|--------|---------------|-----------|
| Auth | `AuthService.swift`, `LoginView.swift` | Login email/password, refresh, Keychain |
| Today | `TodayView.swift` | Órdenes asignadas con pull-to-refresh |
| Orders | `WorkOrderDetailView.swift`, `OrdersRepository.swift` | Detalle de orden + ejecución |
| Execution | `ExecutionStore.swift`, `ExecutionValidator.swift`, `TaskFormView.swift` | State machine de ejecución, validación, formulario de tareas |
| Materials | `MaterialsEditor.swift` | Anotaciones de materiales |
| Evidence | `PhotoCaptureService.swift`, `SignaturePadView.swift`, `FileStore.swift` | Fotos y firmas |
| Sync | `SyncEngine.swift`, `MutationQueue.swift`, `UploadPipeline.swift` | Sincronización completa |
| Calendar | `CalendarView.swift` | Calendario mensual/semanal con órdenes |
| Profile | `ProfileView.swift` | Info del técnico, estado de sync |
| Location | `LocationService.swift` | GPS con timeout y fallback a justificación manual |

### Flujo de sincronización

```
UploadPipeline (fotos/firmas)
    → MutationQueue (mutaciones pendientes)
        → POST /api/mobile/v1/sync/push
    → SyncEngine.pullNow()
        → GET /api/mobile/v1/sync/pull?cursor=N
    → OrdersRepository.apply(PullResponse)
```

---

## 6. Sistema de Informes

### Estructura del informe PDF (7 secciones)

| Sección | Contenido |
|---------|-----------|
| Header | Logo Schindler, bloques "De" y "Para" |
| I | Información del cliente |
| II | Características técnicas del ascensor |
| III | **Correctivo**: dispositivos de seguridad / **Emergencia**: resumen del servicio |
| IV | Observaciones del equipo |
| V | Panel fotográfico (hasta 4 fotos) |
| Cierre | Texto legal, repuestos originales, línea de emergencia |
| Firma | Firma digital + nombre y cargo |
| Footer | Datos de empresa + numeración de página |

### Flujo de generación

1. Admin selecciona orden completada → `/inventory/reports/[id]`
2. Editor con 3 pestañas: **IA** (refinar notas), **Editar** (campos del informe), **Firma** (subir firma)
3. Vista previa en vivo en formato A4
4. Generación PDF vía `POST /api/reports/[id]/pdf` → `@react-pdf/renderer` → PDF binario

### Refinamiento con IA

- Notas del técnico → IA (OpenRouter/OpenAI) → 2 variantes: "Profesional Ejecutiva" y "Explicativa Cliente"
- Sistema prompt corporativo configurable en `ai_settings`
- Fallback a formateo local si no hay API key

---

## 7. Autenticación y Seguridad

### Web (admin)

- Sesiones basadas en cookies (`web_sessions`)
- `token_hash` único, expiración, `revoked_at`
- Guards: `requireAdminRequest()`, `requireTechnicianOrAdminForOrder()`

### Mobile (técnicos)

- Login con email + password (hashed con bcrypt-style)
- Sesiones con `accessToken` + `refreshToken`
- Tokens almacenados en Keychain iOS
- Auto-refresh 60s antes de expirar
- Logout invalida sesión server-side y limpia datos locales

---

## 8. Tests

### Web (Vitest) — 30+ archivos

| Categoría | Archivos | Propósito |
|-----------|----------|-----------|
| Auth | `web-session.test.ts`, `admin-guards.test.ts`, `login-timing.test.ts` | Sesiones web, guards, seguridad |
| Mobile | `auth-routes.test.ts`, `pull-route.test.ts`, `push-route.test.ts`, `upload-routes.test.ts`, `work-order-route.test.ts`, etc. | API mobile completa |
| Servicios | `auth-service.test.ts`, `pull-service.test.ts`, `push-service.test.ts`, `work-order-service.test.ts`, `upload-service.test.ts` | Lógica de negocio |
| DB | `mobile-v1-schema.test.ts` | Schema e idempotencia |
| Reports | `plan4-reports.test.ts` | Sistema de informes |
| Admin | `plan3-admin.test.ts` | Funcionalidades admin |

### iOS (XCTest) — 10 archivos

`AuthServiceTests`, `ExecutionValidatorTests`, `MobileDTODecodingTests`, `MutationQueueTests`, `OrdersRepositoryTests`, `SyncEngineTests`, `UploadPipelineTests`, etc.

---

## 9. Datos de Demo

- **2 clientes**: Edificio Central, Torre Empresarial
- **1 centro de costo**: Edificio Central - Torre A
- **1 equipo**: Ascensor completo con especificaciones
- **2 componentes**: Motor Principal, Panel de Control
- **2 usuarios**: admin@schindler.com (ADMIN), tecnico@schindler.com (TECHNICIAN)
- **2 planes**: Plan Mensual, Plan Bimestral
- **5 tipos equipo**: Escalera, MontaCoches, MontaCargas, Pasajeros/Salvaescaleras, Camilleros
- **3 órdenes demo**: 1 emergencia completada, 1 correctivo en progreso, 1 correctivo pendiente
- **10 plantillas de tareas**: 5 para correctivo, 5 para emergencia

---

## 10. Diagrama de Relaciones

```
client ──< cost_center ──< equipment ──< equipment_components >── components
  │                          │                                    │
  │                          │                               component_tasks
  │                          │
  ├──< work_orders           │                               ai_settings
  │      │                   │
  │      ├──< work_order_attachments                       task_templates
  │      ├──< work_order_tasks ──< work_order_task_responses │
  │      ├──< work_order_materials                           │
  │      ├──< work_order_signatures                         └────< work_order_tasks
  │      ├──< work_order_conflicts
  │      ├──< reports
  │      ├──< mobile_change_log
  │      └──< mobile_uploads
  │
  ├──< users ──< mobile_sessions
  │         └──< web_sessions
  │         └──< audit_events
  │
  ├── maintenance_plans ──< equipment
  ├── type_equipment ──< equipment
  ├── model ──< equipment
  ├── operation_mode ──< equipment
  ├── environment ──< equipment
  └── control_type ──< equipment

  Standalone: company_profile, processed_mutations, mobile_sync_locks
```
