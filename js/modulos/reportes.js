// Reportes del mes: dinero, órdenes, rendimiento por técnico y repuestos más usados.
import { todos } from '../db.js';
import { ESTADOS } from '../constantes.js';
import { h, $, pesos, vacio } from '../ui.js';
import { totalesOrden } from '../logica.js';

export async function render(el, ctx, params) {
  const hoy = new Date();
  const mes = params.mes || `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  const [a, mm] = mes.split('-').map(Number);
  const desde = new Date(a, mm - 1, 1).getTime();
  const hasta = new Date(a, mm, 1).getTime();
  const enMes = (ts) => ts >= desde && ts < hasta;

  const [caja, ordenes, usuarios, movimientos, productos] = await Promise.all([
    todos('caja'), todos('ordenes'), todos('usuarios'), todos('movimientos'), todos('productos')
  ]);
  const cajaMes = caja.filter((c) => enMes(c.fecha));
  const ing = cajaMes.filter((c) => c.tipo === 'ingreso').reduce((s, c) => s + c.valor, 0);
  const egr = cajaMes.filter((c) => c.tipo === 'egreso').reduce((s, c) => s + c.valor, 0);
  const recibidas = ordenes.filter((o) => enMes(o.creado));
  const entregadas = ordenes.filter((o) => o.entregado && enMes(o.entregado));

  const egresosCat = {};
  cajaMes.filter((c) => c.tipo === 'egreso').forEach((c) => { egresosCat[c.categoria || 'Otros'] = (egresosCat[c.categoria || 'Otros'] || 0) + c.valor; });

  const porTecnico = usuarios.map((u) => {
    const os = entregadas.filter((o) => o.tecnicoId === u.id);
    const mano = os.reduce((s, o) => s + Number(o.manoObra || 0), 0);
    return { u, n: os.length, total: os.reduce((s, o) => s + totalesOrden(o).total, 0), mano, comision: mano * (Number(u.comision) || 0) / 100 };
  }).filter((x) => x.n);

  const usados = {};
  movimientos.filter((m) => enMes(m.fecha) && ['orden', 'venta'].includes(m.motivo)).forEach((m) => { usados[m.productoId] = (usados[m.productoId] || 0) - m.cantidad; });
  const top = Object.entries(usados).filter(([, n]) => n > 0).sort((x, y) => y[1] - x[1]).slice(0, 10);

  const porEstado = Object.entries(ESTADOS).map(([k, v]) => [v.nombre, recibidas.filter((o) => o.estado === k).length]).filter(([, n]) => n);

  el.innerHTML = `
    <div class="titulo-vista"><div><h1>Reportes</h1><input type="month" id="mes" value="${mes}"></div></div>
    <div class="tarjetas">
      <div class="tarjeta dato" style="--c:#16a34a"><span>Ingresos del mes</span><strong>${pesos(ing)}</strong></div>
      <div class="tarjeta dato" style="--c:#dc2626"><span>Egresos del mes</span><strong>${pesos(egr)}</strong></div>
      <div class="tarjeta dato" style="--c:var(--primario)"><span>Diferencia</span><strong>${pesos(ing - egr)}</strong></div>
      <div class="tarjeta dato" style="--c:#0ea5e9"><span>Recibidas / cerradas</span><strong>${recibidas.length} / ${entregadas.length}</strong></div>
      <div class="tarjeta dato" style="--c:#16a34a"><span>Reparadas / devueltas sin arreglo</span><strong>${entregadas.filter((o) => o.estado === 'entregado').length} / ${entregadas.filter((o) => o.estado === 'devuelto').length}</strong></div>
    </div>
    <div class="rejilla-2">
      <div class="tarjeta"><h3>Por técnico (órdenes cerradas)</h3>
        ${porTecnico.length ? `<table class="tabla compacta"><thead><tr><th>Técnico</th><th class="num">Órdenes</th><th class="num">Facturado</th><th class="num">Comisión</th></tr></thead>
        <tbody>${porTecnico.map((x) => `<tr><td>${h(x.u.nombre)}</td><td class="num">${x.n}</td><td class="num">${pesos(x.total)}</td><td class="num">${pesos(x.comision)}</td></tr>`).join('')}</tbody></table>
        <p class="nota">Comisión = % del técnico × mano de obra.</p>` : vacio('Sin órdenes entregadas este mes')}
      </div>
      <div class="tarjeta"><h3>Repuestos y productos más usados</h3>
        ${top.length ? `<table class="tabla compacta"><tbody>${top.map(([id, n]) => `<tr><td>${h(productos.find((p) => p.id === id)?.nombre || '—')}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table>` : vacio('Sin movimientos este mes')}
      </div>
      <div class="tarjeta"><h3>Egresos por categoría</h3>
        ${Object.keys(egresosCat).length ? `<table class="tabla compacta"><tbody>${Object.entries(egresosCat).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<tr><td>${h(k)}</td><td class="num">${pesos(v)}</td></tr>`).join('')}</tbody></table>` : vacio('Sin egresos')}
      </div>
      <div class="tarjeta"><h3>Estado actual de las órdenes recibidas en el mes</h3>
        ${porEstado.length ? `<table class="tabla compacta"><tbody>${porEstado.map(([k, n]) => `<tr><td>${h(k)}</td><td class="num">${n}</td></tr>`).join('')}</tbody></table>` : vacio('Sin órdenes')}
      </div>
    </div>`;
  $('#mes', el).onchange = (e) => ctx.ir('reportes', { mes: e.target.value });
}
