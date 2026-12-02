// Productos y repuestos: catálogo, stock calculado por movimientos, entradas y ajustes.
import { todos, guardar } from '../db.js';
import { TIPOS_PRODUCTO } from '../constantes.js';
import { h, $, pesos, num, fechaHora, formObj, toast, modal, opciones, vacio, insignia } from '../ui.js';
import { stockDisponible, stockPrestado, moverStock, registrarActividad } from '../logica.js';
import { esAdmin } from '../sesion.js';
import { icono } from '../iconos.js';

const MOTIVOS = { compra: 'Compra', venta: 'Venta', orden: 'Usado en orden', ajuste: 'Ajuste', prestamo: 'Préstamo', devolucion: 'Devolución', perdida: 'Pérdida / daño' };

export async function render(el, ctx, params) {
  const [productos, movimientos, prestamos] = await Promise.all([todos('productos'), todos('movimientos'), todos('prestamos')]);
  const admin = esAdmin();
  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Productos y repuestos</h1><p class="sutil">${productos.length} artículos</p></div>
      <div class="acciones-cab">
        <a class="btn" href="#/prestamos">${icono('prestamos')} Préstamos<b class="contador" data-contador="prestamos"></b></a>
        ${admin ? `<button class="btn primario" id="nuevo">${icono('mas')} Nuevo artículo</button>` : ''}
      </div>
    </div>
    <div class="filtros">
      <div class="buscador">${icono('buscar')}<input id="q" placeholder="Nombre o código (puedes usar el lector de código de barras)"></div>
      <select id="tipo"><option value="">Todos los tipos</option>${opciones(Object.entries(TIPOS_PRODUCTO))}</select>
      <label class="check"><input type="checkbox" id="bajo" ${params.bajo ? 'checked' : ''}> Solo stock bajo</label>
    </div>
    <div class="tarjeta tabla-envoltura"><table class="tabla">
      <thead><tr><th>Código</th><th>Artículo</th><th>Tipo</th>${admin ? '<th class="num">Costo</th>' : ''}<th class="num">Precio</th><th class="num">Disponible</th><th class="num">Prestado</th><th class="num">Mínimo</th></tr></thead>
      <tbody id="filas"></tbody></table></div>`;

  const pintar = () => {
    const q = $('#q', el).value.toLowerCase();
    const tipo = $('#tipo', el).value;
    const bajo = $('#bajo', el).checked;
    const lista = productos.filter((p) => {
      const disp = stockDisponible(p.id, movimientos);
      if (tipo && p.tipo !== tipo) return false;
      if (bajo && !(Number(p.stockMin) > 0 && disp <= Number(p.stockMin))) return false;
      return [p.nombre, p.codigo].some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => a.nombre.localeCompare(b.nombre));
    $('#filas', el).innerHTML = lista.map((p) => {
      const disp = stockDisponible(p.id, movimientos);
      const bajoMin = Number(p.stockMin) > 0 && disp <= Number(p.stockMin);
      return `<tr class="clic ${p.activo === false ? 'inactivo' : ''}" data-id="${p.id}">
        <td>${h(p.codigo || '')}</td><td><strong>${h(p.nombre)}</strong></td><td>${h(TIPOS_PRODUCTO[p.tipo] || p.tipo)}</td>
        ${admin ? `<td class="num">${pesos(p.costo)}</td>` : ''}<td class="num">${pesos(p.precio)}</td>
        <td class="num">${bajoMin ? insignia(disp, '#dc2626') : disp}</td><td class="num">${stockPrestado(p.id, prestamos) || ''}</td><td class="num">${p.stockMin || ''}</td></tr>`;
    }).join('') || `<tr><td colspan="8">${vacio('No hay artículos con ese filtro')}</td></tr>`;
  };
  pintar();
  ['q', 'tipo', 'bajo'].forEach((id) => { $('#' + id, el)[id === 'q' ? 'oninput' : 'onchange'] = pintar; });
  if ($('#nuevo', el)) $('#nuevo', el).onclick = () => editar(ctx, {});
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) ficha(ctx, productos.find((p) => p.id === tr.dataset.id), movimientos, prestamos);
  };
}

function editar(ctx, p) {
  const nuevo = !p.id;
  const m = modal({
    titulo: nuevo ? 'Nuevo artículo' : 'Editar artículo',
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Nombre<input name="nombre" required value="${h(p.nombre)}"></label>
      <label>Código / código de barras<input name="codigo" value="${h(p.codigo)}"></label>
      <label>Tipo<select name="tipo">${opciones(Object.entries(TIPOS_PRODUCTO), p.tipo || 'repuesto')}</select></label>
      <label>Costo<input name="costo" inputmode="numeric" value="${p.costo || ''}"></label>
      <label>Precio de venta<input name="precio" inputmode="numeric" value="${p.precio || ''}"></label>
      <label>Stock mínimo (alerta)<input name="stockMin" inputmode="numeric" value="${p.stockMin || ''}"></label>
      ${nuevo ? '<label>Cantidad inicial<input name="inicial" inputmode="numeric" value="0"></label>' : `<label class="check"><input type="checkbox" name="activo" ${p.activo !== false ? 'checked' : ''}> Activo</label>`}
      <p class="nota ancho">Las herramientas y los equipos de reemplazo no se venden: se prestan y deben volver.</p>
      <div class="acciones ancho"><button class="btn primario">Guardar</button></div></form>`
  });
  $('#f', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const reg = await guardar('productos', {
      ...p, nombre: d.nombre, codigo: d.codigo, tipo: d.tipo, costo: num(d.costo), precio: num(d.precio),
      stockMin: num(d.stockMin), activo: nuevo ? true : !!d.activo
    });
    if (nuevo && num(d.inicial)) await moverStock(reg.id, num(d.inicial), 'ajuste', null, 'Stock inicial');
    await registrarActividad(`${nuevo ? 'Creó' : 'Editó'} artículo ${reg.nombre}`);
    m.cerrar();
    toast('Artículo guardado');
    ctx.refrescar();
  };
}

function ficha(ctx, p, movimientos, prestamos) {
  const movs = movimientos.filter((x) => x.productoId === p.id).sort((a, b) => b.fecha - a.fecha);
  const admin = esAdmin();
  const m = modal({
    titulo: p.nombre, ancho: 720,
    cuerpo: `
      <div class="tarjetas mini">
        <div class="tarjeta dato" style="--c:#16a34a"><span>Disponible</span><strong>${stockDisponible(p.id, movimientos)}</strong></div>
        <div class="tarjeta dato" style="--c:var(--acento)"><span>Prestado</span><strong>${stockPrestado(p.id, prestamos)}</strong></div>
        <div class="tarjeta dato" style="--c:var(--primario)"><span>Precio</span><strong>${pesos(p.precio)}</strong></div>
      </div>
      ${admin ? `
      <form class="agregar-item" id="f-ajuste">
        <select name="signo"><option value="1">Entrada (+)</option><option value="-1">Salida / ajuste (−)</option></select>
        <input name="cantidad" inputmode="numeric" placeholder="Cantidad" class="input-corto" required>
        <input name="nota" placeholder="Motivo (conteo, daño, regalo…)">
        <button class="btn">Aplicar</button>
      </form>
      <div class="acciones izq"><button class="btn" id="editar">Editar datos del artículo</button></div>` : ''}
      <h3>Movimientos</h3>
      <table class="tabla compacta"><thead><tr><th>Fecha</th><th>Motivo</th><th>Detalle</th><th class="num">Cantidad</th></tr></thead>
      <tbody>${movs.slice(0, 50).map((x) => `<tr><td>${fechaHora(x.fecha)}</td><td>${h(MOTIVOS[x.motivo] || x.motivo)}</td><td>${h(x.nota || '')}</td><td class="num ${x.cantidad < 0 ? 'rojo' : 'verde'}">${x.cantidad > 0 ? '+' : ''}${x.cantidad}</td></tr>`).join('') || '<tr><td colspan="4" class="sutil">Sin movimientos</td></tr>'}</tbody></table>`
  });
  if (!admin) return;
  $('#editar', m.el).onclick = () => { m.cerrar(); editar(ctx, p); };
  $('#f-ajuste', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const cant = num(d.cantidad) * Number(d.signo);
    if (!cant) return;
    await moverStock(p.id, cant, 'ajuste', null, d.nota);
    await registrarActividad(`Ajustó stock de ${p.nombre} (${cant > 0 ? '+' : ''}${cant})`);
    m.cerrar();
    toast('Stock actualizado');
    ctx.refrescar();
  };
}
