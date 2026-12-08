
const Database = require('better-sqlite3');
const path = require('path');

// Crear o abrir la base de datos
const db = new Database(
    path.join(__dirname, 'datos', 'productos.db')
);

// Crear tabla de usuarios
db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        usuario TEXT NOT NULL UNIQUE,
        clave TEXT NOT NULL
    )
`);

// Crear tabla de productos
db.exec(`
    CREATE TABLE IF NOT EXISTS productos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nombre TEXT NOT NULL,
        descripcion TEXT,
        precio REAL NOT NULL,
        existencia INTEGER NOT NULL DEFAULT 0,
        fecha_creacion DATETIME DEFAULT CURRENT_TIMESTAMP
    )
`);

console.log('Base de datos y tablas preparadas correctamente');

module.exports = db;
