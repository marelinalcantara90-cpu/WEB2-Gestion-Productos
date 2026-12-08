const Database = require('better-sqlite3');
const path = require('node:path');
const fs = require('node:fs');

// Relative DB_PATH values are resolved from this project directory.
const configuredPath = process.env.DB_PATH;
const rutaDB = configuredPath
  ? path.resolve(__dirname, configuredPath)
  : path.join(__dirname, 'datos', 'productos.db');

fs.mkdirSync(path.dirname(rutaDB), { recursive: true });
const db = new Database(rutaDB);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function agregarColumnaSiFalta(tabla, columna, definicion) {
  const columnas = db.prepare(`PRAGMA table_info(${tabla})`).all();
  if (!columnas.some((item) => item.name === columna)) {
    db.exec(`ALTER TABLE ${tabla} ADD COLUMN ${columna} ${definicion}`);
  }
}

// Version 1 creates the current schema. The additive checks also migrate the
// older schema used by previous copies of this project without deleting data.
const migrarEsquema = db.transaction(() => {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      usuario TEXT NOT NULL UNIQUE,
      clave TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS productos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      descripcion TEXT,
      precio REAL NOT NULL,
      existencia INTEGER NOT NULL DEFAULT 0,
      fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS sesiones (
      sid TEXT PRIMARY KEY,
      sess TEXT NOT NULL,
      expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sesiones_expires_idx ON sesiones(expires);
  `);

  agregarColumnaSiFalta('productos', 'descripcion', 'TEXT');
  agregarColumnaSiFalta('productos', 'existencia', 'INTEGER NOT NULL DEFAULT 0');
  agregarColumnaSiFalta('productos', 'fecha_creacion', 'DATETIME');
  db.exec(`
    UPDATE productos SET fecha_creacion = CURRENT_TIMESTAMP WHERE fecha_creacion IS NULL;
    CREATE TRIGGER IF NOT EXISTS productos_fecha_creacion_default
    AFTER INSERT ON productos
    WHEN NEW.fecha_creacion IS NULL
    BEGIN
      UPDATE productos SET fecha_creacion = CURRENT_TIMESTAMP WHERE id = NEW.id;
    END;
  `);
  db.pragma('user_version = 1');
});
migrarEsquema();

console.log(`Base de datos preparada: ${rutaDB}`);
module.exports = db;
