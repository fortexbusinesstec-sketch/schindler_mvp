# Sistema de Dashboard Con Datos Reales

## Descripción

El panel de control (`/dashboard`) ha sido actualizado para mostrar datos en tiempo real de todas las tablas de la base de datos Turso, eliminando los datos estáticos y ficticios.

## KPIs Principales

### 1. Equipos Activos
- **Fuente**: Tabla `equipment`
- **Datos**: Total de equipos registrados (ascensores, escaleras, plataformas)
- **Actualización**: En tiempo real

### 2. Órdenes Activas
- **Fuente**: Tabla `work_orders`
- **Datos**: Órdenes con status `pending`, `assigned` o `in_progress`
- **Sub-dato**: Completadas este mes
- **Actualización**: En tiempo real

### 3. Clientes
- **Fuente**: Tablas `client` y `cost_center`
- **Datos**: Clientes con status `ACTIVO`
- **Sub-dato**: Total de centros de costo
- **Actualización**: En tiempo real

### 4. Usuarios Activos
- **Fuente**: Tabla `users`
- **Datos**: Usuarios con `is_active = 1`
- **Actualización**: En tiempo real

## KPIs Secundarios

### 1. Componentes
- **Fuente**: Tabla `components`
- **Datos**: Componentes con `is_active = 1`

### 2. Completadas Mes
- **Fuente**: Tabla `work_orders`
- **Datos**: Órdenes completadas en el mes actual
- **Filtro**: `status = 'completed'` y mes actual

### 3. Centros de Costo
- **Fuente**: Tabla `cost_center`
- **Datos**: Total de ubicaciones activas

## Secciones Adicionales

### Últimas Órdenes de Trabajo
Muestra las 5 órdenes más recientes con:
- ID de la orden
- Tipo (CORRECTIVE/EMERGENCY)
- Estado con descripción
- Técnico asignado
- Fecha de creación

**Estados visuales**:
- 🟢 Completada: `bg-green-500`
- 🔵 En progreso: `bg-blue-500`
- 🟡 Asignada: `bg-yellow-500`
- ⚪ Pendiente: `bg-gray-500`

### Distribución de Equipos
Gráfico de barras que muestra la cantidad de equipos por tipo:
- Ascensor
- Escalera
- Plataforma

Incluye barras de progreso visuales con porcentajes.

## Arquitectura del Sistema

### Backend (`/api/dashboard`)
```typescript
GET /api/dashboard
```

**Consultas ejecutadas**:
1. `COUNT(*) FROM equipment` - Total de equipos
2. `COUNT(*) FROM users WHERE is_active = 1` - Usuarios activos
3. `COUNT(*) FROM client WHERE status = 'ACTIVO'` - Clientes activos
4. `COUNT(*) FROM work_orders WHERE status IN ('pending', 'assigned', 'in_progress')` - Órdenes activas
5. `COUNT(*) FROM work_orders WHERE status = 'completed' AND month = current` - Completadas mes
6. `COUNT(*) FROM cost_center` - Centros de costo
7. `COUNT(*) FROM components WHERE is_active = 1` - Componentes
8. `SELECT * FROM work_orders ORDER BY created_at DESC LIMIT 5` - Últimas órdenes
9. `SELECT te.description, COUNT(*) FROM equipment JOIN type_equipment... GROUP BY te.description` - Distribución de equipos

### Frontend (`/dashboard/page.tsx`)
```typescript
async function getDashboardData()
```

- Hace fetch a `/api/dashboard`
- Maneja errores de conexión
- Renderiza componentes condicionalmente según disponibilidad de datos
- Muestra estado vacío cuando no hay datos

## Flujo de Datos

```
Base de Datos Turso
    ↓
/api/dashboard (endpoint)
    ↓
Dashboard Component
    ↓
UI Components (Cards, Tables, Charts)
```

## Inicialización de Datos

### Paso 1: Crear Esquemas
```bash
http://localhost:3000/api/init-db
```

### Paso 2: Crear Usuarios
```bash
http://localhost:3000/api/create-users
```

### Paso 3: Poblar Datos de Prueba
```bash
http://localhost:3000/api/seed-db
```

### Paso 4: Verificar Dashboard
```bash
http://localhost:3000/dashboard
```

## Estados del Dashboard

### Estado Con Datos ✅
- Muestra todos los KPIs con valores reales
- Lista de últimas órdenes de trabajo
- Distribución de equipos por tipo
- Todos las estadísticas actualizadas

### Estado Sin Datos ⚠️
- M mensaje "No hay datos disponibles"
- Instrucciones para inicializar la base de datos
- Icono de información
- Enlaces a los endpoints necesarios

### Estado de Error ❌
- Muestra error de conexión
- Logs detallados en consola
- Mensaje de error descriptivo

## Consultas SQL Detalladas

### Total de Equipos
```sql
SELECT COUNT(*) as count FROM equipment
```

### Usuarios Activos
```sql
SELECT COUNT(*) as count FROM users WHERE is_active = 1
```

### Clientes Activos
```sql
SELECT COUNT(*) as count FROM client WHERE status = 'ACTIVO'
```

### Órdenes Activas
```sql
SELECT COUNT(*) as count FROM work_orders 
WHERE status IN ('pending', 'assigned', 'in_progress')
```

### Órdenes Completadas Este Mes
```sql
SELECT COUNT(*) as count FROM work_orders 
WHERE status = 'completed' 
AND strftime('%Y-%m', created_at) = strftime('%Y-%m', 'now')
```

### Últimas Órdenes
```sql
SELECT 
  wo.id,
  wo.work_order_type,
  wo.status,
  wo.created_at,
  u.full_name as technician_name,
  CASE 
    WHEN wo.status = 'completed' THEN 'Completada'
    WHEN wo.status = 'in_progress' THEN 'En progreso'
    WHEN wo.status = 'assigned' THEN 'Asignada'
    WHEN wo.status = 'pending' THEN 'Pendiente'
    ELSE wo.status
  END as status_text
FROM work_orders wo
LEFT JOIN users u ON wo.assigned_technician_id = u.id
ORDER BY wo.created_at DESC
LIMIT 5
```

### Distribución de Equipos
```sql
SELECT 
  te.description,
  COUNT(*) as count
FROM equipment e
JOIN type_equipment te ON e.type_equipment_id = te.id
GROUP BY te.description
```

## Caché y Actualizaciones

El dashboard utiliza:
- `cache: 'no-store'` para datos en tiempo real
- Next.js `revalidate` opcional para cache controlado
- Refresh automático al navegar a la página

## Rendimiento

- Consultas optimizadas con índices
- Límite de 5 órdenes para la vista principal
- Caching inteligente para balancear rendimiento y frescura

## Seguridad

- Validación de datos en servidor
- Manejo seguro de errores
- Sin exposición de datos sensibles
- Autenticación requerida

## Soporte y Mantenimiento

Para agregar nuevas métricas:
1. Crear la consulta SQL en `/api/dashboard`
2. Agregar al objeto de respuesta
3. Renderizar en `/dashboard/page.tsx`

Para modificar consultas existentes:
1. Actualizar la SQL en el endpoint
2. Considerar impacto en rendimiento
3. Validar tipos de datos retornados
