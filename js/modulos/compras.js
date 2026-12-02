// Compras y proveedores: registrar mercancía que entra al inventario.
import { todos, guardar } from '../db.js';
import { METODOS_PAGO } from '../constantes.js';
import { h, $, $$, pesos, num, fecha, formObj, toast, modal, opciones, vacio } from '../ui.js';
import { moverStock, registrarCaja, registrarActividad } from '../logica.js';
import { icono } from '../iconos.js';

export async function render(el, ctx, params) {
  const [compras, proveedores, productos] = await Promise.all([todos('compras'), todos('proveedores'), todos('productos')]);
  const pestaña = params.tab === 'proveedores' ? 'proveedores' : 'compras';
  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Compras y proveedores</h1></div>
      <div class="acciones-cab">
        <button class="btn" id="nuevo-prov">${icono('mas')} Proveedor</button>
        <button class="btn primario" id="nueva">${icono('mas')} Registrar compra</button>
      </div>
    </div>
    <div class="pestanas">
      <a href="#/compras" class="${pestaña === 'compras' ? 'activa' : ''}">Compras</a>
      <a href="#/compras?tab=proveedores" class="${pestaña === 'proveedores' ? 'activa' : ''}">Proveedores (${proveedores.length})</a>
    </div>
    <div class="tarjeta tabla-envoltura" id="contenido"></div>`;

  const cont = $('#contenido', el);
  if (pestaña === 'compras') {
    cont.innerHTML = `<table class="tabla"><thead><tr><th>Fecha</th><th>Proveedor</th><th>Artículos</th><th>Factura</th><th class="num">Total</th></tr></thead><tbody>
      ${compras.sort((a, b) => b.fecha - a.fecha).map((c) => `<tr><td>${fecha(c.fecha)}</td><td>${h(proveedores.find((p) => p.id === c.proveedorId)?.nombre || '—')}</td>
        <td>${h(c.items.map((i) => `${i.cantidad} × ${productos.find((p) => p.id === i.productoId)?.nombre || '?'}`).join(', '))}</td><td>${h(c.factura || '')}</td><td class="num">${pesos(c.total)}</td></tr>`).join('')
        || `<tr><td colspan="5">${vacio('No hay compras registradas')}</td></tr>`}</tbody></table>`;
  } else {
    cont.innerHTML = `<table class="tabla"><thead><tr><th>Proveedor</th><th>NIT</th><th>Teléfono</th><th>Qué vende</th></tr></thead><tbody>
      ${proveedores.map((p) => `<tr class="clic" data-prov="${p.id}"><td><strong>${h(p.nombre)}</strong></td><td>${h(p.nit || '')}</td><td>${h(p.telefono || '')}</td><td>${h(p.notas || '')}</td></tr>`).join('')
        || `<tr><td colspan="4">${vacio('No hay proveedores')}</td></tr>`}</tbody></table>`;
    cont.onclick = (e) => {
      const tr = e.target.closest('[data-prov]');
      if (tr) editarProveedor(ctx, proveedores.find((p) => p.id === tr.dataset.prov));
    };
  }
  $('#nuevo-prov', el).onclick = () => editarProveedor(ctx, {});
  $('#nueva', el).onclick = () => {
    if (!productos.length) return toast('Primero crea los artículos en Productos y repuestos', 'error');
    nuevaCompra(ctx, proveedores, productos);
  };
}

function editarProveedor(ctx, p) {
  const m = modal({
    titulo: p.id ? 'Editar proveedor' : 'Nuevo proveedor',
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Nombre<input name="nombre" required value="${h(p.nombre)}"></label>
      <label>NIT<input name="nit" value="${h(p.nit)}"></label>
      <label>Teléfono<input name="telefono" value="${h(p.telefono)}"></label>
      <label class="ancho">Qué le compramos / notas<input name="notas" value="${h(p.notas)}"></label>
      <div class="acciones ancho"><button class="btn primario">Guardar</button></div></form>`
  });
  $('#f', m.el).onsubmit = async (e) => {
    e.preventDefault();
    await guardar('proveedores', { ...p, ...formObj(e.target) });
    m.cerrar();
    toast('Proveedor guardado');
    ctx.ir('compras', { tab: 'proveedores' });
  };
}

function nuevaCompra(ctx, proveedores, productos) {
  const activos = productos.filter((p) => p.activo !== false);
  const fila = () => `<div class="linea-compra">
    <select name="productoId">${opciones(activos.map((p) => [p.id, p.nombre]))}</select>
    <input name="cantidad" inputmode="numeric" placeholder="Cant." class="input-corto">
    <input name="costo" inputmode="numeric" placeholder="Costo unit." class="input-corto">
    <button type="button" class="btn-icono" data-quitar>✕</button></div>`;
  const m = modal({
    titulo: 'Registrar compra', ancho: 700,
    cuerpo: `<form id="f">
      <div class="rejilla">
        <label>Proveedor<select name="proveedorId"><option value="">Sin proveedor</option>${opciones(proveedores.map((p) => [p.id, p.nombre]))}</select></label>
        <label>N° factura<input name="factura"></label>
      </div>
      <h3>Artículos</h3>
      <div id="lineas">${fila()}</div>
      <button type="button" class="btn" id="otra">${icono('mas')} Otra línea</button>
      <div class="rejilla">
        <label class="check"><input type="checkbox" name="pagado" checked> Se pagó desde la caja</label>
        <label>Método<select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select></label>
      </div>
      <div class="totales"><div><span>Total</span><strong id="total">$ 0</strong></div></div>
      <div class="acciones"><button class="btn primario">Guardar compra</button></div></form>`
  });
  const f = $('#f', m.el);
  const leer = () => $$('.linea-compra', m.el).map((l) => ({
    productoId: l.querySelector('[name=productoId]').value,
    cantidad: num(l.querySelector('[name=cantidad]').value),
    costo: num(l.querySelector('[name=costo]').value)
  })).filter((i) => i.productoId && i.cantidad > 0);
  const total = () => leer().reduce((s, i) => s + i.cantidad * i.costo, 0);
  f.oninput = () => { $('#total', m.el).textContent = pesos(total()); };
  $('#otra', m.el).onclick = () => $('#lineas', m.el).insertAdjacentHTML('beforeend', fila());
  $('#lineas', m.el).onclick = (e) => {
    if (e.target.closest('[data-quitar]') && $$('.linea-compra', m.el).length > 1) e.target.closest('.linea-compra').remove();
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const items = leer();
    if (!items.length) return toast('Agrega al menos un artículo con cantidad', 'error');
    const d = formObj(f);
    const c = await guardar('compras', { fecha: Date.now(), proveedorId: d.proveedorId || null, factura: d.factura, items, total: total(), usuarioId: ctx.usuario.id });
    for (const i of items) {
      await moverStock(i.productoId, i.cantidad, 'compra', c.id, d.factura ? 'Factura ' + d.factura : 'Compra');
      const p = productos.find((x) => x.id === i.productoId);
      if (p && i.costo) { p.costo = i.costo; await guardar('productos', p); }
    }
    if (d.pagado && c.total > 0) {
      const prov = proveedores.find((p) => p.id === d.proveedorId)?.nombre;
      await registrarCaja({ tipo: 'egreso', concepto: 'Compra' + (prov ? ' a ' + prov : ''), valor: c.total, metodo: d.metodo, refId: c.id, categoria: 'Compras' });
    }
    await registrarActividad(`Registró compra por ${pesos(c.total)}`);
    m.cerrar();
    toast('Compra registrada y stock actualizado');
    ctx.refrescar();
  };
}
