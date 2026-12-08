require("dotenv").config();

const express = require("express");
const session = require("express-session");
const path = require("node:path");
const db = require("./db-sqlite");
const { crearHash, verificar } = require("./seguridad");
const SQLiteSessionStore = require("./session-store-sqlite");

const app = express();
const PORT = process.env.PORT || 3000;

if (process.env.NODE_ENV === "production" && !process.env.SESSION_SECRET) {
  throw new Error("Configura SESSION_SECRET antes de iniciar en producción.");
}
if (process.env.NODE_ENV === "production" && (!process.env.ADMIN_USER || !process.env.ADMIN_PASS)) {
  throw new Error("Configura ADMIN_USER y ADMIN_PASS antes de iniciar en producción.");
}

app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

app.use(session({
  name: "gestion_productos_sid",
  secret: process.env.SESSION_SECRET || "clave-local-web2-cambiar-en-produccion",
  store: new SQLiteSessionStore(db),
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 1000 * 60 * 60 * 4
  }
}));

function soloConSesion(req, res, next) {
  if (!req.session.usuario) return res.redirect("/login");
  next();
}

function validarProducto(datos) {
  const nombre = String(datos.nombre || "").trim();
  const descripcion = String(datos.descripcion || "").trim();
  const precio = Number(datos.precio);
  const existencia = Number(datos.existencia);

  if (!nombre) return { error: "El nombre del producto es obligatorio." };
  if (nombre.length > 100) return { error: "El nombre no puede superar 100 caracteres." };
  if (descripcion.length > 500) return { error: "La descripción no puede superar 500 caracteres." };
  if (!Number.isFinite(precio) || precio <= 0) {
    return { error: "El precio debe ser un número mayor que cero." };
  }
  if (!Number.isInteger(existencia) || existencia < 0) {
    return { error: "La existencia debe ser un número entero igual o mayor que cero." };
  }

  return { producto: { nombre, descripcion, precio, existencia } };
}

app.get("/", (req, res) => {
  res.redirect(req.session.usuario ? "/dashboard" : "/login");
});

app.get("/login", (req, res) => {
  if (req.session.usuario) return res.redirect("/dashboard");
  res.render("login", { error: null });
});

app.post("/login", async (req, res, next) => {
  try {
    const usuario = String(req.body.usuario || "").trim();
    const clave = String(req.body.clave || "");

    if (!usuario || !clave) {
      return res.status(400).render("login", {
        error: "Escribe tu usuario y contraseña."
      });
    }

    const administrador = db
      .prepare("SELECT id, usuario, clave FROM usuarios WHERE usuario = ?")
      .get(usuario);

    if (!administrador || !(await verificar(clave, administrador.clave))) {
      return res.status(401).render("login", {
        error: "Usuario o contraseña incorrectos."
      });
    }

    req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.usuario = administrador.usuario;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.redirect("/dashboard");
      });
    });
  } catch (error) {
    next(error);
  }
});

app.post("/logout", soloConSesion, (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("gestion_productos_sid");
    res.redirect("/login");
  });
});

app.get("/dashboard", soloConSesion, (req, res) => {
  const totalProductos = db.prepare(
    "SELECT COUNT(*) AS total FROM productos"
  ).get().total;

  const totalExistencias = db.prepare(
    "SELECT COALESCE(SUM(existencia), 0) AS total FROM productos"
  ).get().total;

  const productosAgotados = db.prepare(
    "SELECT COUNT(*) AS total FROM productos WHERE existencia = 0"
  ).get().total;

  const productosStockBajo = db.prepare(
    "SELECT COUNT(*) AS total FROM productos WHERE existencia BETWEEN 1 AND 5"
  ).get().total;

  const productos = db.prepare(
    "SELECT * FROM productos ORDER BY id DESC LIMIT 5"
  ).all();

  res.render("dashboard", {
    usuario: req.session.usuario,
    totalProductos,
    totalExistencias,
    productosAgotados,
    productosStockBajo,
    productos
  });
});

app.get("/productos", soloConSesion, (req, res) => {
  const busqueda = String(req.query.busqueda || "").trim();
  let productos;

  if (busqueda) {
    const patron = `%${busqueda}%`;
    productos = db.prepare(`
      SELECT * FROM productos
      WHERE nombre LIKE ? OR descripcion LIKE ?
      ORDER BY id DESC
    `).all(patron, patron);
  } else {
    productos = db.prepare("SELECT * FROM productos ORDER BY id DESC").all();
  }

  res.render("productos", {
    usuario: req.session.usuario,
    productos,
    busqueda,
    mensaje: req.query.mensaje || null
  });
});

app.get("/productos/nuevo", soloConSesion, (req, res) => {
  res.render("formulario-producto", {
    usuario: req.session.usuario,
    producto: null,
    error: null,
    accion: "/productos/nuevo",
    titulo: "Registrar producto"
  });
});

app.post("/productos/nuevo", soloConSesion, (req, res) => {
  const resultado = validarProducto(req.body);

  if (resultado.error) {
    return res.status(400).render("formulario-producto", {
      usuario: req.session.usuario,
      producto: req.body,
      error: resultado.error,
      accion: "/productos/nuevo",
      titulo: "Registrar producto"
    });
  }

  const { nombre, descripcion, precio, existencia } = resultado.producto;
  db.prepare(`
    INSERT INTO productos (nombre, descripcion, precio, existencia)
    VALUES (?, ?, ?, ?)
  `).run(nombre, descripcion, precio, existencia);

  res.redirect("/productos?mensaje=Producto%20registrado%20correctamente");
});

app.get("/productos/editar/:id", soloConSesion, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).send("ID inválido.");

  const producto = db.prepare("SELECT * FROM productos WHERE id = ?").get(id);
  if (!producto) return res.status(404).send("Producto no encontrado.");

  res.render("formulario-producto", {
    usuario: req.session.usuario,
    producto,
    error: null,
    accion: `/productos/editar/${id}`,
    titulo: "Editar producto"
  });
});

app.post("/productos/editar/:id", soloConSesion, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).send("ID inválido.");

  const existente = db.prepare("SELECT id FROM productos WHERE id = ?").get(id);
  if (!existente) return res.status(404).send("Producto no encontrado.");

  const resultado = validarProducto(req.body);
  if (resultado.error) {
    return res.status(400).render("formulario-producto", {
      usuario: req.session.usuario,
      producto: { id, ...req.body },
      error: resultado.error,
      accion: `/productos/editar/${id}`,
      titulo: "Editar producto"
    });
  }

  const { nombre, descripcion, precio, existencia } = resultado.producto;
  db.prepare(`
    UPDATE productos
    SET nombre = ?, descripcion = ?, precio = ?, existencia = ?
    WHERE id = ?
  `).run(nombre, descripcion, precio, existencia, id);

  res.redirect("/productos?mensaje=Producto%20actualizado%20correctamente");
});

app.post("/productos/eliminar/:id", soloConSesion, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).send("ID inválido.");

  const resultado = db.prepare("DELETE FROM productos WHERE id = ?").run(id);
  if (resultado.changes === 0) return res.status(404).send("Producto no encontrado.");
  res.redirect("/productos?mensaje=Producto%20eliminado%20correctamente");
});

app.use((req, res) => {
  res.status(404).render("404", { usuario: req.session?.usuario || null });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).render("500", { usuario: req.session?.usuario || null });
});

async function iniciar() {
  const usuario = String(process.env.ADMIN_USER || "admin").trim();
  const clave = process.env.ADMIN_PASS || "Demo2026*";
  if (!usuario || !clave) throw new Error("ADMIN_USER y ADMIN_PASS no pueden estar vacíos.");

  const hash = await crearHash(clave);
  const existe = db.prepare("SELECT id FROM usuarios WHERE usuario = ?").get(usuario);
  if (existe) {
    db.prepare("UPDATE usuarios SET clave = ? WHERE id = ?").run(hash, existe.id);
    console.log(`Credenciales de administrador sincronizadas: ${usuario}`);
  } else {
    db.prepare("INSERT INTO usuarios (usuario, clave) VALUES (?, ?)")
      .run(usuario, hash);
    console.log(`Administrador inicial creado: ${usuario}`);
  }

  app.listen(PORT, () => {
    console.log(`Aplicación funcionando en http://localhost:${PORT}`);
  });
}

iniciar().catch((error) => {
  console.error("No se pudo iniciar la aplicación:", error);
  process.exitCode = 1;
});
