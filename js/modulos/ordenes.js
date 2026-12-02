// Órdenes de trabajo: recibir equipos, diagnóstico, repuestos, abonos, entrega y recibo.
import { todos, obtener, guardar } from '../db.js';
import { ESTADOS, ESTADOS_ACTIVOS, ESTADOS_CERRADOS, METODOS_PAGO } from '../constantes.js';
import { h, $, $$, pesos, num, fecha, fechaHora, diasDesde, formObj, toast, modal, confirmar, opciones, insignia, vacio, imprimir, isoATs, tsAISO } from '../ui.js';
import { totalesOrden, siguienteNumero, equipoTexto, registrarCaja, registrarActividad, moverStock, stockDisponible, telefonoWhatsApp, leerConfig } from '../logica.js';
import { puedeCobrar, esAdmin } from '../sesion.js';
import { icono } from '../iconos.js';

export const insigniaEstado = (e) => insignia(ESTADOS[e]?.nombre || e, ESTADOS[e]?.color || '#64748b');

export function filaOrden(o, clientes, usuarios) {
  const c = clientes.find((x) => x.id === o.clienteId) || {};
  const t = usuarios.find((x) => x.id === o.tecnicoId);
  const { saldo } = totalesOrden(o);
  return `<tr data-orden="${o.id}" class="clic">
    <td><strong>${h(o.numero)}</strong></td>
    <td>${fecha(o.creado)}</td>
    <td>${h(c.nombre || '—')}</td>
    <td>${h(c.telefono || '')}</td>
    <td>${h(equipoTexto(o.equipo))}</td>
    <td>${h(t?.nombre || 'Sin asignar')}</td>
    <td>${insigniaEstado(o.estado)}</td>
    <td class="num">${ESTADOS_ACTIVOS.includes(o.estado) ? diasDesde(o.creado) : '—'}</td>
    <td class="num ${saldo > 0 ? 'rojo' : ''}">${pesos(saldo)}</td>
  </tr>`;
}

export const cabeceraOrdenes = `<tr><th>N°</th><th>Recibido</th><th>Cliente</th><th>Teléfono</th><th>Equipo</th><th>Técnico</th><th>Estado</th><th class="num">Días</th><th class="num">Saldo</th></tr>`;

export async function render(el, ctx, params) {
  const [ordenes, clientes, usuarios] = await Promise.all([todos('ordenes'), todos('clientes'), todos('usuarios')]);
  const esTecnico = ctx.usuario.rol === 'tecnico';
  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>Órdenes de trabajo</h1><p class="sutil">${ordenes.length} órdenes registradas</p></div>
      <button class="btn primario" id="nueva">${icono('mas')} Nueva orden</button>
    </div>
    <div class="filtros">
      <div class="buscador">${icono('buscar')}<input id="q" placeholder="N° de orden, cliente, teléfono o serial" value="${h(params.q || '')}"></div>
      <select id="estado">
        <option value="activas">Activas (en el taller)</option>
        <option value="todas">Todas</option>
        ${Object.entries(ESTADOS).map(([k, v]) => `<option value="${k}" ${params.estado === k ? 'selected' : ''}>${v.nombre}</option>`).join('')}
      </select>
      ${esTecnico ? '<label class="check"><input type="checkbox" id="mias" checked> Solo mis órdenes</label>' : ''}
    </div>
    <div class="tarjeta tabla-envoltura"><table class="tabla"><thead>${cabeceraOrdenes}</thead><tbody id="filas"></tbody></table></div>`;

  if (params.estado) $('#estado', el).value = params.estado;
  else if (params.q) $('#estado', el).value = 'todas';

  const pintar = () => {
    const q = $('#q', el).value.toLowerCase().trim();
    const est = $('#estado', el).value;
    const mias = $('#mias', el)?.checked;
    const lista = ordenes.filter((o) => {
      if (est === 'activas' && !ESTADOS_ACTIVOS.includes(o.estado)) return false;
      if (est !== 'activas' && est !== 'todas' && o.estado !== est) return false;
      if (mias && o.tecnicoId !== ctx.usuario.id) return false;
      if (!q) return true;
      const c = clientes.find((x) => x.id === o.clienteId) || {};
      return [o.numero, c.nombre, c.telefono, o.equipo?.serial, o.equipo?.marca, o.equipo?.modelo]
        .some((v) => String(v || '').toLowerCase().includes(q));
    }).sort((a, b) => b.creado - a.creado);
    $('#filas', el).innerHTML = lista.length
      ? lista.map((o) => filaOrden(o, clientes, usuarios)).join('')
      : `<tr><td colspan="9">${vacio('No hay órdenes con ese filtro')}</td></tr>`;
  };
  pintar();
  $('#q', el).oninput = pintar;
  $('#estado', el).onchange = pintar;
  if ($('#mias', el)) $('#mias', el).onchange = pintar;
  $('#nueva', el).onclick = () => nuevaOrden(ctx, () => ctx.refrescar());
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-orden]');
    if (tr) abrirOrden(ctx, tr.dataset.orden, () => ctx.refrescar());
  };
}

// ---------- Nueva orden ----------
export async function nuevaOrden(ctx, alGuardar) {
  const [clientes, usuarios, ordenes] = await Promise.all([todos('clientes'), todos('usuarios'), todos('ordenes')]);
  const config = await leerConfig();
  const tecnicos = usuarios.filter((u) => u.activo !== false && ['tecnico', 'dueno', 'admin'].includes(u.rol));
  const tipos = config.tiposEquipo.split(',').map((s) => s.trim()).filter(Boolean);

  const m = modal({
    titulo: 'Nueva orden de trabajo',
    ancho: 760,
    cuerpo: `
      <form id="f-orden" autocomplete="off">
        <h3>Cliente</h3>
        <div class="rejilla">
          <label>Teléfono<input name="telefono" required inputmode="tel" list="lista-tel"></label>
          <label>Nombre<input name="nombre" required></label>
          <label>Documento / NIT<input name="documento"></label>
        </div>
        <datalist id="lista-tel">${clientes.map((c) => `<option value="${h(c.telefono)}">${h(c.nombre)}</option>`).join('')}</datalist>
        <p class="nota" id="aviso-cliente"></p>
        <h3>Equipo</h3>
        <div class="rejilla">
          <label>Tipo<select name="tipo">${opciones(tipos.map((t) => [t, t]))}</select></label>
          <label>Marca<input name="marca" placeholder="Epson, HP, Ricoh…"></label>
          <label>Modelo<input name="modelo"></label>
          <label>Serial<input name="serial"></label>
        </div>
        <p class="nota" id="aviso-serial"></p>
        <label>Falla reportada por el cliente<textarea name="falla" rows="2" required></textarea></label>
        <label>Accesorios recibidos<input name="accesorios" placeholder="Cable de poder, bandeja, cartuchos…"></label>
        <div class="rejilla">
          <label>Técnico<select name="tecnicoId"><option value="">Sin asignar</option>${opciones(tecnicos.map((t) => [t.id, t.nombre]), ctx.usuario.rol === 'tecnico' ? ctx.usuario.id : '')}</select></label>
          <label>Fecha prometida<input type="date" name="prometida"></label>
          ${puedeCobrar() ? `
          <label>Abono inicial<input name="abono" inputmode="numeric" placeholder="0"></label>
          <label>Método de pago<select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select></label>` : ''}
        </div>
        <div class="acciones">
          <button type="button" class="btn" data-cancelar>Cancelar</button>
          <button class="btn primario">Guardar orden</button>
        </div>
      </form>`
  });
  const f = $('#f-orden', m.el);
  let clienteId = null;

  f.telefono.addEventListener('change', () => {
    const tel = f.telefono.value.replace(/\D/g, '');
    const c = clientes.find((x) => String(x.telefono).replace(/\D/g, '') === tel);
    clienteId = c?.id || null;
    if (c) {
      f.nombre.value = c.nombre;
      f.documento.value = c.documento || '';
      const n = ordenes.filter((o) => o.clienteId === c.id).length;
      $('#aviso-cliente', m.el).textContent = `Cliente existente · ${n} orden(es) anteriores`;
    } else {
      $('#aviso-cliente', m.el).textContent = tel ? 'Cliente nuevo: se creará al guardar' : '';
    }
  });
  f.serial.addEventListener('change', () => {
    const s = f.serial.value.trim().toLowerCase();
    const prev = s ? ordenes.filter((o) => (o.equipo?.serial || '').toLowerCase() === s) : [];
    $('#aviso-serial', m.el).textContent = prev.length
      ? `⚠ Este equipo ya ha entrado ${prev.length} vez/veces. Última: ${fecha(Math.max(...prev.map((o) => o.creado)))} (${prev.sort((a, b) => b.creado - a.creado)[0].numero})`
      : '';
    if (prev.length && !f.marca.value) {
      const u = prev[0].equipo;
      f.marca.value = u.marca || ''; f.modelo.value = u.modelo || ''; f.tipo.value = u.tipo || f.tipo.value;
    }
  });
  $('[data-cancelar]', m.el).onclick = m.cerrar;

  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(f);
    let cliente = clienteId ? clientes.find((c) => c.id === clienteId) : null;
    if (!cliente) {
      cliente = await guardar('clientes', { nombre: d.nombre, telefono: d.telefono, documento: d.documento, direccion: '', notas: '' });
    } else if (cliente.nombre !== d.nombre || (cliente.documento || '') !== d.documento) {
      cliente.nombre = d.nombre; cliente.documento = d.documento;
      await guardar('clientes', cliente);
    }
    const abono = num(d.abono);
    const orden = {
      numero: await siguienteNumero(),
      clienteId: cliente.id,
      equipo: { tipo: d.tipo, marca: d.marca, modelo: d.modelo, serial: d.serial },
      falla: d.falla,
      accesorios: d.accesorios,
      tecnicoId: d.tecnicoId || null,
      prometida: isoATs(d.prometida),
      estado: 'recibido',
      diagnostico: '',
      items: [],
      manoObra: 0,
      abonos: [],
      historial: [{ fecha: Date.now(), estado: 'recibido', usuarioId: ctx.usuario.id }],
      creadoPor: ctx.usuario.id
    };
    if (abono > 0) orden.abonos.push({ fecha: Date.now(), valor: abono, metodo: d.metodo, usuarioId: ctx.usuario.id });
    await guardar('ordenes', orden);
    if (abono > 0) await registrarCaja({ tipo: 'ingreso', concepto: `Abono orden ${orden.numero}`, valor: abono, metodo: d.metodo, refId: orden.id, categoria: 'Órdenes' });
    await registrarActividad(`Creó la orden ${orden.numero}`);
    m.cerrar();
    toast(`Orden ${orden.numero} creada`);
    if (await confirmar('¿Imprimir el recibo de entrada para el cliente?', 'Imprimir')) await imprimirOrden(orden.id);
    if (alGuardar) alGuardar(orden);
  };
}

// ---------- Detalle de orden ----------
export async function abrirOrden(ctx, id, alCambiar) {
  let o = await obtener('ordenes', id);
  if (!o) return toast('No se encontró la orden', 'error');
  const [clientes, usuarios, productos, movimientos] = await Promise.all([todos('clientes'), todos('usuarios'), todos('productos'), todos('movimientos')]);
  const cliente = clientes.find((c) => c.id === o.clienteId) || {};
  const tecnicos = usuarios.filter((u) => u.activo !== false && ['tecnico', 'dueno', 'admin'].includes(u.rol));
  const vendibles = productos.filter((p) => p.activo !== false && ['repuesto', 'producto'].includes(p.tipo));
  let cambio = false;

  const m = modal({ titulo: `Orden ${o.numero}`, ancho: 860, alCerrar: () => { if (cambio && alCambiar) alCambiar(); } });

  const guardarOrden = async (accion) => {
    o = await guardar('ordenes', o);
    cambio = true;
    if (accion) await registrarActividad(`${accion} (orden ${o.numero})`);
    pintar();
  };

  function pintar() {
    const t = totalesOrden(o);
    const cerrada = ESTADOS_CERRADOS.includes(o.estado);
    const nombre = (uid) => usuarios.find((u) => u.id === uid)?.nombre || '—';
    const wa = telefonoWhatsApp(cliente.telefono);
    const msg = encodeURIComponent(o.estado === 'listo'
      ? `Hola ${cliente.nombre}, le informamos que su equipo ${equipoTexto(o.equipo)} (orden ${o.numero}) está listo para recoger. Saldo pendiente: ${pesos(t.saldo)}.`
      : `Hola ${cliente.nombre}, le escribimos sobre su equipo ${equipoTexto(o.equipo)} (orden ${o.numero}).`);
    m.cuerpo.innerHTML = `
      <div class="detalle-cab">
        <div>${insigniaEstado(o.estado)} <span class="sutil">Recibido ${fechaHora(o.creado)} · ${diasDesde(o.creado)} días</span></div>
        <div class="acciones-cab">
          ${wa ? `<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${wa}?text=${msg}">${icono('whatsapp')} WhatsApp</a>` : ''}
          <button class="btn" id="imprimir">${icono('imprimir')} Recibo</button>
        </div>
      </div>
      ${cerrada ? `<div class="aviso ${o.estado === 'devuelto' ? 'rosa' : 'verde-suave'}">
        <div><strong>${o.estado === 'devuelto' ? 'Devuelto sin reparar' : 'Entregado reparado'}</strong> el ${fechaHora(o.entregado)} por ${h(nombre(o.cerradoPor))}
        · Cobro final ${pesos(t.total)}${o.garantiaHasta ? ` · Garantía hasta ${fecha(o.garantiaHasta)}` : ''}${o.notaCierre ? `<br><span class="sutil">${h(o.notaCierre)}</span>` : ''}</div>
      </div>` : ''}
      <div class="rejilla-2">
        <div class="caja-info">
          <h3>Cliente</h3>
          <p><strong>${h(cliente.nombre)}</strong><br>${h(cliente.telefono)} ${cliente.documento ? '· ' + h(cliente.documento) : ''}</p>
          <h3>Equipo</h3>
          <p><strong>${h(equipoTexto(o.equipo))}</strong>${o.equipo.serial ? '<br>Serial: ' + h(o.equipo.serial) : ''}</p>
          <p class="sutil">Accesorios: ${h(o.accesorios || 'Ninguno')}</p>
          <h3>Falla reportada</h3>
          <p>${h(o.falla)}</p>
        </div>
        <div class="caja-info">
          <label>Estado<select id="o-estado" ${cerrada && !esAdmin() ? 'disabled' : ''}>${opciones(Object.entries(ESTADOS).filter(([k]) => !ESTADOS_CERRADOS.includes(k) || k === o.estado).map(([k, v]) => [k, v.nombre]), o.estado)}</select></label>
          <label>Técnico<select id="tecnico"><option value="">Sin asignar</option>${opciones(tecnicos.map((x) => [x.id, x.nombre]), o.tecnicoId)}</select></label>
          <label>Fecha prometida<input type="date" id="prometida" value="${tsAISO(o.prometida)}"></label>
          <label>Diagnóstico / trabajo realizado<textarea id="diagnostico" rows="4">${h(o.diagnostico)}</textarea></label>
          <button class="btn" id="guardar-diag">Guardar diagnóstico</button>
        </div>
      </div>

      <h3>Repuestos y servicios</h3>
      <table class="tabla compacta">
        <thead><tr><th>Descripción</th><th class="num">Cant.</th><th class="num">Precio</th><th class="num">Subtotal</th><th></th></tr></thead>
        <tbody>
          ${(o.items || []).map((i, n) => `<tr><td>${h(i.nombre)}${i.productoId ? ' <span class="sutil">(inventario)</span>' : ''}</td><td class="num">${i.cantidad}</td><td class="num">${pesos(i.precio)}</td><td class="num">${pesos(i.cantidad * i.precio)}</td><td><button class="btn-icono" data-quitar="${n}" title="Quitar">✕</button></td></tr>`).join('') || `<tr><td colspan="5" class="sutil">Sin repuestos ni servicios</td></tr>`}
          <tr><td>Mano de obra</td><td></td><td></td><td class="num"><input id="mano" class="input-num" inputmode="numeric" value="${o.manoObra || ''}" placeholder="0"></td><td></td></tr>
        </tbody>
      </table>
      <form class="agregar-item" id="f-item">
        <select name="productoId"><option value="">Servicio u otro (escribir)</option>${vendibles.map((p) => `<option value="${p.id}">${h(p.nombre)} · disp. ${stockDisponible(p.id, movimientos)}</option>`).join('')}</select>
        <input name="nombre" placeholder="Descripción">
        <input name="cantidad" inputmode="numeric" value="1" class="input-corto">
        <input name="precio" inputmode="numeric" placeholder="Precio" class="input-corto">
        <button class="btn">Agregar</button>
      </form>

      <div class="totales">
        <div><span>Total${o.totalFinal != null ? ' (cobro sin reparación)' : ''}</span><strong>${pesos(t.total)}</strong></div>
        <div><span>Abonado</span><strong>${pesos(t.abonado)}</strong></div>
        <div class="${t.saldo > 0 ? 'rojo' : 'verde'}"><span>Saldo</span><strong>${pesos(t.saldo)}</strong></div>
      </div>

      ${puedeCobrar() ? `
      <h3>Abonos</h3>
      <ul class="lista-simple">${(o.abonos || []).map((a) => `<li>${fechaHora(a.fecha)} · ${h(a.metodo)} · <strong>${pesos(a.valor)}</strong>${a.devolucion ? " (devolución al cliente)" : ""} <span class="sutil">por ${h(nombre(a.usuarioId))}</span></li>`).join('') || '<li class="sutil">Sin abonos</li>'}</ul>
      <form class="agregar-item" id="f-abono">
        <input name="valor" inputmode="numeric" placeholder="Valor" required class="input-corto">
        <select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select>
        <button class="btn">Registrar abono</button>
      </form>` : ''}

      <details class="historial"><summary>Historial de la orden</summary>
        <ul class="lista-simple">${(o.historial || []).map((x) => `<li>${fechaHora(x.fecha)} · ${h(ESTADOS[x.estado]?.nombre || x.estado)} · ${h(nombre(x.usuarioId))}</li>`).join('')}</ul>
      </details>

      <div class="acciones">
        ${!cerrada && puedeCobrar() ? `<button class="btn primario" id="cerrar-orden">Cerrar orden (entregar o devolver)</button>` : ''}
      </div>`;

    // Eventos
    $('#imprimir', m.el).onclick = () => imprimirOrden(o.id);
    $("#o-estado", m.el).onchange = async (e) => {
      o.estado = e.target.value;
      o.historial.push({ fecha: Date.now(), estado: o.estado, usuarioId: ctx.usuario.id });
      if (o.estado === 'entregado') o.entregado = Date.now();
      await guardarOrden(`Cambió estado a ${ESTADOS[o.estado].nombre}`);
    };
    $('#tecnico', m.el).onchange = async (e) => { o.tecnicoId = e.target.value || null; await guardarOrden('Asignó técnico'); };
    $('#prometida', m.el).onchange = async (e) => { o.prometida = isoATs(e.target.value); await guardarOrden(); };
    $('#guardar-diag', m.el).onclick = async () => { o.diagnostico = $('#diagnostico', m.el).value.trim(); await guardarOrden('Actualizó diagnóstico'); toast('Diagnóstico guardado'); };
    $('#mano', m.el).onchange = async (e) => { o.manoObra = num(e.target.value); await guardarOrden(); };

    const fItem = $('#f-item', m.el);
    fItem.productoId.onchange = () => {
      const p = productos.find((x) => x.id === fItem.productoId.value);
      fItem.nombre.value = p ? p.nombre : '';
      fItem.precio.value = p ? p.precio : '';
    };
    fItem.onsubmit = async (e) => {
      e.preventDefault();
      const d = formObj(fItem);
      const cant = num(d.cantidad) || 1;
      if (!d.nombre) return toast('Escribe la descripción', 'error');
      if (d.productoId) {
        const disp = stockDisponible(d.productoId, movimientos);
        if (cant > disp && !(await confirmar(`Solo hay ${disp} disponibles en inventario. ¿Agregar de todas formas? (el stock quedará negativo)`))) return;
        const mov = await moverStock(d.productoId, -cant, 'orden', o.id, `Orden ${o.numero}`);
        movimientos.push(mov);
      }
      o.items.push({ productoId: d.productoId || null, nombre: d.nombre, cantidad: cant, precio: num(d.precio) });
      await guardarOrden(`Agregó ${d.nombre}`);
    };
    $$('[data-quitar]', m.el).forEach((b) => b.onclick = async () => {
      const i = o.items[Number(b.dataset.quitar)];
      if (!(await confirmar(`¿Quitar "${i.nombre}" de la orden?${i.productoId ? ' Las unidades vuelven al inventario.' : ''}`))) return;
      if (i.productoId) movimientos.push(await moverStock(i.productoId, i.cantidad, 'devolucion', o.id, `Quitado de orden ${o.numero}`));
      o.items.splice(Number(b.dataset.quitar), 1);
      await guardarOrden(`Quitó ${i.nombre}`);
    });

    const fAbono = $('#f-abono', m.el);
    if (fAbono) fAbono.onsubmit = async (e) => {
      e.preventDefault();
      const d = formObj(fAbono);
      const valor = num(d.valor);
      if (valor <= 0) return;
      o.abonos.push({ fecha: Date.now(), valor, metodo: d.metodo, usuarioId: ctx.usuario.id });
      await registrarCaja({ tipo: 'ingreso', concepto: `Abono orden ${o.numero}`, valor, metodo: d.metodo, refId: o.id, categoria: 'Órdenes' });
      await guardarOrden(`Registró abono de ${pesos(valor)}`);
      toast('Abono registrado');
    };

    const bCerrar = $('#cerrar-orden', m.el);
    if (bCerrar) bCerrar.onclick = () => cerrarOrden();
  }

  // ---------- Cerrar orden: entregar reparado o devolver sin reparar ----------
  async function cerrarOrden() {
    const cfg = await leerConfig();
    const t = totalesOrden(o);
    const enInventario = (o.items || []).map((i, n) => ({ ...i, n })).filter((i) => i.productoId);
    const c = modal({
      titulo: `Cerrar orden ${o.numero}`,
      ancho: 560,
      cuerpo: `
        <form id="f-cierre">
          <div class="opciones-cierre">
            <label class="opcion"><input type="radio" name="resultado" value="reparado" ${o.estado !== 'cancelado' ? 'checked' : ''}><span><strong>Reparado</strong><small>Se entrega funcionando</small></span></label>
            <label class="opcion"><input type="radio" name="resultado" value="sin_reparar" ${o.estado === 'cancelado' ? 'checked' : ''}><span><strong>Sin reparación</strong><small>Se devuelve al cliente</small></span></label>
          </div>

          <div id="zona-reparado">
            <div class="resumen-cobro">
              <div><span>Total de la orden</span><strong>${pesos(t.total)}</strong></div>
              <div><span>Ya abonado</span><strong>${pesos(t.abonado)}</strong></div>
              <div><span>Saldo</span><strong class="${t.saldo > 0 ? 'rojo' : ''}">${pesos(t.saldo)}</strong></div>
            </div>
            <label>Garantía (días)<input name="garantia" inputmode="numeric" value="${cfg.garantiaDias}"></label>
          </div>

          <div id="zona-sin" class="oculto">
            <label>¿Cuánto se le cobra? (revisión / diagnóstico)
              <input name="cobroSin" inputmode="numeric" value="${cfg.valorRevision || 0}">
            </label>
            <div class="chips-rapidos">
              <button type="button" class="btn" data-valor="0">No cobrar nada</button>
              ${cfg.valorRevision ? `<button type="button" class="btn" data-valor="${cfg.valorRevision}">Revisión ${pesos(cfg.valorRevision)}</button>` : ''}
            </div>
            <p class="nota" id="nota-sin"></p>
            ${enInventario.length ? `<h3>Repuestos de inventario usados</h3>
              ${enInventario.map((i) => `<label class="check"><input type="checkbox" name="devolver" value="${i.n}" checked> Devolver al inventario: ${i.cantidad} × ${h(i.nombre)}</label>`).join('')}` : ''}
            <label>Motivo (opcional)<input name="nota" placeholder="Ej: tarjeta lógica dañada, repuesto no disponible…"></label>
          </div>

          <div id="zona-pago">
            <label id="lbl-cobro">Cobrar ahora<input name="cobro" inputmode="numeric"></label>
            <label>Método de pago<select name="metodo">${opciones(METODOS_PAGO.map((x) => [x, x]))}</select></label>
          </div>
          <p class="nota" id="nota-devolucion"></p>

          <div class="acciones">
            <button type="button" class="btn" data-cancelar>Cancelar</button>
            <button class="btn primario" id="confirmar-cierre">Cerrar orden</button>
          </div>
        </form>`
    });
    const f = $('#f-cierre', c.el);
    $('[data-cancelar]', c.el).onclick = c.cerrar;

    const actualizar = () => {
      const sin = f.resultado.value === 'sin_reparar';
      $('#zona-reparado', c.el).classList.toggle('oculto', sin);
      $('#zona-sin', c.el).classList.toggle('oculto', !sin);
      const total = sin ? num(f.cobroSin.value) : t.total;
      const saldo = total - t.abonado;
      $('#nota-sin', c.el).textContent = sin ? `Ya abonó ${pesos(t.abonado)}. ${saldo > 0 ? 'Falta cobrar ' + pesos(saldo) : saldo < 0 ? 'Hay que devolverle ' + pesos(-saldo) : 'Queda a paz y salvo.'}` : '';
      $('#zona-pago', c.el).classList.toggle('oculto', saldo <= 0);
      if (saldo > 0 && (!f.cobro.dataset.tocado)) f.cobro.value = saldo;
      $('#nota-devolucion', c.el).textContent = saldo < 0 ? `Se registrará en Caja la devolución de ${pesos(-saldo)} al cliente.` : '';
      $('#confirmar-cierre', c.el).textContent = sin ? 'Devolver equipo' : 'Entregar equipo';
    };
    f.cobro.addEventListener('input', () => { f.cobro.dataset.tocado = '1'; });
    f.querySelectorAll('[name=resultado]').forEach((r) => { r.onchange = () => { delete f.cobro.dataset.tocado; actualizar(); }; });
    f.cobroSin.oninput = () => { delete f.cobro.dataset.tocado; actualizar(); };
    c.el.querySelectorAll('[data-valor]').forEach((b) => { b.onclick = () => { f.cobroSin.value = b.dataset.valor; delete f.cobro.dataset.tocado; actualizar(); }; });
    actualizar();

    f.onsubmit = async (e) => {
      e.preventDefault();
      const sin = f.resultado.value === 'sin_reparar';
      const d = formObj(f);
      const total = sin ? num(d.cobroSin) : t.total;
      const saldo = total - t.abonado;
      const cobro = saldo > 0 ? Math.min(num(d.cobro), saldo) : 0;
      if (saldo > 0 && cobro < saldo && !(await confirmar(`Quedará un saldo pendiente de ${pesos(saldo - cobro)}. ¿Cerrar la orden así?`, 'Cerrar con saldo'))) return;

      if (sin) {
        // Devolver repuestos marcados al inventario y quitarlos de la orden
        const marcados = [...f.querySelectorAll('[name=devolver]:checked')].map((x) => Number(x.value)).sort((a, b) => b - a);
        for (const n of marcados) {
          const i = o.items[n];
          movimientos.push(await moverStock(i.productoId, i.cantidad, 'devolucion', o.id, `Devuelto al cerrar orden ${o.numero} sin reparación`));
          o.items.splice(n, 1);
        }
        o.totalFinal = total;
        o.notaCierre = d.nota || '';
        o.garantiaHasta = null;
      } else {
        o.totalFinal = null;
        const dias = num(d.garantia);
        o.garantiaHasta = dias > 0 ? Date.now() + dias * 86400000 : null;
      }
      if (cobro > 0) {
        o.abonos.push({ fecha: Date.now(), valor: cobro, metodo: d.metodo, usuarioId: ctx.usuario.id });
        await registrarCaja({ tipo: 'ingreso', concepto: `Pago orden ${o.numero}`, valor: cobro, metodo: d.metodo, refId: o.id, categoria: 'Órdenes' });
      }
      if (saldo < 0) {
        // Se le devuelve al cliente lo que abonó de más
        o.abonos.push({ fecha: Date.now(), valor: saldo, metodo: d.metodo || 'Efectivo', usuarioId: ctx.usuario.id, devolucion: true });
        await registrarCaja({ tipo: 'egreso', concepto: `Devolución de abono orden ${o.numero}`, valor: -saldo, metodo: d.metodo || 'Efectivo', refId: o.id, categoria: 'Devoluciones' });
      }
      o.estado = sin ? 'devuelto' : 'entregado';
      o.resultado = sin ? 'sin_reparar' : 'reparado';
      o.entregado = Date.now();
      o.cerradoPor = ctx.usuario.id;
      o.historial.push({ fecha: Date.now(), estado: o.estado, usuarioId: ctx.usuario.id });
      c.cerrar();
      await guardarOrden(sin ? `Devolvió el equipo sin reparar (cobro ${pesos(total)})` : 'Entregó el equipo reparado');
      toast(sin ? 'Equipo devuelto' : 'Equipo entregado');
      if (await confirmar('¿Imprimir el comprobante de salida?', 'Imprimir')) await imprimirOrden(o.id);
    };
  }
  pintar();
}

// ---------- Recibo imprimible ----------
export async function imprimirOrden(id) {
  const o = await obtener('ordenes', id);
  const c = (await obtener('clientes', o.clienteId)) || {};
  const tec = o.tecnicoId ? await obtener('usuarios', o.tecnicoId) : null;
  const cfg = await leerConfig();
  const t = totalesOrden(o);
  imprimir(`
    <div class="recibo">
      <div class="recibo-cab">
        ${cfg.logo ? `<img src="${cfg.logo}" alt="">` : ''}
        <div><h2>${h(cfg.nombre)}</h2><p>${h(cfg.eslogan)}</p>
        <p>${[cfg.nit && 'NIT ' + cfg.nit, cfg.telefono, cfg.direccion].filter(Boolean).map(h).join(' · ')}</p></div>
        <div class="recibo-num"><small>Orden</small><strong>${h(o.numero)}</strong><small>${fechaHora(o.creado)}</small></div>
      </div>
      <table>
        <tr><th>Cliente</th><td>${h(c.nombre)} · ${h(c.telefono)} ${c.documento ? '· ' + h(c.documento) : ''}</td></tr>
        <tr><th>Equipo</th><td>${h(equipoTexto(o.equipo))} ${o.equipo.serial ? '· S/N ' + h(o.equipo.serial) : ''}</td></tr>
        <tr><th>Accesorios</th><td>${h(o.accesorios || 'Ninguno')}</td></tr>
        <tr><th>Falla reportada</th><td>${h(o.falla)}</td></tr>
        ${o.diagnostico ? `<tr><th>Diagnóstico</th><td>${h(o.diagnostico)}</td></tr>` : ''}
        <tr><th>Estado</th><td>${h(ESTADOS[o.estado]?.nombre)}${tec ? ' · Técnico: ' + h(tec.nombre) : ''}${o.prometida && !o.entregado ? ' · Prometido: ' + fecha(o.prometida) : ''}</td></tr>
        ${o.entregado ? `<tr><th>Salida</th><td>${fechaHora(o.entregado)}${o.garantiaHasta ? ' · Garantía hasta ' + fecha(o.garantiaHasta) : ''}${o.notaCierre ? ' · ' + h(o.notaCierre) : ''}</td></tr>` : ''}
      </table>
      ${o.items.length || o.manoObra ? `
      <table class="recibo-items">
        <tr><th>Descripción</th><th>Cant.</th><th>Valor</th></tr>
        ${o.items.map((i) => `<tr><td>${h(i.nombre)}</td><td>${i.cantidad}</td><td>${pesos(i.cantidad * i.precio)}</td></tr>`).join('')}
        ${o.manoObra ? `<tr><td>Mano de obra</td><td></td><td>${pesos(o.manoObra)}</td></tr>` : ''}
      </table>` : ''}
      <div class="recibo-totales">
        <span>${o.totalFinal != null ? 'Cobro revisión' : 'Total'}: <strong>${pesos(t.total)}</strong></span>
        <span>Abonado: <strong>${pesos(t.abonado)}</strong></span>
        <span>Saldo: <strong>${pesos(t.saldo)}</strong></span>
      </div>
      <p class="recibo-nota">${h(cfg.textoRecibo)}</p>
      <div class="firmas"><div>Firma cliente</div><div>Recibido por</div></div>
    </div>`);
}
