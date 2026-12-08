
const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcrypt');
const db = require('./db-sqlite');

const app = express();

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: process.env.SESSION_SECRET || 'clave-temporal-web2',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax'
    }
}));

// Proteger las rutas privadas
function verificarSesion(req, res, next) {
    if (!req.session.usuario) {
        return res.redirect('/login');
    }
    next();
}

// Página de inicio
app.get('/', (req, res) => {
    res.redirect('/login');
});

// Mostrar formulario de login
app.get('/login', (req, res) => {
    if (req.session.usuario) {
        return res.redirect('/dashboard');
    }

    res.render('login', { error: null });
});

// Procesar inicio de sesión
app.post('/login', async (req, res) => {
    const { usuario, clave } = req.body;

    try {
        const administrador = db.prepare(
            'SELECT * FROM usuarios WHERE usuario = ?'
        ).get(usuario);

        if (!administrador) {
            return res.status(401).render('login', {
                error: 'Usuario o contraseña incorrectos'
            });
        }

        const coincide = await bcrypt.compare(
            clave,
            administrador.clave
        );

        if (!coincide) {
            return res.status(401).render('login', {
                error: 'Usuario o contraseña incorrectos'
            });
        }

        req.session.usuario = administrador.usuario;

        res.redirect('/dashboard');

    } catch (error) {
        console.error(error);
        res.status(500).send('Error al iniciar sesión');
    }
});

// Panel principal
app.get('/dashboard', verificarSesion, (req, res) => {

    const totalProductos = db.prepare(
        'SELECT COUNT(*) AS total FROM productos'
    ).get().total;

    const totalExistencias = db.prepare(
        'SELECT COALESCE(SUM(existencia), 0) AS total FROM productos'
    ).get().total;

    const productos = db.prepare(
        'SELECT * FROM productos ORDER BY id DESC LIMIT 5'
    ).all();

    res.render('dashboard', {
        usuario: req.session.usuario,
        totalProductos,
        totalExistencias,
        productos
    });
});

// Cerrar sesión
app.post('/logout', verificarSesion, (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});




app.get('/productos', verificarSesion, (req, res) => {

    const busqueda = (req.query.busqueda || '').trim();

    let productos;

    if (busqueda) {
        productos = db.prepare(`
            SELECT * FROM productos
            WHERE nombre LIKE ? OR descripcion LIKE ?
            ORDER BY id DESC
        `).all(`%${busqueda}%`, `%${busqueda}%`);
    } else {
        productos = db.prepare(
            'SELECT * FROM productos ORDER BY id DESC'
        ).all();
    }

    res.render('productos', {
        productos: productos,
        mensaje: req.query.mensaje || null,
        busqueda: busqueda
    });

});


// MOSTRAR FORMULARIO DE REGISTRO
app.get('/productos/nuevo', verificarSesion, (req, res) => {
    res.render('formulario-producto', {
        producto: null,
        error: null
    });
});

// REGISTRAR PRODUCTO
app.post('/productos/nuevo', verificarSesion, (req, res) => {
    const { nombre, descripcion, precio, existencia } = req.body;

    const precioNumero = Number(precio);
    const existenciaNumero = Number(existencia);

    if (
        !nombre || !nombre.trim() ||
        !Number.isFinite(precioNumero) || precioNumero <= 0 ||
        !Number.isInteger(existenciaNumero) || existenciaNumero < 0
    ) {
        return res.status(400).render('formulario-producto', {
            producto: null,
            error: 'Completa los campos correctamente.'
        });
    }

    db.prepare(`
        INSERT INTO productos
        (nombre, descripcion, precio, existencia)
        VALUES (?, ?, ?, ?)
    `).run(
        nombre.trim(),
        descripcion || '',
        precioNumero,
        existenciaNumero
    );

    res.redirect('/productos?mensaje=Producto+registrado');
});

// MOSTRAR FORMULARIO DE EDICIÓN
app.get('/productos/editar/:id', verificarSesion, (req, res) => {
    const producto = db.prepare(
        'SELECT * FROM productos WHERE id = ?'
    ).get(req.params.id);

    if (!producto) {
        return res.status(404).send('Producto no encontrado');
    }

    res.render('formulario-producto', {
        producto,
        error: null
    });
});

// ACTUALIZAR PRODUCTO
app.post('/productos/editar/:id', verificarSesion, (req, res) => {
    const producto = db.prepare(
        'SELECT * FROM productos WHERE id = ?'
    ).get(req.params.id);

    if (!producto) {
        return res.status(404).send('Producto no encontrado');
    }

    const { nombre, descripcion, precio, existencia } = req.body;

    const precioNumero = Number(precio);
    const existenciaNumero = Number(existencia);

    if (
        !nombre || !nombre.trim() ||
        !Number.isFinite(precioNumero) || precioNumero <= 0 ||
        !Number.isInteger(existenciaNumero) || existenciaNumero < 0
    ) {
        return res.status(400).render('formulario-producto', {
            producto: { ...producto, nombre, descripcion, precio, existencia },
            error: 'Verifica los datos ingresados.'
        });
    }

    db.prepare(`
        UPDATE productos
        SET nombre = ?, descripcion = ?, precio = ?, existencia = ?
        WHERE id = ?
    `).run(
        nombre.trim(),
        descripcion || '',
        precioNumero,
        existenciaNumero,
        req.params.id
    );

    res.redirect('/productos?mensaje=Producto+actualizado');
});

// ELIMINAR PRODUCTO
app.post('/productos/eliminar/:id', verificarSesion, (req, res) => {
    db.prepare(
        'DELETE FROM productos WHERE id = ?'
    ).run(req.params.id);

    res.redirect('/productos?mensaje=Producto+eliminado');
});

// INICIAR SERVIDOR
console.log('RUTAS CRUD DE PRODUCTOS CARGADAS');
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Servidor funcionando en http://localhost:${PORT}`);
});