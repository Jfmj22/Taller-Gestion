// Préstamos: herramientas, repuestos o equipos de reemplazo que salen y deben volver.
import { todos, obtener, guardar } from '../db.js';
import { ESTADOS_PRESTAMO } from '../constantes.js';
import { h, $, fecha, num, formObj, toast, modal, opciones, vacio, insignia, hoyISO, isoATs, confirmar } from '../ui.js';
import { stockDisponible, moverStock, prestamoVencido, registrarActividad, leerConfig } from '../logica.js';
import { puedeCobrar } from '../sesion.js';
import { icono } from '../iconos.js';

const COLOR = { prestado: '#2563eb', vencido: '#dc2626', devuelto: '#16a34a', consumido: '#64748b', danado: '#f59e0b', perdido: '#7f1d1d' };

export async function render(el, ctx, params) {
  const [prestamos, productos, usuarios, clientes, ordenes] = await Promise.all([
    todos('prestamos'), todos('productos'), todos('usuarios'), todos('clientes'), todos('ordenes')
  ]);
  const esTecnico = ctx.usuario.rol === 'tecnico';
  const nombreDe = (p) => p.aTipo === 'cliente'
    ? (clientes.find((c) => c.id === p.aId)?.nombre || '—') + ' (cliente)'
    : usuarios.find((u) => u.id === p.aId)?.nombre || '—';

  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>${esTecnico ? 'Mis préstamos' : 'Préstamos'}</h1><p class="sutil">Lo que salió del taller y tiene que volver</p></div>
      ${puedeCobrar() ? `<button class="btn primario" id="nuevo">${icono('mas')} Nuevo préstamo</button>` : ''}
    </div>
    <div class="filtros">
      <select id="filtro">
        <option value="pendientes">Pendientes por devolver</option>
        <option value="vencidos" ${params.filtro === 'vencidos' ? 'selected' : ''}>Vencidos</option>
        <option value="todos">Todos</option>
      </select>
    </div>
    <div class="tarjeta tabla-envoltura"><table class="tabla">
      <thead><tr><th>Fecha</th><th>Artículo</th><th class="num">Cant.</th><th>Prestado a</th><th>Orden</th><th>Vence</th><th>Estado</th></tr></thead>
      <tbody id="filas"></tbody></table></div>`;

  const pintar = () => {
    const f = $('#filtro', el).value;
    const lista = prestamos.filter((p) => {
      if (esTecnico && p.aId !== ctx.usuario.id) return false;
      if (f === 'pendientes') return p.estado === 'prestado';
      if (f === 'vencidos') return prestamoVencido(p);
      return true;
    }).sort((a, b) => (a.vence || 0) - (b.vence || 0));
    $('#filas', el).innerHTML = lista.map((p) => {
      const venc = prestamoVencido(p);
      const est = venc ? 'vencido' : p.estado;
      return `<tr class="clic" data-id="${p.id}"><td>${fecha(p.fecha)}</td><td><strong>${h(productos.find((x) => x.id === p.productoId)?.nombre || '—')}</strong></td>
        <td class="num">${p.cantidad}</td><td>${h(nombreDe(p))}</td><td>${h(ordenes.find((o) => o.id === p.ordenId)?.numero || '')}</td>
        <td class="${venc ? 'rojo' : ''}">${fecha(p.vence)}</td><td>${insignia(venc ? 'Vencido' : ESTADOS_PRESTAMO[p.estado], COLOR[est])}</td></tr>`;
    }).join('') || `<tr><td colspan="7">${vacio('No hay préstamos con ese filtro')}</td></tr>`;
  };
  pintar();
  $('#filtro', el).onchange = pintar;
  if ($('#nuevo', el)) $('#nuevo', el).onclick = () => nuevo(ctx, productos, usuarios, clientes, ordenes);
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr && puedeCobrar()) gestionar(ctx, prestamos.find((p) => p.id === tr.dataset.id), productos, nombreDe);
  };
}

async function nuevo(ctx, productos, usuarios, clientes, ordenes) {
  const movimientos = await todos('movimientos');
  const cfg = await leerConfig();
  const activos = productos.filter((p) => p.activo !== false);
  const personas = usuarios.filter((u) => u.activo !== false);
  const abiertas = ordenes.filter((o) => !['entregado', 'cancelado'].includes(o.estado));
  const vence = new Date(Date.now() + cfg.diasPrestamo * 86400000);
  const venceISO = new Date(vence - vence.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

  const m = modal({
    titulo: 'Nuevo préstamo',
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Artículo<select name="productoId" required><option value="">Elegir…</option>${activos.map((p) => `<option value="${p.id}">${h(p.nombre)} · disp. ${stockDisponible(p.id, movimientos)}</option>`).join('')}</select></label>
      <label>Cantidad<input name="cantidad" inputmode="numeric" value="1" required></label>
      <label>Prestar a<select name="aTipo"><option value="tecnico">Técnico / empleado</option><option value="cliente">Cliente (equipo de reemplazo)</option></select></label>
      <label class="ancho" id="campo-tecnico">Persona<select name="tecnicoId">${opciones(personas.map((u) => [u.id, u.nombre]))}</select></label>
      <label class="ancho oculto" id="campo-cliente">Cliente<select name="clienteId">${opciones(clientes.map((c) => [c.id, `${c.nombre} · ${c.telefono}`]))}</select></label>
      <label>Devolver antes de<input type="date" name="vence" value="${venceISO}" min="${hoyISO()}"></label>
      <label>Para la orden (opcional)<select name="ordenId"><option value="">Ninguna</option>${opciones(abiertas.map((o) => [o.id, o.numero]))}</select></label>
      <label class="ancho">Notas<input name="notas"></label>
      <div class="acciones ancho"><button class="btn primario">Registrar préstamo</button></div></form>`
  });
  const f = $('#f', m.el);
  f.aTipo.onchange = () => {
    $('#campo-tecnico', m.el).classList.toggle('oculto', f.aTipo.value !== 'tecnico');
    $('#campo-cliente', m.el).classList.toggle('oculto', f.aTipo.value !== 'cliente');
  };
  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(f);
    const cant = num(d.cantidad);
    const disp = stockDisponible(d.productoId, movimientos);
    if (cant <= 0) return toast('Cantidad inválida', 'error');
    if (cant > disp && !(await confirmar(`Solo hay ${disp} disponibles. ¿Registrar de todas formas?`))) return;
    const aId = d.aTipo === 'cliente' ? d.clienteId : d.tecnicoId;
    if (!aId) return toast('Elige a quién se presta', 'error');
    const p = await guardar('prestamos', {
      fecha: Date.now(), productoId: d.productoId, cantidad: cant, aTipo: d.aTipo, aId,
      ordenId: d.ordenId || null, vence: isoATs(d.vence), estado: 'prestado', notas: d.notas, usuarioId: ctx.usuario.id
    });
    await moverStock(d.productoId, -cant, 'prestamo', p.id, 'Préstamo');
    await registrarActividad(`Registró préstamo de ${productos.find((x) => x.id === d.productoId)?.nombre}`);
    m.cerrar();
    toast('Préstamo registrado');
    ctx.refrescar();
  };
}

function gestionar(ctx, p, productos, nombreDe) {
  const prod = productos.find((x) => x.id === p.productoId) || {};
  const abierto = p.estado === 'prestado';
  const m = modal({
    titulo: 'Préstamo: ' + (prod.nombre || ''),
    ancho: 520,
    cuerpo: `<p><strong>${p.cantidad}</strong> unidad(es) a <strong>${h(nombreDe(p))}</strong><br>
      Prestado el ${fecha(p.fecha)} · vence ${fecha(p.vence)}${p.notas ? '<br>' + h(p.notas) : ''}</p>
      ${abierto ? `
      <form class="agregar-item" id="f-dev"><input name="cantidad" inputmode="numeric" value="${p.cantidad}" class="input-corto"><button class="btn primario">Marcar devuelto</button></form>
      <p class="nota">Si no vuelve:</p>
      <div class="acciones izq">
        ${p.ordenId ? '<button class="btn" data-cierre="consumido">Se usó en la orden</button>' : ''}
        <button class="btn" data-cierre="danado">Dañado</button>
        <button class="btn" data-cierre="perdido">Perdido</button>
      </div>` : `<p>Estado: <strong>${ESTADOS_PRESTAMO[p.estado]}</strong>${p.cerrado ? ' el ' + fecha(p.cerrado) : ''}</p>`}`
  });
  if (!abierto) return;
  $('#f-dev', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const n = Math.min(num(e.target.cantidad.value), p.cantidad);
    if (n <= 0) return;
    await moverStock(p.productoId, n, 'devolucion', p.id, 'Devolución de préstamo');
    if (n < p.cantidad) {
      // Devolución parcial: se separa lo devuelto en otro registro
      await guardar('prestamos', { ...p, id: undefined, creado: undefined, cantidad: n, estado: 'devuelto', cerrado: Date.now() });
      p.cantidad -= n;
      await guardar('prestamos', p);
    } else {
      p.estado = 'devuelto';
      p.cerrado = Date.now();
      await guardar('prestamos', p);
    }
    await registrarActividad(`Recibió devolución de ${prod.nombre} (${n})`);
    m.cerrar();
    toast('Devolución registrada');
    ctx.refrescar();
  };
  m.el.querySelectorAll('[data-cierre]').forEach((b) => b.onclick = async () => {
    const estado = b.dataset.cierre;
    if (!(await confirmar(`¿Marcar como "${ESTADOS_PRESTAMO[estado]}"? Las unidades no vuelven al inventario.`))) return;
    p.estado = estado;
    p.cerrado = Date.now();
    await guardar('prestamos', p);
    if (estado === 'consumido' && p.ordenId) {
      const o = await obtener('ordenes', p.ordenId);
      if (o) {
        o.items.push({ productoId: null, nombre: prod.nombre + ' (de préstamo)', cantidad: p.cantidad, precio: Number(prod.precio) || 0 });
        await guardar('ordenes', o);
      }
    }
    await registrarActividad(`Cerró préstamo de ${prod.nombre} como ${ESTADOS_PRESTAMO[estado]}`);
    m.cerrar();
    toast('Préstamo cerrado');
    ctx.refrescar();
  });
}
