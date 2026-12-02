// Reglas del negocio compartidas entre módulos: stock, totales, caja, consecutivo, registro de actividad.
import { todos, obtener, guardar } from './db.js';
import { CONFIG_INICIAL } from './constantes.js';
import { sesion } from './sesion.js';

export async function leerConfig() {
  const c = await obtener('config', 'negocio');
  return { ...CONFIG_INICIAL, ...(c || {}) };
}

// ---- Inventario ----
// El stock disponible NO se guarda como un número fijo: se calcula sumando movimientos
// (+ entradas, - salidas). Así, si dos equipos trabajan sin internet, al sincronizar no se pisan.
export function stockDisponible(productoId, movimientos) {
  return movimientos.filter((m) => m.productoId === productoId).reduce((s, m) => s + Number(m.cantidad), 0);
}

export function stockPrestado(productoId, prestamos) {
  return prestamos.filter((p) => p.productoId === productoId && p.estado === 'prestado')
    .reduce((s, p) => s + Number(p.cantidad), 0);
}

export async function moverStock(productoId, cantidad, motivo, refId = null, nota = '') {
  return guardar('movimientos', {
    fecha: Date.now(), productoId, cantidad: Number(cantidad), motivo, refId, nota,
    usuarioId: sesion.usuario?.id || null
  });
}

export async function productosConStockBajo() {
  const [productos, movimientos] = await Promise.all([todos('productos'), todos('movimientos')]);
  return productos.filter((p) => p.activo !== false && Number(p.stockMin) > 0 &&
    stockDisponible(p.id, movimientos) <= Number(p.stockMin));
}

// ---- Préstamos ----
export const prestamoVencido = (p) => p.estado === 'prestado' && p.vence && p.vence < Date.now();

export async function prestamosVencidos() {
  return (await todos('prestamos')).filter(prestamoVencido);
}

// ---- Órdenes ----
export function totalesOrden(o) {
  const items = (o.items || []).reduce((s, i) => s + Number(i.cantidad) * Number(i.precio), 0);
  // Si la orden se cerró sin reparación, el total es el cobro que se definió al cerrarla (puede ser 0)
  const total = o.totalFinal != null ? Number(o.totalFinal) : items + Number(o.manoObra || 0);
  const abonado = (o.abonos || []).reduce((s, a) => s + Number(a.valor), 0);
  return { items, total, abonado, saldo: total - abonado };
}

export async function siguienteNumero() {
  const c = await leerConfig();
  const n = Number(c.consecutivo) || 1;
  c.consecutivo = n + 1;
  await guardar('config', c);
  return (c.prefijo ? c.prefijo + '-' : '') + String(n).padStart(4, '0');
}

export function equipoTexto(e = {}) {
  return [e.tipo, e.marca, e.modelo].filter(Boolean).join(' ');
}

// ---- Caja ----
export async function registrarCaja({ tipo, concepto, valor, metodo = 'Efectivo', refId = null, categoria = '' }) {
  return guardar('caja', {
    fecha: Date.now(), tipo, concepto, valor: Number(valor), metodo, refId, categoria,
    usuarioId: sesion.usuario?.id || null
  });
}

// ---- Actividad (quién hizo qué) ----
export async function registrarActividad(accion) {
  return guardar('actividad', { fecha: Date.now(), usuarioId: sesion.usuario?.id || null, accion });
}

export function telefonoWhatsApp(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (d.length === 10) d = '57' + d;
  return d;
}
