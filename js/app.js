// Punto de entrada: arma la barra lateral, aplica la marca del negocio y navega entre secciones.
import { leerConfig, productosConStockBajo, prestamosVencidos } from './logica.js';
import { todos } from './db.js';
import { ESTADOS_ACTIVOS, ROLES } from './constantes.js';
import { sesion, restaurarSesion, pedirAcceso, puedeVer, cerrarSesion } from './sesion.js';
import { h, $, textoSobre } from './ui.js';
import { icono } from './iconos.js';
import { MENU } from './menu.js';

// Qué archivo carga cada sección (el orden y los nombres del menú están en menu.js)
const CARGAR = {
  inicio: () => import('./modulos/inicio.js'),
  ordenes: () => import('./modulos/ordenes.js'),
  clientes: () => import('./modulos/clientes.js'),
  equipos: () => import('./modulos/equipos.js'),
  inventario: () => import('./modulos/inventario.js'),
  prestamos: () => import('./modulos/prestamos.js'),
  compras: () => import('./modulos/compras.js'),
  caja: () => import('./modulos/caja.js'),
  reportes: () => import('./modulos/reportes.js'),
  usuarios: () => import('./modulos/usuarios.js'),
  configuracion: () => import('./modulos/configuracion.js')
};
const RUTAS = Object.fromEntries(MENU.flatMap((g) => g.items).map((r) => [r.id, { ...r, cargar: CARGAR[r.id] }]));

const raiz = document.getElementById('app');
let config;

export function aplicarMarca(c) {
  const s = document.documentElement.style;
  s.setProperty('--primario', c.colorPrimario);
  s.setProperty('--texto-primario', textoSobre(c.colorPrimario));
  s.setProperty('--acento', c.colorAcento);
  s.setProperty('--barra', c.colorBarra);
  s.setProperty('--texto-barra', textoSobre(c.colorBarra));
  s.setProperty('--texto-acento', textoSobre(c.colorAcento));
  document.title = c.nombre;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = c.colorBarra;
}

function leerRuta() {
  const [ruta, query] = location.hash.replace(/^#\/?/, '').split('?');
  return { id: RUTAS[ruta] ? ruta : 'inicio', params: Object.fromEntries(new URLSearchParams(query || '')) };
}

export function ir(id, params = {}) {
  const q = new URLSearchParams(params).toString();
  const destino = '#/' + id + (q ? '?' + q : '');
  if (location.hash === destino) navegar();
  else location.hash = destino;
}

function dibujarMarco() {
  const u = sesion.usuario;
  raiz.innerHTML = `
    <aside class="barra" id="barra">
      <div class="marca">
        ${config.logo ? `<img src="${config.logo}" alt="">` : `<div class="marca-inicial">${h(config.nombre.slice(0, 1))}</div>`}
        <div><strong>${h(config.nombre)}</strong><small>${h(config.eslogan)}</small></div>
        <button class="btn-mas" id="btn-nueva" title="Nueva orden" aria-label="Nueva orden">${icono('mas', 20)}</button>
      </div>
      <nav>
        ${MENU.map((g) => {
          const visibles = g.items.filter((r) => !r.oculto && puedeVer(r.id));
          if (!visibles.length) return '';
          return `${g.grupo ? `<div class="grupo">${g.grupo}</div>` : ''}
            ${visibles.map((r) => `<a href="#/${r.id}" data-ruta="${r.id}">${icono(r.id)}<span>${r.titulo}</span><b class="contador" data-contador="${r.id}"></b></a>`).join('')}`;
        }).join('')}
      </nav>
      <div class="pie-barra">
        <div><strong>${h(u.nombre)}</strong><small>${h(ROLES[u.rol]?.nombre)}</small></div>
        <button class="btn-icono" id="btn-salir" title="Cerrar sesión" aria-label="Cerrar sesión">${icono('salir')}</button>
      </div>
      <div class="estado-red" id="estado-red"></div>
    </aside>
    <div class="cortina" id="cortina"></div>
    <main class="principal">
      <header class="cabecera">
        <button class="btn-icono btn-menu" id="btn-menu" aria-label="Abrir menú" title="Menú">${icono('menu', 22)}</button>
        <strong>${h(config.nombre)}</strong>
        <span class="punto-red" id="punto-red" title=""></span>
        <button class="btn-mas" id="btn-nueva-movil" aria-label="Nueva orden">${icono('mas', 18)}</button>
      </header>
      <div id="vista"></div>
    </main>`;

  $('#btn-salir').onclick = cerrarSesion;
  const abrirNueva = async () => {
    cerrarMenuMovil();
    const m = await import('./modulos/ordenes.js');
    m.nuevaOrden(contexto(), () => { navegar(); });
  };
  $('#btn-nueva').onclick = abrirNueva;
  $('#btn-nueva-movil').onclick = abrirNueva;
  $('#btn-menu').onclick = () => document.body.classList.add('menu-abierto');
  $('#cortina').onclick = cerrarMenuMovil;
  actualizarRed();
}

const cerrarMenuMovil = () => document.body.classList.remove('menu-abierto');
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarMenuMovil(); });

function actualizarRed() {
  const punto = $('#punto-red');
  if (punto) {
    punto.className = 'punto-red ' + (navigator.onLine ? 'en-linea' : 'sin-red');
    punto.title = navigator.onLine ? 'Con internet' : 'Sin internet';
  }
  const el = $('#estado-red');
  if (!el) return;
  el.className = 'estado-red ' + (navigator.onLine ? 'en-linea' : 'sin-red');
  el.innerHTML = navigator.onLine
    ? '<div>Con internet<small>Datos guardados en este equipo</small></div>'
    : '<div>Sin internet<small>Puedes seguir trabajando normal</small></div>';
}
window.addEventListener('online', actualizarRed);
window.addEventListener('offline', actualizarRed);

export async function refrescarContadores() {
  const [ordenes, bajos, vencidos] = await Promise.all([todos('ordenes'), productosConStockBajo(), prestamosVencidos()]);
  const poner = (id, n, alerta) => {
    document.querySelectorAll(`[data-contador="${id}"]`).forEach((el) => {
      el.textContent = n || '';
      el.classList.toggle('alerta', !!alerta);
    });
  };
  poner('ordenes', ordenes.filter((o) => ESTADOS_ACTIVOS.includes(o.estado)).length);
  poner('inventario', bajos.length, true);
  poner('prestamos', vencidos.length, true);
}

function contexto() {
  return { usuario: sesion.usuario, config, ir, refrescar: navegar, refrescarContadores, recargarConfig };
}

async function recargarConfig() {
  config = await leerConfig();
  aplicarMarca(config);
  dibujarMarco();
  await navegar();
}

let navegando = 0;
async function navegar() {
  const turno = ++navegando;
  const { id, params } = leerRuta();
  const destino = puedeVer(id) ? id : 'inicio';
  document.querySelectorAll('.barra nav a').forEach((a) => a.classList.toggle('activo', a.dataset.ruta === destino));
  cerrarMenuMovil();
  const vista = $('#vista');
  const modulo = await RUTAS[destino].cargar();
  if (turno !== navegando) return;
  vista.innerHTML = '';
  vista.scrollTop = 0;
  await modulo.render(vista, contexto(), params);
  refrescarContadores();
}

async function iniciar() {
  config = await leerConfig();
  aplicarMarca(config);
  const listo = async () => {
    config = await leerConfig();
    aplicarMarca(config);
    dibujarMarco();
    window.addEventListener('hashchange', navegar);
    await navegar();
  };
  if (await restaurarSesion()) listo();
  else pedirAcceso(raiz, config, listo);
}

// Modo sin conexión: registra el service worker que guarda la app en el equipo
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => reg.update()).catch(() => {});
  // Cuando se instala una versión nueva de la app, recarga una vez para mostrarla
  let recargado = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (recargado || !navigator.serviceWorker.controller) return;
    recargado = true;
    location.reload();
  });
}

// Botón "Instalar app" (Configuración lo usa)
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__instalar = e;
});

iniciar();
