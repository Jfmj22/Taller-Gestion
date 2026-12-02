// Configuración: datos del negocio, marca (logo y colores), reglas, respaldo e instalación.
import { guardar, exportarTodo, importarTodo } from '../db.js';
import { h, $, num, formObj, toast, confirmar, descargar, hoyISO, textoSobre } from '../ui.js';
import { leerConfig, registrarActividad } from '../logica.js';

const TEMAS = [
  { nombre: 'Morado', p: '#6d28d9', a: '#fbbf24', b: '#4c1d95' },
  { nombre: 'Azul', p: '#2563eb', a: '#fbbf24', b: '#1e3a8a' },
  { nombre: 'Amarillo', p: '#facc15', a: '#f97316', b: '#18181b' },
  { nombre: 'Verde', p: '#16a34a', a: '#fbbf24', b: '#14532d' },
  { nombre: 'Naranja', p: '#f97316', a: '#ef4444', b: '#1c1917' },
  { nombre: 'Gris oscuro', p: '#334155', a: '#f97316', b: '#1e293b' }
];

export async function render(el, ctx) {
  const c = await leerConfig();
  let logo = c.logo;
  el.innerHTML = `
    <div class="titulo-vista"><div><h1>Configuración</h1><p class="sutil">Cada negocio pone aquí su marca y sus reglas</p></div></div>
    <form id="f" class="config">
      <section class="tarjeta">
        <h2>Datos del negocio</h2>
        <div class="rejilla">
          <label>Nombre<input name="nombre" required value="${h(c.nombre)}"></label>
          <label>Eslogan / actividad<input name="eslogan" value="${h(c.eslogan)}"></label>
          <label>NIT<input name="nit" value="${h(c.nit)}"></label>
          <label>Teléfono<input name="telefono" value="${h(c.telefono)}"></label>
          <label class="ancho">Dirección<input name="direccion" value="${h(c.direccion)}"></label>
        </div>
      </section>
      <section class="tarjeta">
        <h2>Marca</h2>
        <div class="fila-logo">
          <div class="vista-logo" id="vista-logo">${logo ? `<img src="${logo}" alt="">` : 'Sin logo'}</div>
          <div>
            <input type="file" id="archivo-logo" accept="image/*">
            <button type="button" class="btn" id="quitar-logo">Quitar logo</button>
            <p class="nota">Se reduce automáticamente y se guarda en este equipo.</p>
          </div>
        </div>
        <div class="rejilla">
          <label>Color principal<input type="color" name="colorPrimario" value="${c.colorPrimario}"></label>
          <label>Color de acento<input type="color" name="colorAcento" value="${c.colorAcento}"></label>
          <label>Color de la barra lateral (tarjeta)<input type="color" name="colorBarra" value="${c.colorBarra}"></label>
        </div>
        <div class="temas">${TEMAS.map((t, i) => `<button type="button" class="tema" data-tema="${i}" title="${t.nombre}"><i style="background:${t.b}"></i><i style="background:${t.p}"></i><i style="background:${t.a}"></i></button>`).join('')}</div>
      </section>
      <section class="tarjeta">
        <h2>Órdenes</h2>
        <div class="rejilla">
          <label>Prefijo del número (opcional)<input name="prefijo" value="${h(c.prefijo)}" placeholder="Ej: A"></label>
          <label>Siguiente número<input name="consecutivo" inputmode="numeric" value="${c.consecutivo}"></label>
          <label>Alerta "sin recoger" después de (días)<input name="diasSinRecoger" inputmode="numeric" value="${c.diasSinRecoger}"></label>
          <label>Préstamos vencen a los (días)<input name="diasPrestamo" inputmode="numeric" value="${c.diasPrestamo}"></label>
          <label>Valor de revisión cuando no tiene arreglo<input name="valorRevision" inputmode="numeric" value="${c.valorRevision || 0}"></label>
          <label>Garantía de reparación (días)<input name="garantiaDias" inputmode="numeric" value="${c.garantiaDias ?? 30}"></label>
          <label class="ancho">Tipos de equipo (separados por coma)<input name="tiposEquipo" value="${h(c.tiposEquipo)}"></label>
          <label class="ancho">Texto al pie del recibo (condiciones, garantía)<textarea name="textoRecibo" rows="3">${h(c.textoRecibo)}</textarea></label>
        </div>
      </section>
      <div class="acciones barra-guardar"><button class="btn primario grande">Guardar configuración</button></div>
    </form>
    <section class="tarjeta">
      <h2>Respaldo de datos</h2>
      <p class="sutil">Mientras la app no esté conectada a la nube, todo vive en este navegador. Descarga un respaldo con frecuencia (por ejemplo, cada semana) y guárdalo en Drive o en una USB.</p>
      <div class="acciones izq">
        <button class="btn" id="exportar">Descargar respaldo</button>
        <label class="btn">Restaurar respaldo<input type="file" id="importar" accept=".json" hidden></label>
      </div>
    </section>
    <section class="tarjeta">
      <h2>Instalar en este equipo</h2>
      <p class="sutil">Instalada, la app abre en su propia ventana, con ícono en el escritorio, y funciona sin internet.</p>
      <button class="btn" id="instalar">Instalar app</button>
      <p class="nota" id="nota-instalar"></p>
    </section>`;

  const f = $('#f', el);
  const previsualizar = () => {
    const s = document.documentElement.style;
    s.setProperty('--primario', f.colorPrimario.value);
    s.setProperty('--texto-primario', textoSobre(f.colorPrimario.value));
    s.setProperty('--acento', f.colorAcento.value);
    s.setProperty('--barra', f.colorBarra.value);
    s.setProperty('--texto-barra', textoSobre(f.colorBarra.value));
    s.setProperty('--texto-acento', textoSobre(f.colorAcento.value));
  };
  ['colorPrimario', 'colorAcento', 'colorBarra'].forEach((n) => { f[n].oninput = previsualizar; });
  el.querySelectorAll('[data-tema]').forEach((b) => b.onclick = () => {
    const t = TEMAS[b.dataset.tema];
    f.colorPrimario.value = t.p; f.colorAcento.value = t.a; f.colorBarra.value = t.b;
    previsualizar();
  });

  $('#archivo-logo', el).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    logo = await reducirImagen(file, 256);
    $('#vista-logo', el).innerHTML = `<img src="${logo}" alt="">`;
  };
  $('#quitar-logo', el).onclick = () => { logo = ''; $('#vista-logo', el).textContent = 'Sin logo'; };

  f.onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(f);
    const nueva = {
      ...c, ...d, logo,
      consecutivo: Math.max(1, num(d.consecutivo)),
      diasSinRecoger: Math.max(1, num(d.diasSinRecoger)),
      diasPrestamo: Math.max(1, num(d.diasPrestamo)),
      valorRevision: Math.max(0, num(d.valorRevision)),
      garantiaDias: Math.max(0, num(d.garantiaDias))
    };
    await guardar('config', nueva);
    await registrarActividad('Cambió la configuración');
    toast('Configuración guardada');
    ctx.recargarConfig();
  };

  $('#exportar', el).onclick = async () => {
    const datos = await exportarTodo();
    descargar(`respaldo-${c.nombre.replace(/\W+/g, '-').toLowerCase()}-${hoyISO()}.json`, JSON.stringify(datos));
    toast('Respaldo descargado');
  };
  $('#importar', el).onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!(await confirmar('Restaurar reemplaza TODOS los datos actuales por los del respaldo. ¿Continuar?', 'Restaurar'))) return;
    try {
      await importarTodo(JSON.parse(await file.text()));
      toast('Respaldo restaurado');
      setTimeout(() => location.reload(), 600);
    } catch (err) {
      toast(err.message || 'No se pudo leer el archivo', 'error');
    }
  };

  const nota = $('#nota-instalar', el);
  if (window.matchMedia('(display-mode: standalone)').matches) {
    $('#instalar', el).remove();
    nota.textContent = 'La app ya está instalada en este equipo.';
  } else {
    $('#instalar', el).onclick = async () => {
      if (window.__instalar) {
        window.__instalar.prompt();
        await window.__instalar.userChoice;
        window.__instalar = null;
      } else {
        nota.textContent = 'En Chrome o Edge: abre el menú (⋮) → "Guardar y compartir" o "Aplicaciones" → "Instalar". En el celular: menú → "Agregar a la pantalla principal".';
      }
    };
  }
}

function reducirImagen(file, max) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const cv = document.createElement('canvas');
      cv.width = Math.round(img.width * k);
      cv.height = Math.round(img.height * k);
      cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(img.src);
      resolve(cv.toDataURL('image/png'));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}
