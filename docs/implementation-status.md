# Estado de implementación — Schindler Field

Última actualización: 2026-07-21

## Reanudación rápida

- Rama activa: `main`.
- **Plan 1 (Backend Móvil) completo**
- **Plan 2 (iOS App Nativa) completo**
- **Plan 3 (Admin Mobile Operations) completo** — Editor de plantillas, cola de conflictos y visor de reporte de ejecución móvil integrados.
- **Plan 4 (Generador de Informes Ejecutivos A4/PDF & Refinamiento IA) completo** — Maquetado A4 en `@react-pdf/renderer` para OTs Correctivas y de Emergencia, refinamiento IA con DeepSeek V3/R1 y GPT-4o, y panel de configuración en `/admin/ai-config`.
- Especificación: `docs/superpowers/specs/2026-07-20-schindler-field-ios-design.md`
- Plan iOS: `docs/superpowers/plans/2026-07-20-schindler-field-ios.md`
- App: `ios/SchindlerField/` — ver `ios/SchindlerField/README.md`

## Decisiones aprobadas

- App exclusivamente iOS, nativa en SwiftUI, mínimo iOS 17.
- Next.js queda para administración; la app reemplaza la vista web de técnicos.
- Los técnicos solo ejecutan OTs asignadas y no pueden crearlas ni reprogramarlas.
- El MVP no integra SAP; administración mantiene plantillas automáticas por componente/tipo de OT.
- Trabajo offline con tareas, textos, valores, opciones, fotos condicionales, repuestos, GPS y firma obligatoria.
- Repuestos sin control de stock.
- Conflictos offline conservan la ejecución y quedan pendientes de revisión administrativa.
- Distribución inicial por TestFlight.
- Turso y R2 solo son accesibles desde el backend; sus secretos nunca llegan al iPhone.

## Estado de tareas del backend (Plan 1)

| Tarea | Estado | Commit | Verificación |
|---|---|---|---|
| 1–10 | Completas (ver historial previo) | merge local en `main` | Suite Vitest / tsc / lint enfocado verdes en cierre Plan 1 |

## Estado de tareas iOS (Plan 2)

| Tarea | Estado | Commit(s) | Verificación |
|---|---|---|---|
| 0. Contrato `template_version` + GPS justification | Completa | `53bfab0` | Backend tests + iOS DTO |
| 1. Scaffold Xcode | Completa | `9825374` | Proyecto abre en Xcode |
| 2. DTOs + HTTP client | Completa | `6aa3922` | MobileDTODecodingTests |
| 3. Auth Keychain | Completa | `a4a05a6` | AuthServiceTests |
| 4. SwiftData + OrdersRepository | Completa | `92ef410` | OrdersRepositoryTests |
| 5. Pull sync | Completa | `843d0c1` | SyncEngineTests (pull) |
| 6. Validator + MutationQueue | Completa | `caf59ce` | ExecutionValidator + MutationQueue tests |
| 7. Upload pipeline | Completa | `e6d23ae` | UploadPipelineTests |
| 8. Location + justification | Completa | `243bec3` | LocationServiceTests |
| 9. Login + tabs | Completa | `09193f0` | UI + smoke |
| 10. Detalle OT + flujo ejecución | Completa; review CLEAN | `35a6439` | `task-10-report.md` |
| 11. Orquestación sync + conflictos | Completa | `b00321f` | 40/40 unit; `task-11-report.md` |
| 12. README + aceptación MVP | Completa | (este commit) | Checklist §13 en README iOS |

## Criterio MVP (spec §13) — checklist

Documentado en `ios/SchindlerField/README.md`:

1. Login técnico de desarrollo.
2. Pull OT asignada con tareas.
3. Modo avión: iniciar → responder → foto → material → firma → finalizar → matar app → reabrir (datos intactos).
4. Red → sync → exactamente una ejecución en servidor.
5. Reasignación → conflicto visible sin pérdida local.

## Línea base conocida

- Xcode `26.0.1`, Swift `6.2`.
- Unit suite iOS: **40/40** (`xcodebuild test`, iPhone 16 simulator) al cierre de Task 11/12.
- Build Next.js base: pasa con Node 22.
- Lint global UI React: errores preexistentes; backend móvil lint enfocado limpio.
- Turso remoto: no migrar hasta confirmar URL/token de desarrollo + backup.

## Próxima acción

smoke testing manual end-to-end de la App iOS contra el Backend/API en entorno de desarrollo.

## Regla de actualización

Después de cada tarea revisada:

1. actualizar la fila con estado, rango de commits y pruebas;
2. registrar decisiones o bloqueos nuevos;
3. reemplazar `Próxima acción` con el siguiente paso concreto;
4. hacer commit del estado para que otra sesión pueda continuar desde Git.

## Bloqueo externo activo

- No se ejecutaron `db:migrate:mobile` ni `hash-user-passwords.ts` contra Turso de producción/desconocido.
- Para autorizar esas mutaciones se requiere confirmar que la URL configurada corresponde a desarrollo y que existe un backup recuperable.
