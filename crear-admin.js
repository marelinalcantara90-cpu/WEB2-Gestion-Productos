
const bcrypt = require('bcrypt');
const db = require('./db-sqlite');

// Datos del administrador
const usuario = 'admin';
const clave = 'Admin12345';

// Proteger la contraseña
const hash = bcrypt.hashSync(clave, 10);

// Registrar administrador
const existe = db.prepare(
    'SELECT id FROM usuarios WHERE usuario = ?'
).get(usuario);

if (!existe) {
    db.prepare(
        'INSERT INTO usuarios (usuario, clave) VALUES (?, ?)'
    ).run(usuario, hash);

    console.log('Administrador creado correctamente');
} else {
    console.log('El administrador ya existe');
}

db.close();
