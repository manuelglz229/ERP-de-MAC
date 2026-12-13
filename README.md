# CatalogLab — Gestor de Catálogos Comerciales (PIM / ERP) y Escáner EAN-13 / QR

Aplicación web construida con React, Vite, TypeScript y Tailwind CSS para gestionar catálogos comerciales, tarifas, proveedores, códigos SKU/EAN-13 (GS1) y consultar fichas de producto mediante cámara (código de barras y QR).

## Modos de ejecución

Al abrir la aplicación se muestran dos modos de acceso:

1. **Modo local (navegador)**: funciona al instante sin cuenta ni base de datos externa (guarda todo en `localStorage`), ideal para demos rápidas o pruebas en un mismo equipo.
2. **Modo normal (Google + Firestore)**: inicia sesión con Google para persistir el catálogo en Firebase Firestore y compartirlo entre ordenador y móvil.

## Despliegue en Vercel desde GitHub

### 1. Subir el proyecto a GitHub

```bash
git init
git add .
git commit -m "Initial commit: CatalogLab ERP & Scanner"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/TU_REPOSITORIO.git
git push -u origin main
```

### 2. Importar en Vercel

1. Entra en [vercel.com/new](https://vercel.com/new) e importa tu repositorio de GitHub.
2. Vercel detectará automáticamente la configuración de `vercel.json`:
   - **Framework Preset**: `Vite`
   - **Build Command**: `npm run build`
   - **Output Directory**: `dist`
3. Pulsa **Deploy**.

### 3. Activar Google Sign-In en tu dominio de Vercel (solo para Modo nube)

Si vas a usar el **Modo normal (Google + Firestore)** desde la URL desplegada en Vercel:

1. Abre [Firebase Console](https://console.firebase.google.com/) → tu proyecto → **Authentication** → **Settings** → **Authorized domains**.
2. Añade el dominio asignado por Vercel (por ejemplo `tu-app.vercel.app`).
3. El **Modo local** y la lectura de códigos de barras/QR funcionan directamente sin configuración adicional (Vercel sirve siempre sobre HTTPS, necesario para acceder a la cámara desde el móvil o portátil).

## Scripts locales

- `npm install` — instala dependencias
- `npm run dev` — servidor de desarrollo en el puerto 3000
- `npm run build` — compilación de producción en `dist/`
- `npm run lint` — comprobación de tipos con `tsc --noEmit`
