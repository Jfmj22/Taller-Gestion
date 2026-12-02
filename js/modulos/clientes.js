// Clientes: lista, búsqueda, ficha con historial de órdenes y saldo pendiente.
import { todos, guardar } from '../db.js';
import { h, $, pesos, fecha, formObj, toast, modal, vacio } from '../ui.js';
import { totalesOrden, equipoTexto, registrarActividad, telefonoWhatsApp } from '../logica.js';
import { insigniaEstado, abrirOrden } from './ordenes.js';
import { icono } from '../iconos.js';

export async function render(el, ctx) {
  const [clientes, ordenes] = await Promise.all([todos('clientes'), todos('ordenes')]);
  const resumen = (c) => {
    const os = ordenes.filter((o) => o.clienteId === c.id);
    return { n: os.length, saldo: os.reduce((s, o) => s + Math.max(0, totalesOrden(o).saldo), 0), ultima: Math.max(0, ...os.map((o) => o.creado)) };
  };
  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Clientes</h1><p class="sutil">${clientes.length} clientes</p></div>
      <button class="btn primario" id="nuevo">${icono('mas')} Nuevo cliente</button>
    </div>
    <div class="filtros"><div class="buscador">${icono('buscar')}<input id="q" placeholder="Nombre, teléfono o documento"></div></div>
    <div class="tarjeta tabla-envoltura"><table class="tabla">
      <thead><tr><th>Nombre</th><th>Teléfono</th><th>Documento</th><th class="num">Órdenes</th><th>Última visita</th><th class="num">Saldo pendiente</th></tr></thead>
      <tbody id="filas"></tbody></table></div>`;

  const pintar = () => {
    const q = $('#q', el).value.toLowerCase();
    const lista = clientes.filter((c) => [c.nombre, c.telefono, c.documento].some((v) => String(v || '').toLowerCase().includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
    $('#filas', el).innerHTML = lista.map((c) => {
      const r = resumen(c);
      return `<tr class="clic" data-id="${c.id}"><td><strong>${h(c.nombre)}</strong></td><td>${h(c.telefono)}</td><td>${h(c.documento || '')}</td>
        <td class="num">${r.n}</td><td>${r.ultima ? fecha(r.ultima) : '—'}</td><td class="num ${r.saldo > 0 ? 'rojo' : ''}">${pesos(r.saldo)}</td></tr>`;
    }).join('') || `<tr><td colspan="6">${vacio('No hay clientes. Se crean solos al hacer una orden, o con "Nuevo cliente".')}</td></tr>`;
  };
  pintar();
  $('#q', el).oninput = pintar;
  $('#nuevo', el).onclick = () => editar(ctx, {});
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) ficha(ctx, clientes.find((c) => c.id === tr.dataset.id), ordenes);
  };
}

function editar(ctx, c) {
  const m = modal({
    titulo: c.id ? 'Editar cliente' : 'Nuevo cliente',
    cuerpo: `<form id="f" class="rejilla">
      <label>Nombre<input name="nombre" required value="${h(c.nombre)}"></label>
      <label>Teléfono<input name="telefono" required value="${h(c.telefono)}"></label>
      <label>Documento / NIT<input name="documento" value="${h(c.documento)}"></label>
      <label>Correo<input name="correo" type="email" value="${h(c.correo)}"></label>
      <label class="ancho">Dirección<input name="direccion" value="${h(c.direccion)}"></label>
      <label class="ancho">Notas<textarea name="notas" rows="2">${h(c.notas)}</textarea></label>
      <div class="acciones ancho"><button class="btn primario">Guardar</button></div></form>`
  });
  $('#f', m.el).onsubmit = async (e) => {
    e.preventDefault();
    await guardar('clientes', { ...c, ...formObj(e.target) });
    await registrarActividad(`${c.id ? 'Editó' : 'Creó'} cliente ${e.target.nombre.value}`);
    m.cerrar();
    toast('Cliente guardado');
    ctx.refrescar();
  };
}

function ficha(ctx, c, ordenes) {
  const os = ordenes.filter((o) => o.clienteId === c.id).sort((a, b) => b.creado - a.creado);
  const wa = telefonoWhatsApp(c.telefono);
  const m = modal({
    titulo: c.nombre, ancho: 760,
    cuerpo: `
      <div class="detalle-cab"><div><p>${h(c.telefono)} ${c.documento ? '· ' + h(c.documento) : ''}<br><span class="sutil">${h(c.direccion || '')} ${h(c.correo || '')}</span></p>${c.notas ? `<p class="nota">${h(c.notas)}</p>` : ''}</div>
      <div class="acciones-cab">${wa ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa}">${icono('whatsapp')} WhatsApp</a>` : ''}<button class="btn" id="editar">Editar</button></div></div>
      <h3>Órdenes (${os.length})</h3>
      <table class="tabla compacta"><thead><tr><th>N°</th><th>Fecha</th><th>Equipo</th><th>Estado</th><th class="num">Saldo</th></tr></thead>
      <tbody>${os.map((o) => `<tr class="clic" data-orden="${o.id}"><td>${h(o.numero)}</td><td>${fecha(o.creado)}</td><td>${h(equipoTexto(o.equipo))}</td><td>${insigniaEstado(o.estado)}</td><td class="num">${pesos(totalesOrden(o).saldo)}</td></tr>`).join('') || '<tr><td colspan="5" class="sutil">Sin órdenes</td></tr>'}</tbody></table>`
  });
  $('#editar', m.el).onclick = () => { m.cerrar(); editar(ctx, c); };
  m.el.querySelector('tbody').onclick = (e) => {
    const tr = e.target.closest('[data-orden]');
    if (tr) { m.cerrar(); abrirOrden(ctx, tr.dataset.orden, () => ctx.refrescar()); }
  };
}
