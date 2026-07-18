# Paleta de Colores del Proyecto

El proyecto Schindler Center utiliza una paleta de colores basada en el rojo corporativo (#DC0000), alineada con la identidad visual de Schindler.

## Colores Principales

### Rojo Corporativo
- **Principal**: `#DC0000` (rojo)
- **Background**: `bg-red-600` → `#DC0000`
- **Hover**: `bg-red-700` → `#B30000`
- **Gradients**: `from-red-600` → `#DC0000`, `to-red-800` → `#8A0000`

### Colores de Acento
- **Rojos claros**: 
  - `bg-red-100` → `#FEF2F2`
  - `bg-red-50` → `#FEFEFE`
- **Rojos oscuros**:
  - `bg-red-900` → `#450A0A`
- **Texto rojo**:
  - `text-red-600` → `#DC0000`
  - `text-red-700` → `#B91C1C`
  - `text-red-900` → `#7F1D1D`

### Colores de Sistema (Invariables)
- **Background**: `bg-slate-50`, `bg-white`
- **Texto**: `text-slate-900`, `text-slate-600`, `text-slate-400`
- **Bordes**: `border-slate-200`
- **Sombras**: `shadow-slate-100`

## Uso en Componentes

### 1. Botones
- **Primario**: `bg-red-600 hover:bg-red-700`
- **Link**: `text-red-600 hover:underline`
- **Focus Ring**: `focus:ring-red-500`

### 2. Inputs
- **Border Focus**: `focus:border-red-400`
- **Focus Ring**: `focus:ring-red-500/10`
- **Focus Text**: `group-focus-within:text-red-600`

### 3. Cards y Dialogs
- **Icon Background**: `bg-red-100`
- **Icon Color**: `text-red-600`
- **Shadows**: `shadow-red-100`

### 4. Login Page
- ** Background Ornaments**: `bg-red-100` con blur
- **Accent Bar**: Gradiente `red-600` → `red-700` → `red-800`
- **Logo Animation**: `bg-red-500/10` → `bg-red-500/20`

## Tailwind Classes Correspondientes

```css
/* Rojos principales */
.bg-red-500 → #EF4444
.bg-red-600 → #DC0000  ← ROJO CORPORATIVO
.bg-red-700 → #B91C1C
.bg-red-800 → #991B1B
.bg-red-900 → #7F1D1D

/* Rojos claros */
.bg-red-50 → #FEF2F2
.bg-red-100 → #FEE2E2

/* Texto rojo */
.text-red-600 → #DC0000
.text-red-700 → #B91C1C
.text-red-900 → #7F1D1D

/* Bordes rojos */
.border-red-200 → #FECACA
.border-red-400 → #F87171

/* Sombras rojas */
.shadow-red-100 → rgba(220, 0, 0, 0.1)
```

## Contraste y Accesibilidad

La paleta cumple con los requisitos de accesibilidad WCAG:

- **AA**: Contraste mínimo de 4.5:1 para texto normal
- **AAA**: Alto contraste de 7:1 para texto importante

### Ejemplos de Accesibilidad

```tsx
// ✅ Buen contraste - Texto blanco sobre rojo oscuro
<div className="bg-red-600 text-white">Texto accesible</div>

// ✅ Buen contraste - Texto rojo oscuro sobre blanco
<div className="text-red-900 bg-white">Texto accesible</div>

// ⚠️ Medio contraste - Texto rojo sobre blanco claro
<div className="text-red-600 bg-red-50">Usar con cuidado</div>
```

## Uso Recomendado

### Para Acciones Principales
```tsx
<Button className="bg-red-600 hover:bg-red-700">
  Acción Principal
</Button>
```

### Para Información Importante
```tsx
<Card className="border-red-200">
  <CardContent className="bg-red-50">
    <p className="text-red-900">Información importante</p>
  </CardContent>
</Card>
```

### Para Estados de Éxito
```tsx
<div className="text-green-600">
  ¡Operación exitosa!
</div>
```

### Para Estados de Error
```tsx
<div className="text-red-600">
  Error en la operación
</div>
```

## Migración de Azul a Rojo

Todos los componentes anteriormente azules han sido migrados:

| Anterior (Azul) | Nuevo (Rojo) | Uso |
|---------------|-------------|-----|
| `bg-blue-600` | `bg-red-600` | Botones principales |
| `text-blue-600` | `text-red-600` | Links y textos destacados |
| `bg-blue-100` | `bg-red-100` | Icon backgrounds |
| `ring-blue-500` | `ring-red-500` | Focus rings |
| `shadow-blue-100` | `shadow-red-100` | Sombras sutiles |

## Personalización

Para personalizar los colores, modifica las clases de Tailwind:

```tsx
// Ejemplo: Usar un tono diferente de rojo
<Button className="bg-red-500 hover:bg-red-600">
  Botón personalizado
</Button>

// Ejemplo: Usar un color completamente diferente
<Button className="bg-purple-600 hover:bg-purple-700">
  Botón alternativo
</Button>
```

## Recursos de Diseño

- **Tailwind Default Red Palette**: Documentación oficial de Tailwind CSS
- **Color Contrast Checker**: Herramientas para verificar accesibilidad
- **Schindler Brand Guidelines**: Lineamientos corporativos de Schindler
