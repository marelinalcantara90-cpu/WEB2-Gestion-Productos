const crypto = require("node:crypto");
const { promisify } = require("node:util");

const scrypt = promisify(crypto.scrypt);

async function crearHash(clave) {
  const sal = crypto.randomBytes(16).toString("hex");
  const hash = await scrypt(String(clave), sal, 64);
  return `${sal}:${hash.toString("hex")}`;
}

async function verificar(clave, guardado) {
  const [sal, hashHex] = String(guardado || "").split(":");
  if (!sal || !hashHex || !/^[a-f0-9]{128}$/i.test(hashHex)) return false;

  const hashGuardado = Buffer.from(hashHex, "hex");
  const prueba = await scrypt(String(clave), sal, 64);
  return hashGuardado.length === prueba.length &&
    crypto.timingSafeEqual(prueba, hashGuardado);
}

module.exports = { crearHash, verificar };
