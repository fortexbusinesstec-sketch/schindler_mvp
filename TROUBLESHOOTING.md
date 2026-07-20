# Instrucciones para Solucionar Problemas de Autenticación

## Problema: "Credenciales Incorrectas"

Si al intentar iniciar sesión recibes el mensaje "Credenciales incorrectas", sigue estos pasos:

### 1. Verificar Conexión a Base de Datos

Primero, verifica que la conexión a Turso esté funcionando:

```bash
# En tu navegador visita:
http://localhost:3000/api/test-db
```

Deberías ver una respuesta JSON con `success: true`.

### 2. Inicializar Base de Datos

Si la base de datos no tiene las tablas creadas:

```bash
# Visita en tu navegador:
http://localhost:3000/api/init-db
```

### 3. Crear Usuarios de Prueba

Si las tablas están creadas pero no hay usuarios:

```bash
# Visita en tu navegador:
http://localhost:3000/api/create-users
```

Esto creará dos usuarios de prueba:
- **Admin**: admin@schindler.com / admin123
- **Técnico**: tecnico@schindler.com / tecnico123

### 4. Verificar Usuarios

Para verificar qué usuarios existen en la base de datos:

```bash
# Visita en tu navegador:
http://localhost:3000/api/test-users
```

Deberías ver los usuarios creados con sus credenciales.

### 5. Probar Login

Con los usuarios creados, intenta iniciar sesión:
1. Ve a `http://localhost:3000/login`
2. Email: `admin@schindler.com`
3. Contraseña: `admin123`

## Problema: Redirección Automática al Dashboard

### Síntoma
- Al entrar al localhost, va directamente al dashboard en lugar de.login
- El dashboard aparece congelado

### Solución Rápida

```bash
# 1. Limpia cookies manualmente
http://localhost:3000/api/clear-cookies

# 2. Visita la página principal
http://localhost:3000

# 3. Intenta iniciar sesión de nuevo
http://localhost:3000/login
```

### Solución desde Login

1. Ve a `http://localhost:3000/login`
2. Encontrarás un botón "Limpiar sesión anterior" debajo del formulario
3. Click en ese botón
4. Intenta iniciar sesión de nuevo

### Solución Completar

```bash
# 1. Detén el servidor (Ctrl+C)

# 2. Limpia caché
rm -rf .next

# 3. Reinicia servidor
npm run dev

# 4. Visita la página principal (limpiará cookies automáticamente)
http://localhost:3000
```

Ver `COOKIE_FIX.md` para más detalles detallados sobre este problema.

## Solución de Problemas Avanzada

### Ver Logs en Consola

Revisa la consola de tu navegador (F12 → Console) para ver:
- Si hay errores de red
- Si las cookies se están estableciendo correctamente
- Si hay errores JavaScript

### Ver Logs del Servidor

En la terminal donde ejecutas `npm run dev`, deberías ver logs como:
```
Login attempt for email: admin@schindler.com
Users found: 1
User found: { id: '1', email: 'admin@schindler.com', role: 'ADMIN' }
Setting cookies for user: 1
Login successful for user: 1
```

### Comprobar Configuración de .env

Asegúrate de que tu archivo `.env` tenga las credenciales correctas de Turso:
```env
TURSO_URL=libsql://schindlermvp-fortex.aws-us-east-1.turso.io
TURSO_TOKEN=tu_token_aqui
```

### Reiniciar Servidor

Si has realizado cambios importantes, reinicia el servidor:
```bash
# Detén el servidor (Ctrl+C) y volver a ejecutar:
npm run dev
```

### 6. Verificar Dashboard

Una vez autenticado, el dashboard debería mostrar datos reales de las tablas:
```bash
http://localhost:3000/dashboard
```

Si no se muestran datos, verifica que:
1. La base de datos esté inicializada
2. Existan datos en las tablas
3. La conexión a Turso esté funcionando

## Problemas con el Dashboard

### "No hay datos disponibles"
Si el dashboard muestra este mensaje:

1. **InicializarBase de Datos**:
```bash
http://localhost:3000/api/seed-db
```

2. **Verificar Datos**:
```bash
http://localhost:3000/api/test-users
http://localhost:3000/api/dashboard
```

3. **Limpiar y Reiniciar** (opcional):
```bash
# Limpia todos los datos
curl -X DELETE http://localhost:3000/api/clean-db

# Vuelve a crear datos de prueba
http://localhost:3000/api/seed-db
```

### KPIs mostrando 0
Si los KPIs aparecen como 0:

1. Verifica que la base de datos tenga datos
2. Revisa los logs del servidor para errores
3. Asegúrate de que las tablas estén correctamente creadas

## Endpoints Disponibles

### Gestión de Base de Datos
- `/api/test-db` - Prueba conexión a base de datos
- `/api/init-db` - Inicializa esquemas de base de datos
- `/api/create-users` - Crea usuarios de prueba
- `/api/seed-db` - Crea todos los datos de prueba
- `/api/test-users` - Lista usuarios existentes
- `/api/clean-db` - Limpia toda la base de datos (DELETE)
- `/api/dashboard` - Obtiene datos para el panel de control

### Autenticación
- `/login` - Página de inicio de sesión
- `/api/login` - Acción de inicio de sesión (POST)
- `/api/logout` - Acción de cierre de sesión
- `/dashboard` - Panel de control principal

## Credenciales de Prueba

### Administrador
- Email: admin@schindler.com
- Contraseña: admin123
- Rol: ADMIN
- Permisos: Acceso completo al sistema

### Técnico  
- Email: tecnico@schindler.com
- Contraseña: tecnico123
- Rol: TECHNICIAN
- Permisos: Acceso limitado a operaciones de campo

## Soporte

Si después de seguir estos pasos continúas con problemas, verifica:
1. Que el archivo `.env` esté correctamente configurado
2. Que Turso esté accesible desde tu ubicación
3. Que no haya bloqueadores de cookies habilitados

Nota: El sistema usa contraseñas en texto plano como fue solicitado, sin encriptación.
