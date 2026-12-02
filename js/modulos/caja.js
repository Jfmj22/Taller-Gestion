// Caja: ingresos y egresos del día, venta rápida de mostrador, totales por método de pago.
import { todos } from '../db.js';
import { METODOS_PAGO } from '../constantes.js';
import { h, $, pesos, num, fechaHora, formObj, toast, modal, opciones, vacio, hoyISO, imprimir } from '../ui.js';
import { registrarCaja, moverStock, stockDisponible, registrarActividad } from '../logica.js';
import { esAdmin } from '../sesion.js';
import { icono } from '../iconos.js';

const CATEGORIAS_EGRESO = ['Compras', 'Arriendo', 'Servicios públicos', 'Nómina', 'Transporte', 'Publicidad', 'Otros'];

export async function render(el, ctx, params) {
  const dia = params.dia || hoyISO();
  const [caja, usuarios] = await Promise.all([todos('caja'), todos('usuarios')]);
  const desde = new Date(dia + 'T00:00:00').getTime();
  const hasta = desde + 86400000;
  const movs = caja.filter((c) => c.fecha >= desde && c.fecha < hasta).sort((a, b) => b.fecha - a.fecha);
  const ing = movs.filter((c) => c.tipo === 'ingreso').reduce((s, c) => s + c.valor, 0);
  const egr = movs.filter((c) => c.tipo === 'egreso').reduce((s, c) => s + c.valor, 0);
  const porMetodo = METODOS_PAGO.map((mt) => {
    const i = movs.filter((c) => c.metodo === mt && c.tipo === 'ingreso').reduce((s, c) => s + c.valor, 0);
    const e = movs.filter((c) => c.metodo === mt && c.tipo === 'egreso').reduce((s, c) => s + c.valor, 0);
    return { mt, i, e, neto: i - e };
  }).filter((x) => x.i || x.e);

  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Caja</h1><input type="date" id="dia" value="${dia}" max="${hoyISO()}"></div>
      <div class="acciones-cab">
        <button class="btn" id="egreso">− Egreso</button>
        <button class="btn" id="ingreso">+ Ingreso</button>
        <button class="btn primario" id="venta">${icono('caja')} Venta rápida</button>
      </div>
    </div>
    <div class="tarjetas">
      <div class="tarjeta dato" style="--c:#16a34a"><span>Ingresos</span><strong>${pesos(ing)}</strong></div>
      <div class="tarjeta dato" style="--c:#dc2626"><span>Egresos</span><strong>${pesos(egr)}</strong></div>
      <div class="tarjeta dato" style="--c:var(--primario)"><span>Neto del día</span><strong>${pesos(ing - egr)}</strong></div>
    </div>
    ${porMetodo.length ? `<div class="tarjeta"><h3>Por método de pago</h3><table class="tabla compacta"><thead><tr><th>Método</th><th class="num">Entró</th><th class="num">Salió</th><th class="num">Neto</th></tr></thead>
      <tbody>${porMetodo.map((x) => `<tr><td>${x.mt}</td><td class="num">${pesos(x.i)}</td><td class="num">${pesos(x.e)}</td><td class="num"><strong>${pesos(x.neto)}</strong></td></tr>`).join('')}</tbody></table>
      <div class="acciones izq"><button class="btn" id="cierre">${icono('imprimir')} Imprimir cierre del día</button></div></div>` : ''}
    <div class="titulo-seccion"><h2>Movimientos</h2></div>
    <div class="tarjeta tabla-envoltura"><table class="tabla"><thead><tr><th>Hora</th><th>Concepto</th><th>Categoría</th><th>Método</th><th>Usuario</th><th class="num">Valor</th></tr></thead>
    <tbody>${movs.map((c) => `<tr><td>${fechaHora(c.fecha)}</td><td>${h(c.concepto)}</td><td>${h(c.categoria || '')}</td><td>${h(c.metodo)}</td><td>${h(usuarios.find((u) => u.id === c.usuarioId)?.nombre || '')}</td>
      <td class="num ${c.tipo === 'egreso' ? 'rojo' : 'verde'}">${c.tipo === 'egreso' ? '−' : '+'}${pesos(c.valor)}</td></tr>`).join('') || `<tr><td colspan="6">${vacio('Sin movimientos este día')}</td></tr>`}</tbody></table></div>`;

  $('#dia', el).onchange = (e) => ctx.ir('caja', { dia: e.target.value });
  $('#ingreso', el).onclick = () => manual(ctx, 'ingreso');
  $('#egreso', el).onclick = () => manual(ctx, 'egreso');
  $('#venta', el).onclick = () => venta(ctx);
  if ($('#cierre', el)) $('#cierre', el).onclick = () => imprimir(`
    <div class="recibo"><h2>${h(ctx.config.nombre)} · Cierre de caja</h2><p>${dia}</p>
    <table class="recibo-items"><tr><th>Método</th><th>Entró</th><th>Salió</th><th>Neto</th></tr>
    ${porMetodo.map((x) => `<tr><td>${x.mt}</td><td>${pesos(x.i)}</td><td>${pesos(x.e)}</td><td>${pesos(x.neto)}</td></tr>`).join('')}</table>
    <div class="recibo-totales"><span>Ingresos: <strong>${pesos(ing)}</strong></span><span>Egresos: <strong>${pesos(egr)}</strong></span><span>Neto: <strong>${pesos(ing - egr)}</strong></span></div>
    <div class="firmas"><div>Entrega</div><div>Recibe</div></div></div>`);
  if (!esAdmin()) $('#egreso', el).remove();
}

function manual(ctx, tipo) {
  const m = modal({
    titulo: tipo === 'ingreso' ? 'Registrar ingreso' : 'Registrar egreso', ancho: 480,
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Concepto<input name="concepto" required></label>
      <label>Valor<input name="valor" inputmode="numeric" required></label>
      <label>Método<select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select></label>
      ${tipo === 'egreso' ? `<label class="ancho">Categoría<select name="categoria">${opciones(CATEGORIAS_EGRESO.map((x) => [x, x]))}</select></label>` : '<input type="hidden" name="categoria" value="Otros ingresos">'}
      <div class="acciones ancho"><button class="btn primario">Guardar</button></div></form>`
  });
  $('#f', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    if (num(d.valor) <= 0) return toast('Valor inválido', 'error');
    await registrarCaja({ tipo, concepto: d.concepto, valor: num(d.valor), metodo: d.metodo, categoria: d.categoria });
    await registrarActividad(`Registró ${tipo} de ${pesos(num(d.valor))}: ${d.concepto}`);
    m.cerrar();
    toast('Movimiento registrado');
    ctx.refrescar();
  };
}

async function venta(ctx) {
  const [productos, movimientos] = await Promise.all([todos('productos'), todos('movimientos')]);
  const vendibles = productos.filter((p) => p.activo !== false && ['producto', 'repuesto'].includes(p.tipo));
  if (!vendibles.length) return toast('No hay productos para vender. Créalos en Productos y repuestos.', 'error');
  const m = modal({
    titulo: 'Venta rápida (mostrador)', ancho: 520,
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Producto<select name="productoId">${vendibles.map((p) => `<option value="${p.id}" data-precio="${p.precio}">${h(p.nombre)} · disp. ${stockDisponible(p.id, movimientos)}</option>`).join('')}</select></label>
      <label>Cantidad<input name="cantidad" inputmode="numeric" value="1"></label>
      <label>Precio unitario<input name="precio" inputmode="numeric" value="${vendibles[0].precio || ''}"></label>
      <label class="ancho">Método<select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select></label>
      <div class="totales ancho"><div><span>Total</span><strong id="total"></strong></div></div>
      <div class="acciones ancho"><button class="btn primario">Cobrar</button></div></form>`
  });
  const f = $('#f', m.el);
  const calc = () => { $('#total', m.el).textContent = pesos(num(f.cantidad.value) * num(f.precio.value)); };
  f.productoId.onchange = () => { f.precio.value = f.productoId.selectedOptions[0].dataset.precio || ''; calc(); };
  f.oninput = calc;
  calc();
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(f);
    const cant = num(d.cantidad);
    const p = vendibles.find((x) => x.id === d.productoId);
    if (cant <= 0) return;
    const mov = await moverStock(p.id, -cant, 'venta', null, 'Venta de mostrador');
    await registrarCaja({ tipo: 'ingreso', concepto: `Venta: ${cant} × ${p.nombre}`, valor: cant * num(d.precio), metodo: d.metodo, refId: mov.id, categoria: 'Ventas' });
    await registrarActividad(`Vendió ${cant} × ${p.nombre}`);
    m.cerrar();
    toast('Venta registrada');
    ctx.refrescar();
  };
}
