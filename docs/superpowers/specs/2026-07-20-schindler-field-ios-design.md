# Schindler Field para iOS — Diseño del MVP

Fecha: 2026-07-20

## 1. Objetivo

Crear una aplicación nativa para iPhone, distribuida inicialmente por TestFlight, que permita a los técnicos de Schindler consultar y ejecutar órdenes de trabajo (OTs) asignadas. El técnico podrá trabajar sin conexión, capturar respuestas, fotos, repuestos, ubicación y firma, y sincronizar el resultado cuando recupere internet.

La aplicación reemplazará la vista web actual de técnicos. El sistema Next.js continuará siendo la interfaz de administración.

## 2. Alcance del MVP

### Incluido

- Inicio de sesión con correo y contraseña.
- Consulta de OTs asignadas al técnico.
- Pantallas Hoy, Calendario de solo lectura y Perfil/Sincronización.
- Descarga local de OTs, tareas y datos relacionados.
- Inicio y finalización de OT con fecha, hora y geolocalización.
- Formulario guiado por tareas generadas automáticamente.
- Respuestas de tipo sí/no, texto, número y selección.
- Fotografías requeridas por configuración de la tarea.
- Observaciones generales.
- Registro de repuestos o componentes utilizados y cantidad, sin control de stock.
- Firma obligatoria del cliente o responsable, con nombre del firmante.
- Finalización offline y sincronización posterior.
- Detección de conflictos cuando una OT fue cancelada, reasignada o modificada mientras el técnico estaba offline.
- Revisión administrativa de conflictos sin descartar el trabajo del técnico.

### Fuera del MVP

- Integración real con SAP.
- Creación o reprogramación de OTs desde el iPhone.
- Gestión de inventario, almacenes o existencias.
- Aplicación Android.
- Notificaciones push.
- Edición de una OT después de que el servidor confirme su finalización.

## 3. Plataforma y estructura

- Cliente: SwiftUI nativo, mínimo iOS 17.
- Persistencia local: SwiftData para OTs, tareas, respuestas, repuestos y operaciones pendientes.
- Archivos locales: Application Support para fotografías y firmas pendientes.
- Secretos de sesión: Keychain.
- Transferencias: URLSession, incluyendo cargas de archivos desde disco.
- Backend: Next.js 16 con Route Handlers exclusivos para la aplicación móvil.
- Datos centrales: Turso.
- Archivos centrales: Cloudflare R2.
- Proyecto iOS: `ios/SchindlerField/` dentro del repositorio actual.

La aplicación nunca recibirá `TURSO_TOKEN`, claves de R2 ni acceso directo a esas plataformas.

## 4. Arquitectura

### Aplicación iOS

La app se divide en unidades con responsabilidades claras:

- `Auth`: login, renovación y cierre de sesión.
- `Orders`: consulta local de OTs y detalles.
- `Execution`: ciclo de vida, tareas, respuestas y validación.
- `Evidence`: cámara, compresión, almacenamiento y firma.
- `Materials`: componentes/repuestos utilizados.
- `Location`: captura de coordenadas, precisión y permisos.
- `Sync`: descarga incremental, cola de mutaciones, cargas y conflictos.
- `Core`: red, Keychain, SwiftData, observabilidad y configuración.

Las vistas leen primero desde SwiftData. La red actualiza el almacén local; no alimenta las pantallas directamente. Esto mantiene la app operativa cuando la conexión desaparece.

### Backend móvil

El backend expone una API separada y versionada bajo `/api/mobile/v1`. Toda solicitud requiere una sesión válida y valida que la OT pertenezca al técnico autenticado.

Responsabilidades:

- Autenticación y sesiones revocables.
- Filtrado de OTs por técnico.
- Creación automática de tareas al crear una OT.
- Sincronización incremental por cursor.
- Mutaciones idempotentes mediante `mutation_id` generado por el dispositivo.
- Control de revisiones para detectar conflictos.
- Preparación y confirmación de cargas a R2.
- Finalización atómica de la OT.

## 5. Modelo de datos

Se conserva el modelo actual de clientes, centros de costo, equipos, componentes, usuarios, OTs y adjuntos. `work_orders` incorpora `component_id` y `action_type`, corrigiendo la pérdida actual de ambos valores al crear correctivas. También incorpora `server_revision`, `updated_at` y un `review_status` separado del estado operativo.

### Plantillas

`component_tasks` se migra a una estructura de plantillas que puede asociarse a un componente, a un tipo de OT o a un tipo de emergencia:

- tipo de respuesta;
- obligatoriedad;
- opciones permitidas;
- necesidad y categoría de foto;
- orden de presentación;
- versión de plantilla;
- prioridad de coincidencia.

Para una correctiva se prioriza la plantilla específica del componente. Para una emergencia sin componente se utiliza la plantilla del tipo de emergencia y, como último nivel, la plantilla general del tipo de OT. Mientras SAP no esté integrado, administración gestionará estas plantillas. En el futuro SAP podrá alimentar la misma estructura.

### Copia dentro de la OT

Al crear una OT, el backend copia la plantilla vigente a `work_order_tasks`. La copia es inmutable respecto a futuros cambios de plantilla y contiene el texto y reglas que recibió el técnico.

`work_order_task_responses` guarda la respuesta, observación, fecha y dispositivo. Los adjuntos requeridos se relacionan con la tarea correspondiente.

### Repuestos

`work_order_materials` registra:

- OT;
- componente del catálogo;
- código SAP copiado;
- cantidad;
- acción realizada;
- observación opcional.

No se descuentan existencias.

### Firma y ejecución

La firma se guarda como evidencia asociada a la OT junto con nombre del firmante, fecha y hora. La OT conserva inicio y fin, ubicación de ambos eventos, información básica del dispositivo, revisión del servidor y estado de sincronización.

### Seguridad y sincronización

- `mobile_sessions`: tokens con expiración, renovación y revocación.
- `processed_mutations`: identificadores ya procesados para evitar duplicados.
- `work_order_conflicts`: instantánea del cambio incompatible y motivo de revisión; activa `review_status = pending` sin forzar un valor nuevo dentro del estado operativo de la OT.
- `server_revision` y `updated_at`: control de concurrencia por OT.

Las contraseñas dejarán de almacenarse o compararse en texto plano y se migrarán a hashes seguros antes de habilitar la API móvil.

## 6. API móvil

Endpoints principales:

- `POST /api/mobile/v1/auth/login`
- `POST /api/mobile/v1/auth/refresh`
- `POST /api/mobile/v1/auth/logout`
- `GET /api/mobile/v1/sync/pull?cursor=...`
- `POST /api/mobile/v1/sync/push`
- `POST /api/mobile/v1/uploads/prepare`
- `POST /api/mobile/v1/uploads/confirm`

`sync/pull` entrega cambios desde el cursor anterior. El primer acceso descarga todas las OTs activas asignadas y las completadas de los últimos 30 días.

`sync/push` recibe un lote ordenado de mutaciones. Cada una contiene `mutation_id`, OT, revisión base, tipo, fecha original y contenido. Repetir el mismo lote no duplica respuestas, materiales, estados o evidencias.

Las fotografías y firmas se cargan desde archivos locales. Solo después de confirmar la carga se publica su metadato y se permite borrar el archivo local.

## 7. Flujo del técnico

### Login y preparación

1. El técnico inicia sesión online la primera vez.
2. El token se guarda en Keychain.
3. Se descargan sus OTs y plantillas copiadas.
4. Las pantallas pasan a leer desde la base local.

### Navegación

- `Hoy`: próxima OT y lista priorizada de asignadas.
- `Calendario`: agenda mensual/semanal de solo lectura.
- `Perfil`: identidad, última sincronización, operaciones pendientes, reintento y cierre de sesión.
- `Detalle OT`: cliente, dirección, equipo, componente, riesgos, instrucciones y estado.

### Ejecución

1. El técnico abre una OT descargada.
2. Pulsa `Iniciar OT`.
3. La app registra fecha/hora y mejor ubicación disponible.
4. Completa tareas en orden, con validación inmediata.
5. Agrega repuestos utilizados, observaciones y evidencias.
6. Captura la firma y nombre del responsable.
7. Revisa un resumen.
8. Pulsa `Finalizar OT`.
9. La app valida requisitos y cierra el borrador local.
10. Si hay internet sincroniza; si no, muestra `Completada · pendiente de envío`.

Una OT enviada y confirmada queda en modo de solo lectura.

## 8. Reglas de validación

- La firma y el nombre del firmante son obligatorios.
- Una foto solo es obligatoria cuando la tarea lo especifica.
- Toda tarea obligatoria requiere una respuesta válida.
- Cantidades de repuestos deben ser mayores que cero.
- La app intenta obtener GPS al iniciar y finalizar.
- Si GPS no está disponible o el permiso fue negado, el técnico debe escribir una justificación y la OT queda marcada para revisión.
- Los archivos se escriben a disco antes de registrarlos como pendientes.
- La finalización local no depende de tener internet.

## 9. Sincronización y conflictos

La sincronización se ejecuta al iniciar sesión, abrir la app, volver al primer plano, recuperar conectividad, hacer pull-to-refresh y mediante una oportunidad de tarea en segundo plano.

Orden de envío:

1. inicio de OT y ubicación;
2. respuestas y observaciones;
3. repuestos;
4. fotografías y firma;
5. finalización.

Cada operación conserva su fecha original. Los reintentos usan retroceso exponencial y nunca eliminan datos antes de una confirmación explícita del servidor.

Si administración canceló, reasignó o alteró materialmente la OT desde la revisión base, el servidor conserva la ejecución recibida y crea un conflicto. La OT mantiene su estado operativo del servidor y aparece con `review_status = pending` para administración; no se sobreescribe silenciosamente ni se bloquea la evidencia del técnico.

## 10. Errores y estados visibles

- Sin conexión: franja discreta y contenido local disponible.
- Cambios pendientes: contador y estado por OT.
- Carga en progreso: porcentaje de cada evidencia.
- Error recuperable: acción `Reintentar` sin volver a llenar el formulario.
- Sesión vencida: renovación automática; si falla, se solicita login sin borrar borradores.
- Espacio insuficiente: se impide tomar una nueva foto y se explica cómo liberar espacio.
- Conflicto: explicación clara y confirmación de que el trabajo fue conservado.

## 11. Diseño visual

El sistema adopta el lenguaje visual aprobado:

- fondos gris muy claro y tarjetas blancas;
- radios amplios y jerarquía tipográfica fuerte;
- rojo Schindler para acciones principales y urgencias;
- negro para acciones neutras de alta prioridad;
- azul solo para estados informativos o correctivas;
- controles táctiles de al menos 44 puntos;
- navegación inferior con máximo tres destinos;
- etiquetas visibles, feedback inmediato y compatibilidad con Dynamic Type;
- soporte de modo claro en el MVP, preparado para modo oscuro posterior.

## 12. Seguridad

- HTTPS obligatorio.
- Tokens de acceso cortos y refresh tokens revocables en Keychain.
- Autorización por técnico en cada endpoint, no solo en la interfaz.
- Contraseñas con hash seguro y comparación de tiempo constante.
- Validación de tipo, tamaño y propiedad de evidencias.
- Límites de solicitud y auditoría de eventos sensibles.
- No se registran contraseñas, tokens, firmas completas ni contenido privado en logs.

## 13. Pruebas y aceptación

### Cliente iOS

- Pruebas unitarias de validadores, máquina de estados, cola e idempotencia local.
- Pruebas de repositorios con SwiftData en memoria.
- Pruebas de interfaz del flujo completo de OT.
- Pruebas en modo avión: iniciar, responder, fotografiar, firmar, finalizar, cerrar/reabrir y sincronizar.
- Pruebas de interrupción durante carga y recuperación posterior.

### Backend

- Autorización: un técnico no puede leer o modificar OTs ajenas.
- Idempotencia: repetir mutaciones o confirmaciones no duplica datos.
- Conflictos: cancelación o reasignación conserva la ejecución y abre revisión.
- Finalización atómica: no completa si faltan requisitos confirmados.
- Migración de contraseñas y regresión de login administrativo.

### Criterio de aceptación del MVP

Un técnico puede descargar una OT, activar modo avión, completar todas sus tareas con fotos, repuestos, GPS y firma, cerrar y volver a abrir la app sin perder información, recuperar internet y enviar exactamente una ejecución completa visible para administración.

## 14. Entrega

La primera entrega se prueba en simulador y dispositivo físico. Después se genera una build firmada para TestFlight. La integración con SAP se abordará en una fase posterior sustituyendo la entrada manual de OTs y plantillas, sin cambiar el contrato que consume la aplicación.
