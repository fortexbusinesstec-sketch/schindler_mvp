# Sistema de Barra Lateral y Plantilla de Equipos

## Descripción General

Se ha implementado un sistema de navegación con barra lateral (sidebar) que organiza las funcionalidades del sistema en tres grupos principales, además de una vista de Plantilla de Equipos con sistema de tabs.

## Estructura de Navegación

### Grupos del Sidebar

#### 1. Gestión Operativa
- **Dashboard** (`/dashboard`) - Panel de control principal con KPIs en tiempo real
- **Órdenes de Trabajo** (`/orders`) - Gestión de órdenes correctivas y emergencias
- **Equipos** (`/equipment`) - Gestión de equipos registrados
- **Calendario** (`/calendar`) - Calendario de operaciones y mantenimiento

#### 2. Administración
- **Plantilla de Equipos** (`/admin/equipment-templates`) - ⭐ **Vista Principal**
- **Componentes** (`/admin/components`) - Catálogo de componentes/repuestos
- **Planes de Mantenimiento** (`/admin/maintenance-plans`) - Configuración de planes
- **Clientes** (`/admin/clients`) - Gestión de clientes y centros de costo
- **Usuarios** (`/admin/users`) - Control de acceso y usuarios
- **Configuración** (`/admin/settings`) - Configuración general del sistema

#### 3. Inventario
- **Repuestos** (`/inventory/parts`) - Gestión de repuestos
- **Proveedores** (`/inventory/suppliers`) - Directorio de proveedores
- **Informes** (`/inventory/reports`) - Reportes de inventario

## Vista de Plantilla de Equipos

### Ubicación
```
/admin/equipment-templates
```

### Características Principales

#### Sistema de Tabs
- **Tab 1: Tipo de Equipos** - Gestión de categorías de equipos
- **Tab 2: Modelos Schindler** - Gestión de modelos específicos

### Funcionalidades

#### 1. Tipos de Equipos
- **Crear**: Agregar nuevos tipos de equipos (Ascensor, Escalera, Plataforma, etc.)
- **Editar**: Modificar descripciones y estado activo/inactivo
- **Eliminar**: Eliminar tipos de equipos
- **Buscar**: Filtrar por descripción
- **Visualización**: Cards con estado activo e iconos

**Fields**:
- `description` - Nombre/descripción del tipo de equipo
- `active` - Estado (activo/inactivo)

#### 2. Modelos Schindler
- **Crear**: Agregar nuevos modelos (Schindler 3300, 5500, 7000, etc.)
- **Editar**: Modificar descripciones y asignar tipo de equipo
- **Eliminar**: Eliminar modelos
- **Buscar**: Filtrar por descripción o tipo de equipo
- **Asignación**: Relación con tipos de equipos

**Fields**:
- `description` - Nombre/descripción del modelo
- `typeId` - ID del tipo de equipos asociado
- `active` - Estado (activo/inactivo)

## Componentes Implementados

### 1. Sidebar (`components/sidebar/`)

#### `sidebar.tsx`
- `Sidebar` - Contenedor principal
- `SidebarHeader` - Logo y título
- `SidebarContent` - Área de navegación
- `SidebarGroup` - Grupos de items
- `SidebarItem` - Items individuales con iconos
- `SidebarFooter` - Footer con logout

#### `app-sidebar.tsx`
- Componente principal que organiza la navegación
- Manejo de rutas activas
- Iconos de Lucide React
- Lógica de navegación

### 2. Tabs (`components/ui/tabs.tsx`)
- `Tabs` - Contenedor principal
- `TabsList` - Lista de tabs
- `TabsTrigger` - Botones de tabs
- `TabsContent` - Contenido de cada tab

### 3. Plantilla de Equipos (`components/admin/equipment-templates.tsx`)

#### Características
- **Estado local** para datos temporales
- **Dialogs** de creación y edición
- **Búsqueda** en tiempo real
- **Validación** de formularios
- **Estados visuales** (activo/inactivo)
- **Iconos dinámicos** según tipo de equipo

#### Funciones Principales
```typescript
- handleCreateType()     // Crea nuevo tipo de equipo
- handleEditType()       // Edita tipo existente
- handleDeleteType()     // Elimina tipo
- handleCreateModel()    // Crea nuevo modelo
- handleEditModel()      // Edita modelo existente
- handleDeleteModel()    // Elimina modelo
```

## Uso de la Nueva Vista

### Acceder a Plantilla de Equipos

1. **Desde el Dashboard**:
   - Click en "Plantilla de Equipos" en el grupo "Administración"

2. **URL Directa**:
   ```
   http://localhost:3000/admin/equipment-templates
   ```

### Gestión de Tipos de Equipos

#### Crear Nuevo Tipo
1. Click en botón "Agregar Nuevo"
2. El tab actual (Tipos de Equipos) estará seleccionado por default
3. Ingresar descripción (ej: "Ascensor")
4. Click en "Crear Tipo de Equipo"

#### Editar Tipo Existente
1. Click en icono de lápiz en la card del tipo
2. Modificar descripción
3. Click en checkbox para cambiar estado activo
4. Click en "Guardar Cambios"

#### Eliminar Tipo
1. Click en icono de basura en la card
2. Confirmación automática (sin confirmación requerida)
3. Tipo eliminado de la lista

### Gestión de Modelos Schindler

#### Crear Nuevo Modelo
1. Click en botón "Agregar Nuevo"
2. Cambiar al tab "Modelos Schindler"
3. Ingresar descripción (ej: "Schindler 3300")
4. Seleccionar tipo de equipo de la lista dropdown
5. Click en "Crear Modelo"

#### Editar Modelo Existente
1. Click en icono de lápiz en la card del modelo
2. Modificar descripción
3. Cambiar tipo de equipo si es necesario
4. Click en checkbox para cambiar estado activo
5. Click en "Guardar Cambios"

#### Eliminar Modelo
1. Click en icono de basura en la card
2. Modelo eliminado de la lista

## Integración con Base de Datos

### Esquemas Relacionados

#### Tipos de Equipos
```sql
CREATE TABLE type_equipment (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL
);
```

#### Modelos de Equipos
```sql
CREATE TABLE model (
  id TEXT PRIMARY KEY,
  description TEXT NOT NULL
);
```

Notas:
- Actualmente usando estado local (React state)
- Pronto se integrará con endpoints API
- Los datos persistirán en la base de datos Turso

## Diseño Visual

### Colores y Estilos
- **Rojo Corporativo**: `#DC0000` para elementos activos
- **Grises**: `slate-50` a `slate-900` para elementos neutros
- **Verdes**: `green-100` a `green-800` para indicadores de estado
- **Iconos**: Lucide React Library

### Estados Visuales
- **Activo**: Fondo verde con texto verde
- **Inactivo**: Fondo gris con texto gris
- **Tab Activo**: Fondo blanco con sombra
- **Tab Inactivo**: Fondo transparente
- **Sidebar Item Activo**: Fondo rojo claro con punto indicador

### Interacciones
- **Hover**: Efectos sutiles en botones y cards
- **Transiciones**: Cambios suaves de estado
- **Responsive**: Layout adaptable a diferentes tamaños
- **Accesibilidad**: Soporte de teclado y lectores de pantalla

## Estructura de Archivos

```
├── components/
│   ├── admin/
│   │   └── equipment-templates.tsx  # Componente principal
│   ├── sidebar/
│   │   ├── sidebar.tsx              # Componentes de sidebar
│   │   └── app-sidebar.tsx          # Sidebar con navegación
│   └── ui/
│       ├── tabs.tsx                 # Sistema de tabs
│       ├── scroll-area.tsx          # Scroll area
│       └── label.tsx                # Labels de formularios
└── app/
    ├── dashboard/
    │   └── page.tsx                 # Dashboard con sidebar
    └── admin/
        └── equipment-templates/
            └── page.tsx              # Página de plantilla
```

## Funcionalidades Futuras

### Próximas Implementaciones
- [ ] Integración real con API de Turso
- [ ] Persistencia de datos en base de datos
- [ ] Validación de formularios más robusta
- [ ] Carga inicial de datos existentes
- [ ] Exportación/importación de plantillas
- [ ] Historial de cambios
- [ ] Permisos por rol de usuario
- [ ] Bulk actions (edición masiva)
- [ ] Drag & drop para reordenar
- [ ] Búsqueda avanzada con filtros

### Posibles Extensiones
- [ ] Vista de estadísticas de uso de modelos
- [ ] Relación con equipos reales
- [ ] Templates de configuración por modelo
- [ ] Documentación técnica por modelo
- [ ] Imágenes/diagramas por tipo
- [ ] Versionado de modelos
- [ ] Integración con otros módulos

## Solución de Problemas

### Issues Comunes

#### Sidebar no se muestra
- Verificar que el componente esté importado correctamente
- Revisar que el layout tenga estructura correcta
- Confirmar que las rutas estén definidas

#### Tabs no funcionan
- Verificar que el contexto `TabsContext` esté disponible
- Revisar que los valores `value` coincidan entre trigger y content
- Confirmar que el estado local esté actualizándose correctamente

#### Navegación no responde
- Revisar la consola para errores JavaScript
- Verificar que `useRouter` y `usePathname` estén importados
- Confirmar que las rutas estén correctamente definidas

### Debugging
```typescript
// Agregar logs para debugging
console.log('Current pathname:', pathname)
console.log('Selected tab:', selectedTab)
console.log('Types state:', equipmentTypes)
console.log('Models state:', equipmentModels)
```

## Soporte

Para consultas o problemas adicionales:
- Referirse a la documentación de componentes UI
- Revisar las especificaciones de Turso
- Consultar los esquemas de base de datos
- Verificar la configuración de Next.js
