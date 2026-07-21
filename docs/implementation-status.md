# Estado de implementación — Schindler Field

Última actualización: 2026-07-20

## Reanudación rápida

- Rama activa: `main` (backend móvil ya fusionado localmente; 42 commits por delante de `origin/main` al momento del merge).
- Objetivo actual: Plan 2 — app SwiftUI Schindler Field.
- Especificación aprobada: `docs/superpowers/specs/2026-07-20-schindler-field-ios-design.md`
- Plan backend (completo): `docs/superpowers/plans/2026-07-20-schindler-mobile-backend.md`
- Plan iOS (listo para ejecutar): `docs/superpowers/plans/2026-07-20-schindler-field-ios.md`
- Skills iOS instaladas en `.agents/skills/`: swiftui-expert, swiftui-pro, swiftdata-pro, swift-testing-pro, xcode-project-setup, ios-networking, ios-accessibility.
- Estrategia: TDD, subagent-driven-development o executing-plans por tarea.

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

## Estado de tareas del backend

| Tarea | Estado | Commit | Verificación |
|---|---|---|---|
| 1. Pruebas y contratos públicos | Completa; revisión limpia | `95cccba` | 4/4 Vitest, TypeScript, lint enfocado y build pasan |
| 2. Esquema móvil idempotente | Completa; revisión limpia tras correcciones | `a37c974`, `88c560a` | 7/7 Vitest y TypeScript pasan; validación SQLite/libSQL local |
| 3. Passwords y tokens seguros | Completa; revisión limpia tras correcciones | `745fae3`, `5ab4e77` | 16/16 Vitest, TypeScript y lint enfocado pasan |
| 4. Autenticación móvil | Completa; revisión limpia tras correcciones | `1388413`, `92f60bd`, `f3fb3c2` | 36/36 Vitest, TypeScript, lint enfocado y build pasan |
| 5. Plantillas y snapshot de tareas | Completa; revisión limpia tras corrección | `16ef9f0`, `5c30d9b` | 43/43 Vitest, TypeScript y build pasan; lint nuevo limpio |
| 6. Sync pull autorizado | Completa; revisión limpia tras correcciones | `2c3cd48`, `10ff81a`, `4888294`, `1cc25f9` | 59/59 Vitest, TypeScript, lint enfocado y build pasan |
| 7. Sync push, idempotencia y conflictos | Completa; revisión limpia tras correcciones de seguridad | `abeec8d`, `d02ccda`, `327443a`, `e6128e9` | 83/83 Vitest, TypeScript, lint enfocado y build pasan |
| 8. Cargas R2 seguras | Completa; revisión limpia tras correcciones de seguridad | `8a978ae`, `9e51556`, `a409148`, `c92a8fc` | 105/105 Vitest, TypeScript, lint enfocado y build pasan |
| 9. Sesión web y cierre de APIs inseguras | Completa; revisión limpia tras cierre integral | `189c89e`, `83a85c2`, `e35c73e` | 153/153 Vitest, TypeScript, lint enfocado y build pasan |
| 10. Migración y flujo end-to-end | Flujo local completo; revisión limpia; migración remota bloqueada por seguridad | `0e7a7cc`, `3104ed0`, `dfee621` | E2E 2/2, suite 155/155, TypeScript, lint backend y build pasan |

## Línea base conocida

- Xcode `26.0.1`, Swift `6.2`.
- Build Next.js base: pasa con Node 22.
- Lint base: falla con 44 errores y 22 advertencias preexistentes en UI React; el usuario autorizó continuar exigiendo que el backend nuevo no agregue errores.
- El shell global mezcla Node `20.11.1` con npm 11. Usar explícitamente:
  - Node: `/Users/estebanmacbook/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node`
  - npm CLI: `/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js`
- El `.env` del worktree es un enlace local ignorado al `.env` del checkout principal. No documentar valores.
- La conexión Turso había respondido previamente `401`; no ejecutar migraciones remotas hasta confirmar que URL/token corresponden a una base de desarrollo.
- `npm audit` reporta 2 vulnerabilidades moderadas preexistentes y Next.js advierte sobre múltiples lockfiles por el worktree; no bloquearon Task 1.

## Commits de preparación

- `23847b3` — especificación de diseño.
- `d7f21dc` — plan del backend móvil.
- `9b861ea` — ignora worktrees y artefactos locales; punto de partida de la rama.

## Próxima acción

Ejecutar el plan iOS `2026-07-20-schindler-field-ios.md` empezando por Task 0 (contrato `template_version` + justificación GPS). Antes de smoke tests contra Turso: confirmar entorno de desarrollo, backup y correr `npm run db:migrate:mobile` + `npm run db:hash-user-passwords`.

## Regla de actualización

Después de cada tarea revisada:

1. actualizar la fila con estado, rango de commits y pruebas;
2. registrar decisiones o bloqueos nuevos;
3. reemplazar `Próxima acción` con el siguiente paso concreto;
4. hacer commit del estado para que otra sesión pueda continuar desde Git.

## Bloqueo externo activo

- No se ejecutaron `db:migrate:mobile` ni `hash-user-passwords.ts` contra Turso.
- Para autorizar esas mutaciones se requiere confirmar que la URL configurada corresponde a desarrollo y que existe un backup recuperable.
- Un build intermedio agotó la conexión de solo lectura hacia Turso durante el prerender de `/admin/clients`; el reintento final completó las 44 páginas correctamente.
- El lint global conserva 41 errores y 16 advertencias heredadas en UI/API antiguas; `lib/mobile`, `lib/auth`, `lib/db`, `app/api/mobile`, `tests` y `scripts` pasan el lint enfocado.
