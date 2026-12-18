# SIALU Front

React + TypeScript + Vite con npm. Interfaz de SIALU: monitoreo de Orion y Palo Alto, reporte mensual de disponibilidad, consulta de eventos y catálogos administrativos.

## Ejecutar

En `C:\xampp\htdocs\SIALU\SIALU-api`:

```powershell
C:\xampp\php\php.exe artisan serve --host=127.0.0.1 --port=8000
```

En `C:\xampp\htdocs\SIALU\SIALU-Front`:

```powershell
npm install
npm run dev
```

Abrir http://127.0.0.1:5173. Para compilar: `npm run build` (incluye `tsc --noEmit`).

## Conexión

`src/services/api.ts` centraliza las peticiones a `/api/v1`. Vite reenvía `/api` al backend Laravel. El navegador usa el mismo origen para conservar las cookies de sesión y evitar configuración CORS adicional.

El cliente obtiene el token CSRF antes de escribir y lo renueva después del login. No guarda contraseñas ni tokens en localStorage. Los errores de validación y sesión llegan como `ApiError`, con `status` y `errors`. Una respuesta 419 requiere repetir la acción; no se reenvían escrituras automáticamente.

Para cambiar el backend, copiar `.env.example` a `.env`, ajustar `API_TARGET` y reiniciar Vite. No poner secretos en variables VITE_.

El proxy configurado es de desarrollo. Al desplegar dist, configurar `/api` hacia Laravel bajo el mismo origen y HTTPS; `vite preview` no incluye este proxy.

## Organización de src

- main.tsx y App.tsx: arranque, router y proveedores de sesión y confirmación.
- routes/AppRoutes.tsx: rutas públicas y privadas.
- public/login/: pantalla /login.
- private/: pantallas con sesión (monitoreo, servicios de Orion, reporte mensual, consultas, catálogos, menú lateral y barra superior).
- auth/AuthProvider.tsx: estado de sesión, login y logout compartidos.
- services/api.ts: conexión con Laravel, cookies y CSRF.
- components/: componentes compartidos (listado de catálogos y confirmación).

La carpeta src/public contiene pantallas React; no es la carpeta public de archivos estáticos de Vite. Separar carpetas no sustituye la autorización de Laravel: la API sigue comprobando sesión y permisos.

Para agregar una pantalla, crear su carpeta en src/private, reunir sus componentes en Main.tsx y registrar la ruta en routes/AppRoutes.tsx.

## Comprobaciones

`scripts/check-*.mjs` renderizan componentes reales con datos de ejemplo, sin API ni base de datos:

```powershell
Get-ChildItem scripts/check-*.mjs | ForEach-Object { node $_.FullName }
```
