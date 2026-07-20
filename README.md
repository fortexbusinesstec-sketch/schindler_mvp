# Schindler Center - Sistema de Gestión de Operaciones

Sistema de gestión integral para operaciones de Schindler, desarrollado con Next.js, React y Turso.

## Características

- ✅ Sistema de autenticación moderno y seguro
- ✅ Dashboard con datos en tiempo real de todas las tablas
- ✅ Gestión de usuarios (Administradores y Técnicos)
- ✅ Gestión de clientes y centros de costo
- ✅ Control de equipos (ascensores, escaleras, plataformas)
- ✅ Sistema de órdenes de trabajo (correctivas y emergencias)
- ✅ Interfaz moderna con componentes reutilizables
- ✅ TanStack Table para gestión de datos
- ✅ Componentes Wizard para formularios multipaso
- ✅ Conexión a base de datos Turso
- ✅ Paleta de colores rojo corporativo (#DC0000)
- ✅ Diseño basado en el proyecto Operate
- ✅ KPIs en tiempo real desde la base de datos
- ✅ Distribución de equipos por tipo

## Tecnologías

- **Frontend**: Next.js 16, React 19, TypeScript
- **UI**: Tailwind CSS, Shadcn UI, Framer Motion
- **Base de datos**: Turso (LibSQL)
- **Tablas**: TanStack Table
- **Notificaciones**: Sonner
- **Iconos**: Lucide React

## Instalación

1. Clonar el repositorio
2. Instalar dependencias:
   ```bash
   npm install
   ```

3. Configurar variables de entorno en `.env`:
   ```
   TURSO_URL=libsql://schindlermvp-fortex.aws-us-east-1.turso.io
   TURSO_TOKEN=tu_token_aqui
   ```

4. Ejecutar el servidor de desarrollo:
   ```bash
   npm run dev
   ```

## Inicialización de la Base de Datos

Antes de usar el sistema, debes inicializar la base de datos con los esquemas y datos de prueba:

### Método 1: Automático (Recomendado)

```bash
# Visitar en tu navegador:
http://localhost:3000/api/seed-db
```

### Método 2: Paso a Paso

```bash
# 1. Inicializar solo esquemas
http://localhost:3000/api/init-db

# 2. Crear usuarios de prueba
http://localhost:3000/api/create-users

# 3. Verificar conexión
http://localhost:3000/api/test-db
```

### Método 3: Con curl

```bash
# Inicializar esquemas y datos de prueba
curl http://localhost:3000/api/seed-db

# Solo esquemas
curl http://localhost:3000/api/init-db

# Crear usuarios
curl http://localhost:3000/api/create-users
```

## Usuarios de Prueba

El sistema incluye usuarios de prueba con las siguientes credenciales:

### Administrador
- **Email**: admin@schindler.com
- **Contraseña**: admin123
- **Rol**: ADMIN
- **Permisos**: Acceso completo al sistema

### Técnico
- **Email**: tecnico@schindler.com
- **Contraseña**: tecnico123
- **Rol**: TECHNICIAN
- **Permisos**: Acceso limitado a operaciones de campo

> **Nota**: El sistema utiliza contraseñas en texto plano como se solicitó para este项目.
> **Importante**: Si recibes "Credenciales incorrectas", revisa el archivo `TROUBLESHOOTING.md` para solucionar el problema.

## Dashboard

El panel de control (`/dashboard`) muestra datos en tiempo real de todas las tablas de la base de datos:

### KPIs Principales
- **Equipos Activos**: Total de equipos registrados en el sistema
- **Órdenes Activas**: Órdenes de trabajo en proceso (pending, assigned, in_progress)
- **Clientes**: Total de clientes activos con sus centros de costo
- **Usuarios Activos**: Personal disponible (administradores y técnicos)

### KPIs Secundarios
- **Componentes**: Total de componentes en catálogo activo
- **Completadas Mes**: Órdenes finalizadas en el mes actual
- **Centros de Costo**: Total de ubicaciones activas

### Secciones Adicionales
- **Últimas Órdenes de Trabajo**: Lista de las 5 órdenes más recientes con estado
- **Distribución de Equipos**: Gráfico de equipos por tipo (ascensores, escaleras, plataformas)

Para ver los datos actualizados en el dashboard, primero:
```bash
# Inicializar la base de datos
http://localhost:3000/api/seed-db
```

## Flujo de Autenticación

1. **Página Principal (`/`)**: 
   - Si no hay sesión: Redirige automáticamente a `/login`
   - Si hay sesión: Redirige a `/dashboard`

2. **Login (`/login`)**:
   - Los usuarios ingresan sus credenciales
   - Se validan contra la base de datos Turso
   - Al ser exitoso: Se establecen cookies de sesión y se redirige al dashboard

3. **Dashboard (`/dashboard`)**:
   - Requiere autenticación
   - Muestra el panel de control según el rol del usuario

## Solución de Problemas

Si encuentras problemas de autenticación:

1. Visita `/api/clear-cookies` para limpiar cookies antiguas
2. Inicializa la base de datos visitando `/api/init-db`
3. Crea usuarios visitando `/api/create-users`
4. Revisa los logs del servidor para detalles de autenticación
5. Consulta el archivo `TROUBLESHOOTING.md` para más detalles
6. Lee `COOKIE_FIX.md` para solucionar problemas de redirección automática

## Estructura del Proyecto

```
schindler-center/
├── app/
│   ├── api/
│   │   ├── dashboard/        # Datos del panel de control
│   │   ├── init-db/          # Inicialización de esquemas
│   │   ├── seed-db/          # Datos de prueba
│   │   ├── create-users/     # Creación de usuarios
│   │   ├── clean-db/         # Limpieza de base de datos
│   │   ├── test-db/          # Prueba de conexión
│   │   └── test-users/       # Verificación de usuarios
│   ├── dashboard/            # Panel principal
│   └── login/                # Sistema de autenticación
├── components/
│   ├── table/                # Componente TanStack Table
│   ├── ui/                   # Componentes UI reutilizables
│   └── wizard/               # Componente Wizard
├── lib/
│   ├── db.ts                 # Conexión Turso
│   ├── init-db.ts            # Esquemas de base de datos
│   └── seed-db.ts            # Datos de prueba
├── types/                    # Definiciones de TypeScript
├── README.md                 # Documentación principal
├── DASHBOARD.md              # Guía del dashboard
├── TROUBLESHOOTING.md        # Solución de problemas
└── COLORS.md                 # Documentación de colores
```

## Esquemas de Base de Datos

El sistema implementa los siguientes esquemas:

- **client**: Clientes del sistema
- **cost_center**: Centros de costo (sucursales)
- **type_equipment**: Tipos de equipos
- **model**: Modelos de equipos
- **maintenance_plans**: Planes de mantenimiento
- **equipment**: Equipos (ascensores, escaleras, plataformas)
- **users**: Usuarios del sistema
- **components**: Catálogo de componentes/repuestos
- **work_orders**: Órdenes de trabajo
- **work_order_equipments**: Equipos asociados a órdenes
- **work_order_tasks**: Tareas de las órdenes
- **work_order_task_components**: Componentes usados en tareas
- **work_order_attachments**: Fotos y evidencias

## Componentes UI

### Componentes Reutilizables
- **Button**: Botones con múltiples variantes
- **Input**: Campos de entrada estilizados
- **Card**: Tarjetas para contenido
- **Dialog**: Modales y diálogos
- **Table**: Tablas con TanStack Table

### Componentes Especializados
- **DataTable**: Tabla avanzada con paginación y filtrado
- **Wizard**: Formularios multipaso con validación

## Scripts Disponibles

```bash
# Desarrollo
npm run dev

# Producción
npm run build
npm start

# Linting
npm run lint
```

## Notas Importantes

1. **Seguridad**: Este proyecto utiliza contraseñas en texto plano como se solicitó. Para producción, se recomienda implementar hash de contraseñas con bcrypt o similar.

2. **Base de Datos**: La conexión a Turso está configurada con las credenciales proporcionadas. Asegúrate de mantener el archivo `.env` seguro.

3. **Componentes**: El diseño de los componentes está basado en el proyecto de referencia Operate, manteniendo coherencia visual.

4. **Dashboard**: El panel de control muestra datos en tiempo real de todas las tablas. Consulta `DASHBOARD.md` para más detalles.

5. **Colores**: La paleta de colores está basada en el rojo corporativo (#DC0000). Consulta `COLORS.md` para más información.

## Documentación Adicional

- **[DASHBOARD.md](DASHBOARD.md)** - Guía completa del sistema de dashboard
- **[TROUBLESHOOTING.md](TROUBLESHOOTING.md)** - Solución de problemas y errores comunes
- **[COLORS.md](COLORS.md)** - Documentación de la paleta de colores y uso recomendado

## Desarrollo Futuro

- [ ] Implementar hash de contraseñas
- [ ] Agregar más páginas de gestión
- [ ] Implementar sistema de notificaciones
- [ ] Agregar reportes y estadísticas
- [ ] Implementar gestión de archivos
- [ ] Agregar tests unitarios

## Soporte

Para cualquier pregunta o problema, por favor contacta al equipo de desarrollo.

## Licencia

© {new Date().getFullYear()} Schindler Center. Todos los derechos reservados.
