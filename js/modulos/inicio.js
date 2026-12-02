// Inicio: resumen del día, alertas y equipos en el taller.
import { todos } from '../db.js';
import { ESTADOS_ACTIVOS } from '../constantes.js';
import { h, $, fecha, vacio } from '../ui.js';
import { productosConStockBajo, prestamosVencidos } from '../logica.js';
import { filaOrden, cabeceraOrdenes, abrirOrden } from './ordenes.js';
import { icono } from '../iconos.js';
import { MENU } from '../menu.js';
import { puedeVer } from '../sesion.js';

export async function render(el, ctx) {
  const [ordenes, clientes, usuarios, bajos, vencidos] = await Promise.all([
    todos('ordenes'), todos('clientes'), todos('usuarios'), productosConStockBajo(), prestamosVencidos()
  ]);
  const inicioHoy = new Date().setHours(0, 0, 0, 0);
  const limite = Date.now() - ctx.config.diasSinRecoger * 86400000;
  const mias = ctx.usuario.rol === 'tecnico';
  const base = mias ? ordenes.filter((o) => o.tecnicoId === ctx.usuario.id) : ordenes;
  const enTaller = base.filter((o) => ESTADOS_ACTIVOS.includes(o.estado)).sort((a, b) => a.creado - b.creado);
  const listos = base.filter((o) => o.estado === 'listo' || o.estado === 'cancelado');
  const sinRecoger = listos.filter((o) => {
    const h2 = [...(o.historial || [])].reverse().find((x) => x.estado === o.estado);
    return (h2?.fecha || o.creado) < limite;
  });
  const hoy = base.filter((o) => o.creado >= inicioHoy);
  const ahora = new Date();
  const fechaLarga = ahora.toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const grupos = MENU.filter((g) => g.grupo).map((g) => ({ ...g, items: g.items.filter((r) => !r.oculto && puedeVer(r.id)) })).filter((g) => g.items.length);

  el.innerHTML = `
    <div class="titulo-vista">
      <div><h1>${mias ? 'Mi trabajo' : 'Resumen del taller'}</h1><p class="sutil capital">${fechaLarga}</p></div>
    </div>
    <form class="buscador grande" id="buscar">${icono('buscar')}<input name="q" placeholder="Busca por N° de orden, nombre o teléfono del cliente, o serial del equipo"><button class="btn">Buscar</button></form>
    ${bajos.length ? `<a class="aviso amarillo" href="#/inventario?bajo=1">${icono('alerta')} ${bajos.length} producto(s) con stock bajo: ${h(bajos.slice(0, 3).map((p) => p.nombre).join(', '))}${bajos.length > 3 ? '…' : ''}. Toca para ver qué hay que comprar.</a>` : ''}
    ${vencidos.length ? `<a class="aviso rosa" href="#/prestamos?filtro=vencidos">${icono('alerta')} ${vencidos.length} préstamo(s) vencido(s) sin devolver. Toca para verlos.</a>` : ''}
    <div class="panel-accesos">${grupos.map((g) => `
      <section class="grupo-accesos">
        <h3>${g.grupo}</h3>
        <div class="accesos">
          ${g.items.map((r) => `<a class="acceso" href="#/${r.id}">
            <span class="acceso-ico">${icono(r.id, 22)}</span>
            <strong>${r.titulo}</strong><small>${r.desc}</small>
            <b class="contador" data-contador="${r.id}"></b>
          </a>`).join('')}
        </div>
      </section>`).join('')}</div>
    <div class="titulo-seccion"><h2>Equipos en el taller (${enTaller.length})</h2><a href="#/ordenes">Ver todas las órdenes →</a></div>
    <div class="tarjeta tabla-envoltura">
      <table class="tabla"><thead>${cabeceraOrdenes}</thead>
      <tbody id="filas">${enTaller.length ? enTaller.map((o) => filaOrden(o, clientes, usuarios)).join('') : `<tr><td colspan="9">${vacio('No hay equipos en el taller. Crea una orden con el botón +.')}</td></tr>`}</tbody></table>
    </div>
    <p class="sutil leyenda">Días = tiempo desde que se recibió el equipo. El saldo en rojo indica dinero pendiente por cobrar.</p>`;

  $('#buscar', el).onsubmit = (e) => {
    e.preventDefault();
    const q = e.target.q.value.trim();
    if (q) ctx.ir('ordenes', { q });
  };
  $('#filas', el).onclick = (e) => {
    const tr = e.target.closest('[data-orden]');
    if (tr) abrirOrden(ctx, tr.dataset.orden, () => ctx.refrescar());
  };
}
