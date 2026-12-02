// Equipos: historial por serial (cuántas veces ha entrado cada equipo al taller).
import { todos } from '../db.js';
import { h, $, fecha, modal, vacio, pesos } from '../ui.js';
import { equipoTexto, totalesOrden } from '../logica.js';
import { insigniaEstado, abrirOrden } from './ordenes.js';
import { icono } from '../iconos.js';

export async function render(el, ctx) {
  const [ordenes, clientes] = await Promise.all([todos('ordenes'), todos('clientes')]);
  // Agrupar por serial; si no tiene serial, se agrupa por cliente + marca + modelo
  const grupos = new Map();
  for (const o of ordenes) {
    const s = (o.equipo?.serial || '').trim().toLowerCase();
    const clave = s ? 's:' + s : `c:${o.clienteId}:${(o.equipo?.marca || '').toLowerCase()}:${(o.equipo?.modelo || '').toLowerCase()}`;
    if (!grupos.has(clave)) grupos.set(clave, []);
    grupos.get(clave).push(o);
  }
  const equipos = [...grupos.values()].map((os) => {
    os.sort((a, b) => b.creado - a.creado);
    const u = os[0];
    return { os, equipo: u.equipo, cliente: clientes.find((c) => c.id === u.clienteId) || {}, ultima: u.creado };
  });

  el.innerHTML = `
    <div class="titulo-vista"><div><h1>Equipos</h1><p class="sutil">${equipos.length} equipos distintos han pasado por el taller</p></div></div>
    <div class="filtros">
      <div class="buscador">${icono('buscar')}<input id="q" placeholder="Serial, marca, modelo o cliente"></div>
      <label class="check"><input type="checkbox" id="repetidos"> Solo los que han vuelto (2+ entradas)</label>
    </div>
    <div class="tarjeta tabla-envoltura"><table class="tabla">
      <thead><tr><th>Equipo</th><th>Serial</th><th>Cliente</th><th class="num">Entradas</th><th>Última entrada</th><th>Último estado</th></tr></thead>
      <tbody id="filas"></tbody></table></div>`;

  const pintar = () => {
    const q = $('#q', el).value.toLowerCase();
    const rep = $('#repetidos', el).checked;
    const lista = equipos.filter((x) => (!rep || x.os.length > 1) &&
      [x.equipo?.serial, x.equipo?.marca, x.equipo?.modelo, x.cliente.nombre].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => b.os.length - a.os.length || b.ultima - a.ultima);
    $('#filas', el).innerHTML = lista.map((x, i) => `<tr class="clic" data-i="${equipos.indexOf(x)}">
      <td><strong>${h(equipoTexto(x.equipo))}</strong></td><td>${h(x.equipo?.serial || '—')}</td><td>${h(x.cliente.nombre || '')}</td>
      <td class="num ${x.os.length > 1 ? 'rojo' : ''}">${x.os.length}</td><td>${fecha(x.ultima)}</td><td>${insigniaEstado(x.os[0].estado)}</td></tr>`).join('')
      || `<tr><td colspan="6">${vacio('Aún no hay equipos registrados')}</td></tr>`;
  };
  pintar();
  $('#q', el).oninput = pintar;
  $('#repetidos', el).onchange = pintar;
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-i]');
    if (!tr) return;
    const x = equipos[Number(tr.dataset.i)];
    const m = modal({
      titulo: equipoTexto(x.equipo), ancho: 720,
      cuerpo: `<p>Serial: <strong>${h(x.equipo?.serial || 'sin serial')}</strong> · Cliente: ${h(x.cliente.nombre || '')}</p>
        <table class="tabla compacta"><thead><tr><th>Orden</th><th>Fecha</th><th>Falla</th><th>Diagnóstico</th><th>Estado</th><th class="num">Total</th></tr></thead>
        <tbody>${x.os.map((o) => `<tr class="clic" data-orden="${o.id}"><td>${h(o.numero)}</td><td>${fecha(o.creado)}</td><td>${h(o.falla)}</td><td>${h(o.diagnostico || '')}</td><td>${insigniaEstado(o.estado)}</td><td class="num">${pesos(totalesOrden(o).total)}</td></tr>`).join('')}</tbody></table>`
    });
    m.el.querySelector('tbody').onclick = (ev) => {
      const t = ev.target.closest('[data-orden]');
      if (t) { m.cerrar(); abrirOrden(ctx, t.dataset.orden, () => ctx.refrescar()); }
    };
  };
}
