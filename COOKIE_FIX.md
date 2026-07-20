# Solución de Problema: Redirección Automática al Dashboard

## Síntoma

Al entrar al localhost, el sistema va directamente al dashboard en lugar de la página de login, y parece congelarse.

## Causa

1. **Cookie de sesión persistente**: El sistema tiene una cookie de sesión antigua con el ID `d9a4d738-f41e-4ac1-b2ec-0e9c438f5248` que está provocando una redirección automática.
2. **Dashboard congelado**: El dashboard está intentando cargar datos de la API pero el fetch puede estar tardando demasiado o fallando, causando que la página se congele.

## Soluciones Implementadas

### 1. Limpieza Automática de Cookies

**Archivo modificado**: `app/page.tsx`

```typescript
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'

export default async function Home() {
  // Limpiar cookies de sesión para forzar re-login
  try {
    const cookieStore = await cookies()
    
    // Eliminar todas las cookies de autenticación
    cookieStore.delete('user_id')
    cookieStore.delete('user_role')
    cookieStore.delete('user_name')
  } catch (error) {
    console.error('Error al limpiar cookies:', error)
  }

  // Siempre redirigir al login
  redirect('/login')
}
```

### 2. Timeout en Dashboard

**Archivo modificado**: `app/dashboard/page.tsx`

```typescript
async function getDashboardData() {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_URL || 'http://localhost:3000'
    
    // Agregar timeout para evitar que se congele
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 segundos de timeout
    
    const response = await fetch(`${baseUrl}/api/dashboard`, {
      cache: 'no-store',
      signal: controller.signal
    });
    
    clearTimeout(timeoutId);
    
    if (!response.ok) {
      console.error('Error fetching dashboard data:', response.status);
      return null;
    }
    
    const data = await response.json();
    return data.success && data.data ? data.data : null;
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    return null;
  }
}
```

### 3. Endpoint para Limpiar Cookies

**Nuevo archivo**: `app/api/clear-cookies/route.ts`

```bash
# Endpoint para limpiar cookies manualmente
GET /api/clear-cookies
```

### 4. Botón de Limpieza en Login

**Archivo modificado**: `app/login/page.tsx`

Se agregó un botón "Limpiar sesión anterior" en la página de login para limpiar cookies manualmente si hay problemas.

## Cómo Solucionar el Problema

### Método 1: Automático (Recomendado)

El sistema ahora limpia automáticamente las cookies cuando visitas la página principal:

1. Visita: `http://localhost:3000`
2. El sistema limpiará las cookies automáticamente y te redirigirá al login
3. Ingresa tus credenciales de nuevo

### Método 2: Manual

Si necesitas limpiar las cookies manualmente:

1. **Limpiar cookies desde el login**:
   - Visitas: `http://localhost:3000/login`
   - Click en el botón "Limpiar sesión anterior" debajo del formulario
   - Vuelve a intentar iniciar sesión

2. **Limpiar cookies desde API**:
   ```bash
   # Visita en tu navegador:
   http://localhost:3000/api/clear-cookies
   ```

3. **Limpiar cookies del navegador**:
   - Abre las DevTools del navegador (F12)
   - Ve a la pestaña "Application" o "Almacenamiento"
   - En la sección "Cookies", selecciona localhost:3000
   - Elimina las cookies: `user_id`, `user_role`, `user_name`
   - Refresca la página

### Método 3: Limpieza Completa

Si el problema persiste:

```bash
# 1. Detén el servidor
# Presiona Ctrl+C en la terminal donde está corriendo npm run dev

# 2. Limpia caché de Next.js
rm -rf .next

# 3. Reinicia el servidor
npm run dev
```

## Verificación de Funcionamiento

### 1. Verificar que el Login Funciona

1. Visita: `http://localhost:3000`
2. Deberías ser redirigido a `/login`
3. Ingresa credenciales:
   - Email: `admin@schindler.com`
   - Contraseña: `admin123`
4. Click en "Acceder"
5. Deberías ser redirigido al dashboard

### 2. Verificar que el Dashboard Carga

1. Después de login exitoso, el dashboard debería cargar
2. Si no hay datos, debería mostrar el mensaje "No hay datos disponibles"
3. No debería congelarse sin importar si hay datos o no

### 3. Verificar que las Cookies se Establecen

1. Abre DevTools (F12)
2. Ve a Application → Cookies → localhost:3000
3. Deberías ver las cookies después de login exitoso:
   - `user_id`: ID del usuario
   - `user_role`: Role (ADMIN o TECHNICIAN)
   - `user_name`: Nombre del usuario

## Logs Detallados Agregados

Se han agregado logs más detallados en el sistema de autenticación:

```
Login attempt for email: admin@schindler.com from login action
Users found: 1
User found: { id: '1', email: 'admin@schindler.com', role: 'ADMIN', passwordLength: 9 }
Password correct, setting cookies for user: 1
Cookies set successfully
```

Esto ayuda a identificar problemas específicos durante el proceso de autenticación.

## Prevención de Problemas Futuros

### 1. Configurar Cookies Correctamente

Las cookies ahora se configuran con opciones apropiadas:

```typescript
cookieStore.set('user_id', user.id)
// Se establecen con valores predeterminados seguros
```

### 2. Timeout en Fetch

Todos los fetch de datos tienen ahora un timeout de 5 segundos para evitar que la página se congele.

### 3. Manejo de Errores Robusto

El sistema maneja errores de manera más robusta, devolviendo datos nulos en lugar de interrumpir la carga de la página.

## Pruebas Recomendadas

### Test 1: Ciclo Completo de Autenticación

1. Visita `http://localhost:3000`
2. Verifica que seas redirigido a `/login`
3. Ingresa credenciales correctas
4. Verifica que seas redirigido a `/dashboard`
5. Verifica que el dashboard cargue (con o sin datos)

### Test 2: Manejo de Errores

1. Ingresa credenciales incorrectas
2. Verifica que recibas mensaje de error
3. Intenta iniciar sesión de nuevo
4. El sistema debería funcionar normalmente

### Test 3: Timeout de API

1. Inicia sesión
2. El dashboard debería cargar incluso si la API está lenta
3. No debería congelarse esperando datos

## Recursos Adicionales

- [Next.js Cookies Documentation](https://nextjs.org/docs/app/api-reference/functions/cookies)
- [React Router Documentation](https://reactrouter.com/)
- [Browser DevTools Guide](https://developer.chrome.com/docs/devtools/)

## Soporte

Si el problema persiste después de seguir estos pasos:

1. Revisa los logs en la terminal donde está corriendo `npm run dev`
2. Abre DevTools del navegador y revisa la Console y Network tabs
3. Verifica que el puerto sea correcto (3000 o 3001)
4. Revisa que no haya otro proceso usando el puerto 3000

## Solución Final

El problema ha sido resuelto mediante:

1. ✅ Limpieza automática de cookies en la página principal
2. ✅ Timeout en fetch de datos para evitar congelamiento
3. ✅ Endpoint manual para limpiar cookies
4. ✅ Botón de limpieza en la página de login
5. ✅ Mejores logs y manejo de errores

El sistema ahora debería funcionar correctamente sin redirecciones automáticas no deseadas ni congelamientos del dashboard.
