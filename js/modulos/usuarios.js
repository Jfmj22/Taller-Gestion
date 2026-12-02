// Usuarios y técnicos: quién entra, con qué rol, su PIN, carga de trabajo y actividad.
import { todos, guardar } from '../db.js';
import { ROLES, ESTADOS_ACTIVOS } from '../constantes.js';
import { h, $, num, fechaHora, formObj, toast, modal, opciones, insignia } from '../ui.js';
import { registrarActividad, prestamoVencido } from '../logica.js';
import { icono } from '../iconos.js';

export async function render(el, ctx) {
  const [usuarios, ordenes, prestamos, actividad] = await Promise.all([todos('usuarios'), todos('ordenes'), todos('prestamos'), todos('actividad')]);
  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Usuarios y técnicos</h1><p class="sutil">Quién entra a la app y qué puede hacer</p></div>
      <button class="btn primario" id="nuevo">${icono('mas')} Nuevo usuario</button>
    </div>
    <div class="tarjeta tabla-envoltura"><table class="tabla">
      <thead><tr><th>Nombre</th><th>Rol</th><th>Teléfono</th><th>Especialidad</th><th class="num">Órdenes activas</th><th class="num">Préstamos</th><th>Estado</th></tr></thead>
      <tbody id="filas">${usuarios.sort((a, b) => a.nombre.localeCompare(b.nombre)).map((u) => {
        const act = ordenes.filter((o) => o.tecnicoId === u.id && ESTADOS_ACTIVOS.includes(o.estado)).length;
        const pres = prestamos.filter((p) => p.aTipo !== 'cliente' && p.aId === u.id && p.estado === 'prestado');
        const venc = pres.filter(prestamoVencido).length;
        return `<tr class="clic ${u.activo === false ? 'inactivo' : ''}" data-id="${u.id}"><td><strong>${h(u.nombre)}</strong></td><td>${h(ROLES[u.rol]?.nombre)}</td>
          <td>${h(u.telefono || '')}</td><td>${h(u.especialidad || '')}</td><td class="num">${act || ''}</td>
          <td class="num">${pres.length ? (venc ? insignia(`${pres.length} (${venc} vencidos)`, '#dc2626') : pres.length) : ''}</td>
          <td>${u.activo === false ? insignia('Inactivo', '#94a3b8') : insignia('Activo', '#16a34a')}</td></tr>`;
      }).join('')}</tbody></table></div>
    <div class="titulo-seccion"><h2>Actividad reciente</h2></div>
    <div class="tarjeta"><ul class="lista-simple">${actividad.sort((a, b) => b.fecha - a.fecha).slice(0, 40).map((x) =>
      `<li>${fechaHora(x.fecha)} · <strong>${h(usuarios.find((u) => u.id === x.usuarioId)?.nombre || '—')}</strong> · ${h(x.accion)}</li>`).join('') || '<li class="sutil">Sin actividad</li>'}</ul></div>`;

  $('#nuevo', el).onclick = () => editar(ctx, { rol: 'tecnico', activo: true }, usuarios);
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) editar(ctx, usuarios.find((u) => u.id === tr.dataset.id), usuarios);
  };
}

function editar(ctx, u, usuarios) {
  const nuevo = !u.id;
  const soyDueno = ctx.usuario.rol === 'dueno';
  const rolesPermitidos = Object.entries(ROLES).filter(([k]) => soyDueno || k !== 'dueno').map(([k, v]) => [k, v.nombre]);
  const m = modal({
    titulo: nuevo ? 'Nuevo usuario' : u.nombre,
    cuerpo: `<form id="f" class="rejilla">
      <label class="ancho">Nombre<input name="nombre" required value="${h(u.nombre)}"></label>
      <label>Rol<select name="rol" ${u.rol === 'dueno' && !soyDueno ? 'disabled' : ''}>${opciones(rolesPermitidos, u.rol)}</select></label>
      <label>PIN (4 dígitos)<input name="pin" inputmode="numeric" pattern="\\d{4}" maxlength="4" ${nuevo ? 'required' : ''} placeholder="${nuevo ? '' : 'Dejar vacío = no cambiar'}"></label>
      <label>Teléfono<input name="telefono" value="${h(u.telefono)}"></label>
      <label>Especialidad<input name="especialidad" value="${h(u.especialidad)}" placeholder="Láser, tinta, fotocopiadoras…"></label>
      <label>Comisión sobre mano de obra (%)<input name="comision" inputmode="numeric" value="${u.comision || ''}"></label>
      ${nuevo ? '' : `<label class="check"><input type="checkbox" name="activo" ${u.activo !== false ? 'checked' : ''}> Activo (puede entrar)</label>`}
      <p class="nota ancho"><strong>Técnico:</strong> ve sus órdenes, inventario y sus préstamos. <strong>Recepción:</strong> además clientes y caja. <strong>Administrador / Dueño:</strong> todo.</p>
      <div class="acciones ancho"><button class="btn primario">Guardar</button></div></form>`
  });
  $('#f', m.el).onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const rol = d.rol || u.rol;
    const activo = nuevo ? true : !!d.activo;
    const duenosActivos = usuarios.filter((x) => x.rol === 'dueno' && x.activo !== false && x.id !== u.id);
    if (u.rol === 'dueno' && (rol !== 'dueno' || !activo) && !duenosActivos.length) return toast('Debe quedar al menos un dueño activo', 'error');
    if (u.id === ctx.usuario.id && !activo) return toast('No puedes desactivarte a ti mismo', 'error');
    const reg = { ...u, nombre: d.nombre, rol, telefono: d.telefono, especialidad: d.especialidad, comision: num(d.comision), activo };
    if (d.pin) reg.pin = d.pin;
    await guardar('usuarios', reg);
    await registrarActividad(`${nuevo ? 'Creó' : 'Editó'} usuario ${reg.nombre}`);
    m.cerrar();
    toast('Usuario guardado');
    ctx.refrescar();
  };
}
