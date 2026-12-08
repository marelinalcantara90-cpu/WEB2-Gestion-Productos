
const express = require('express');
const session = require('express-session');
const path = require('path');
const bcrypt = require('bcrypt');
const db = require('./db-sqlite');

const app = express();

// ==========================================
// CONFIGURACIÓN GENERAL
// ==========================================

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ==========================================
// CONFIGURACIÓN DE SESIONES
// ==========================================

app.use(session({
    secret: process.env.SESSION_SECRET || 'clave-temporal-web2',
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: 'lax'
    }
}));

// ==========================================
// MIDDLEWARE PARA PROTEGER RUTAS
// ==========================================

function verificarSesion(req, res, next) {
    if (!req.session.usuario) {
        return res.redirect('/login');
    }

    next();
}

// ==========================================
// PÁGINA DE INICIO
// ==========================================

app.get('/', (req, res) => {
    res.redirect('/login');
});

// ==========================================
// MOSTRAR LOGIN
// ==========================================

app.get('/login', (req, res) => {

    if (req.session.usuario) {
        return res.redirect('/dashboard');
    }

    res.render('login', {
        error: null
    });
});

// ==========================================
// PROCESAR LOGIN
// ==========================================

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

// ==========================================
// DASHBOARD Y ESTADÍSTICAS
// ==========================================


// DASHBOARD Y ESTADÍSTICAS
app.get('/dashboard', verificarSesion, (req, res) => {
    try {
        // Total de productos registrados
        const totalProductos = db.prepare(`
            SELECT COUNT(*) AS total
            FROM productos
        `).get().total;

        // Total de unidades existentes
        const totalExistencias = db.prepare(`
            SELECT COALESCE(SUM(existencia), 0) AS total
            FROM productos
        `).get().total;

        // Productos agotados
        const productosAgotados = db.prepare(`
            SELECT COUNT(*) AS total
            FROM productos
            WHERE existencia = 0
        `).get().total;

        // Productos con stock bajo
        const productosStockBajo = db.prepare(`
            SELECT COUNT(*) AS total
            FROM productos
            WHERE existencia > 0 AND existencia <= 5
        `).get().total;

        // Últimos cinco productos registrados
        const productos = db.prepare(`
            SELECT *
            FROM productos
            ORDER BY id DESC
            LIMIT 5
        `).all();

        // Enviar todas las variables a dashboard.ejs
        res.render('dashboard', {
            usuario: req.session.usuario,
            totalProductos: totalProductos,
            totalExistencias: totalExistencias,
            productosAgotados: productosAgotados,
            productosStockBajo: productosStockBajo,
            productos: productos
        });

    } catch (error) {
        console.error('Error al cargar el dashboard:', error);
        res.status(500).send('Error al cargar el panel principal');
    }
});


// ==========================================
// CERRAR SESIÓN
// ==========================================

app.post('/logout', verificarSesion, (req, res) => {

    req.session.destroy((error) => {

        if (error) {
            console.error(error);
            return res.status(500).send('Error al cerrar sesión');
        }

        res.redirect('/login');

    });

});

// ==========================================
// LISTAR Y BUSCAR PRODUCTOS
// ==========================================

app.get('/productos', verificarSesion, (req, res) => {

    const busqueda = (req.query.busqueda || '').trim();

    let productos;

    if (busqueda) {

        productos = db.prepare(`
            SELECT *
            FROM productos
            WHERE nombre LIKE ? OR descripcion LIKE ?
            ORDER BY id DESC
        `).all(`%${busqueda}%`, `%${busqueda}%`);

    } else {

        productos = db.prepare(`
            SELECT *
            FROM productos
            ORDER BY id DESC
        `).all();

    }

    res.render('productos', {
        productos: productos,
        mensaje: req.query.mensaje || null,
        busqueda: busqueda
    });

});

// ==========================================
// MOSTRAR FORMULARIO DE REGISTRO
// ==========================================

app.get('/productos/nuevo', verificarSesion, (req, res) => {

    res.render('formulario-producto', {
        producto: null,
        error: null
    });

});

// ==========================================
// REGISTRAR PRODUCTO
// ==========================================

app.post('/productos/nuevo', verificarSesion, (req, res) => {

    const { nombre, descripcion, precio, existencia } = req.body;

    const precioNumero = Number(precio);
    const existenciaNumero = Number(existencia);

    if (
        !nombre ||
        !nombre.trim() ||
        !Number.isFinite(precioNumero) ||
        precioNumero <= 0 ||
        !Number.isInteger(existenciaNumero) ||
        existenciaNumero < 0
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

// ==========================================
// MOSTRAR FORMULARIO DE EDICIÓN
// ==========================================

app.get('/productos/editar/:id', verificarSesion, (req, res) => {

    const producto = db.prepare(`
        SELECT *
        FROM productos
        WHERE id = ?
    `).get(req.params.id);

    if (!producto) {
        return res.status(404).send('Producto no encontrado');
    }

    res.render('formulario-producto', {
        producto: producto,
        error: null
    });

});

// ==========================================
// ACTUALIZAR PRODUCTO
// ==========================================

app.post('/productos/editar/:id', verificarSesion, (req, res) => {

    const producto = db.prepare(`
        SELECT *
        FROM productos
        WHERE id = ?
    `).get(req.params.id);

    if (!producto) {
        return res.status(404).send('Producto no encontrado');
    }

    const { nombre, descripcion, precio, existencia } = req.body;

    const precioNumero = Number(precio);
    const existenciaNumero = Number(existencia);

    if (
        !nombre ||
        !nombre.trim() ||
        !Number.isFinite(precioNumero) ||
        precioNumero <= 0 ||
        !Number.isInteger(existenciaNumero) ||
        existenciaNumero < 0
    ) {

        return res.status(400).render('formulario-producto', {
            producto: {
                ...producto,
                nombre,
                descripcion,
                precio,
                existencia
            },
            error: 'Verifica los datos ingresados.'
        });

    }

    db.prepare(`
        UPDATE productos
        SET nombre = ?,
            descripcion = ?,
            precio = ?,
            existencia = ?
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

// ==========================================
// ELIMINAR PRODUCTO
// ==========================================

app.post('/productos/eliminar/:id', verificarSesion, (req, res) => {

    db.prepare(`
        DELETE FROM productos
        WHERE id = ?
    `).run(req.params.id);

    res.redirect('/productos?mensaje=Producto+eliminado');

});

// ==========================================
// INICIAR SERVIDOR
// ==========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {

    console.log('RUTAS CRUD DE PRODUCTOS CARGADAS');

    console.log(
        `Servidor funcionando en http://localhost:${PORT}`
    );

});
