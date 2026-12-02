// Sesión del usuario: pantalla de primer uso, inicio con PIN y permisos.
import { todos, guardar, obtener } from './db.js';
import { CONFIG_INICIAL, PERMISOS, ROLES } from './constantes.js';
import { h, formObj, toast } from './ui.js';

export const sesion = { usuario: null };

const CLAVE = 'taller-sesion';

export function puedeVer(ruta) {
  const p = PERMISOS[sesion.usuario?.rol];
  return p === '*' || (Array.isArray(p) && p.includes(ruta));
}

export const esAdmin = () => ['dueno', 'admin'].includes(sesion.usuario?.rol);
export const puedeCobrar = () => ['dueno', 'admin', 'recepcion'].includes(sesion.usuario?.rol);

export async function restaurarSesion() {
  const id = sessionStorage.getItem(CLAVE);
  if (!id) return null;
  const u = await obtener('usuarios', id);
  if (u && u.activo !== false) sesion.usuario = u;
  return sesion.usuario;
}

export function cerrarSesion() {
  sessionStorage.removeItem(CLAVE);
  sesion.usuario = null;
  location.hash = '';
  location.reload();
}

// Primer uso: crear el negocio y el usuario dueño
function pantallaInicial(raiz, alTerminar) {
  raiz.innerHTML = `
    <div class="pantalla-acceso">
      <form class="tarjeta-acceso" autocomplete="off">
        <h1>Bienvenido</h1>
        <p class="sutil">Configura tu negocio para empezar. Todo se guarda en este equipo y luego podrás cambiarlo en Configuración.</p>
        <label>Nombre del negocio<input name="negocio" required placeholder="Pon el nombre de tu negocio"></label>
        <label>Eslogan o actividad<input name="eslogan" placeholder="Ej: Servicio técnico, Ferretería, Papelería…"></label>
        <label>Tu nombre<input name="nombre" required></label>
        <label>PIN de 4 dígitos (para entrar)<input name="pin" required inputmode="numeric" pattern="\\d{4}" maxlength="4" type="password"></label>
        <button class="btn primario grande">Crear y entrar</button>
      </form>
    </div>`;
  raiz.querySelector('form').onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await guardar('config', { ...CONFIG_INICIAL, nombre: d.negocio, eslogan: d.eslogan || CONFIG_INICIAL.eslogan });
    const u = await guardar('usuarios', { nombre: d.nombre, rol: 'dueno', pin: d.pin, activo: true, telefono: '', especialidad: '', comision: 0 });
    sesion.usuario = u;
    sessionStorage.setItem(CLAVE, u.id);
    alTerminar();
  };
}

function pantallaPin(raiz, usuarios, config, alTerminar) {
  raiz.innerHTML = `
    <div class="pantalla-acceso">
      <form class="tarjeta-acceso" autocomplete="off">
        ${config.logo ? `<img src="${config.logo}" alt="" class="logo-acceso">` : ''}
        <h1>${h(config.nombre)}</h1>
        <p class="sutil">¿Quién eres?</p>
        <div class="lista-usuarios">
          ${usuarios.map((u, i) => `
            <label class="chip-usuario">
              <input type="radio" name="usuario" value="${u.id}" ${i === 0 ? 'checked' : ''}>
              <span>${h(u.nombre)}<small>${h(ROLES[u.rol]?.nombre || '')}</small></span>
            </label>`).join('')}
        </div>
        <label>PIN<input name="pin" required inputmode="numeric" maxlength="4" type="password" autofocus></label>
        <button class="btn primario grande">Entrar</button>
      </form>
    </div>`;
  raiz.querySelector('form').onsubmit = (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const u = usuarios.find((x) => x.id === d.usuario);
    if (!u || String(u.pin) !== d.pin) {
      toast('PIN incorrecto', 'error');
      e.target.pin.value = '';
      return;
    }
    sesion.usuario = u;
    sessionStorage.setItem(CLAVE, u.id);
    alTerminar();
  };
}

export async function pedirAcceso(raiz, config, alTerminar) {
  const usuarios = (await todos('usuarios')).filter((u) => u.activo !== false);
  if (!usuarios.length) pantallaInicial(raiz, alTerminar);
  else pantallaPin(raiz, usuarios, config, alTerminar);
}
