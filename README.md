# Gestión de Productos

Aplicación web para administrar productos con Node.js, Express, EJS y SQLite.

## Requisitos e inicio

- Node.js 22.13 o superior y npm.
- Ejecuta los comandos desde la carpeta del proyecto que contiene `package.json`.

```powershell
npm install
Copy-Item .env.example .env
npm start
```

Abre <http://localhost:3000>. En una instalación nueva, el administrador se crea al iniciar:

- Usuario: `admin`
- Contraseña: `Demo2026*`

Configura `ADMIN_USER` y `ADMIN_PASS` en `.env` o en las variables del alojamiento. En cada inicio, la app sincroniza esas credenciales con la cuenta configurada y conserva los productos. Las claves se guardan con `scrypt`.

## Base de datos y migraciones

Por defecto la aplicación crea `datos/productos.db` junto al código. `DB_PATH` permite elegir otra ruta; las rutas relativas se resuelven desde la carpeta del proyecto. El programa crea la carpeta cuando hace falta.

El esquema se versiona con `PRAGMA user_version`. Al iniciar se crean las tablas y se agregan columnas faltantes de forma aditiva, conservando los registros existentes. Las modificaciones futuras del esquema deben añadirse como una nueva migración en `db-sqlite.js`; editar un `CREATE TABLE IF NOT EXISTS` por sí solo no cambia una tabla que ya existe.

Las sesiones también se guardan en SQLite y sobreviven reinicios del servidor. Las tablas de sesiones y sus vencimientos se limpian durante el uso.

## Configuración

Copia `.env.example` a `.env` y configura:

- `PORT`: puerto HTTP (por defecto `3000`).
- `SESSION_SECRET`: secreto largo y aleatorio; obligatorio cuando `NODE_ENV=production`.
- `ADMIN_USER` y `ADMIN_PASS`: credenciales del administrador; se sincronizan en cada inicio.
- `DB_PATH`: ruta opcional al archivo SQLite.

No subas `.env` ni la base de datos a Git. En Render u otro alojamiento, el disco local puede ser efímero; configura un disco persistente y asigna su ruta a `DB_PATH` si necesitas conservar los datos entre despliegues.

## Funciones

- Inicio y cierre de sesión con rutas privadas.
- Panel con estadísticas y productos recientes.
- Listado, búsqueda, registro, edición y eliminación.
- Validación en el servidor y consultas SQL parametrizadas.

El repositorio Git de esta entrega está dentro de `WEB2-Gestion-Productos`. Esa carpeta contiene una copia alineada de la aplicación para que también se pueda ejecutar o desplegar desde allí. Cada copia usa su propia carpeta `datos` si no se configura `DB_PATH`.
