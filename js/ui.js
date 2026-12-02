// Ayudas de interfaz reutilizables: formato, ventanas modales, avisos.

export const $ = (sel, el = document) => el.querySelector(sel);
export const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// Escapa texto para meterlo seguro dentro de HTML
export function h(v) {
  return String(v ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

const formatoPesos = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 });
export const pesos = (n) => formatoPesos.format(Number(n) || 0);
export const num = (v) => Number(String(v ?? '').replace(/[^\d.-]/g, '')) || 0;

export const fecha = (ts) => ts ? new Date(ts).toLocaleDateString('es-CO', { day: '2-digit', month: 'short', year: 'numeric' }) : '';
export const fechaHora = (ts) => ts ? new Date(ts).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const diasDesde = (ts) => Math.max(0, Math.floor((Date.now() - ts) / 86400000));
export const hoyISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const isoATs = (iso) => iso ? new Date(iso + 'T23:59:59').getTime() : null;
export const tsAISO = (ts) => {
  if (!ts) return '';
  const d = new Date(ts);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

export function formObj(form) {
  const o = {};
  new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
  return o;
}

export function toast(msg, tipo = 'ok') {
  let zona = $('#toasts');
  if (!zona) {
    zona = document.createElement('div');
    zona.id = 'toasts';
    document.body.appendChild(zona);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + tipo;
  t.textContent = msg;
  zona.appendChild(t);
  setTimeout(() => t.classList.add('fuera'), 2600);
  setTimeout(() => t.remove(), 3000);
}

// Ventana modal. Devuelve { el, cuerpo, cerrar }
export function modal({ titulo, cuerpo = '', ancho = 640, alCerrar }) {
  const fondo = document.createElement('div');
  fondo.className = 'modal-fondo';
  fondo.innerHTML = `
    <div class="modal" style="max-width:${ancho}px">
      <div class="modal-cab">
        <h2>${h(titulo)}</h2>
        <button class="btn-icono" data-cerrar aria-label="Cerrar">✕</button>
      </div>
      <div class="modal-cuerpo">${cuerpo}</div>
    </div>`;
  document.body.appendChild(fondo);
  const cerrar = () => {
    fondo.remove();
    document.removeEventListener('keydown', esc);
    if (alCerrar) alCerrar();
  };
  const esc = (e) => { if (e.key === 'Escape') cerrar(); };
  document.addEventListener('keydown', esc);
  fondo.addEventListener('mousedown', (e) => { if (e.target === fondo) cerrar(); });
  fondo.querySelector('[data-cerrar]').onclick = cerrar;
  const el = fondo.querySelector('.modal');
  const primerCampo = el.querySelector('input:not([type=hidden]),select,textarea');
  if (primerCampo) setTimeout(() => primerCampo.focus(), 50);
  return { el, cuerpo: el.querySelector('.modal-cuerpo'), cerrar };
}

export function confirmar(mensaje, textoSi = 'Sí, continuar') {
  return new Promise((resolve) => {
    let respondio = false;
    const m = modal({
      titulo: 'Confirmar',
      ancho: 420,
      cuerpo: `<p>${h(mensaje)}</p>
        <div class="acciones">
          <button class="btn" data-no>Cancelar</button>
          <button class="btn primario" data-si>${h(textoSi)}</button>
        </div>`,
      alCerrar: () => { if (!respondio) resolve(false); }
    });
    m.el.querySelector('[data-no]').onclick = () => m.cerrar();
    m.el.querySelector('[data-si]').onclick = () => { respondio = true; m.cerrar(); resolve(true); };
  });
}

export const opciones = (lista, seleccionado) => lista.map(([valor, texto]) =>
  `<option value="${h(valor)}" ${String(valor) === String(seleccionado ?? '') ? 'selected' : ''}>${h(texto)}</option>`
).join('');

export function insignia(texto, color) {
  return `<span class="insignia" style="--c:${color}">${h(texto)}</span>`;
}

export function vacio(texto) {
  return `<div class="vacio">${h(texto)}</div>`;
}

// Imprime un bloque de HTML (recibos, comprobantes)
export function imprimir(html) {
  let zona = $('#zona-impresion');
  if (!zona) {
    zona = document.createElement('div');
    zona.id = 'zona-impresion';
    document.body.appendChild(zona);
  }
  zona.innerHTML = html;
  setTimeout(() => window.print(), 100);
}

export function descargar(nombre, contenido, tipo = 'application/json') {
  const url = URL.createObjectURL(new Blob([contenido], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Texto blanco o negro según qué tan claro sea el color de fondo
export function textoSobre(hex) {
  const n = parseInt(String(hex).replace('#', ''), 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) > 165 ? '#111111' : '#ffffff';
}
