// Base de datos local del navegador (IndexedDB).
// Cada "store" es como una tabla. Todos los registros llevan un id único (UUID).
// Cada vez que se guarda algo, se marca con `actualizado` y `pendiente: 1`,
// para que en el futuro un módulo de sincronización sepa qué enviar a la nube.

const DB_NOMBRE = 'taller-gestion';
const DB_VERSION = 1;

export const STORES = [
  'config', 'usuarios', 'clientes', 'ordenes', 'productos', 'movimientos',
  'prestamos', 'proveedores', 'compras', 'caja', 'actividad'
];

let conexion;

function abrir() {
  if (conexion) return conexion;
  conexion = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NOMBRE, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return conexion;
}

async function operar(store, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, modo);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req ? req.result : undefined);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export function uid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
}

export const todos = (store) => operar(store, 'readonly', (s) => s.getAll());
export const obtener = (store, id) => operar(store, 'readonly', (s) => s.get(id));
export const borrar = (store, id) => operar(store, 'readwrite', (s) => s.delete(id));

export async function guardar(store, registro) {
  if (!registro.id) registro.id = uid();
  if (!registro.creado) registro.creado = Date.now();
  registro.actualizado = Date.now();
  registro.pendiente = 1;
  await operar(store, 'readwrite', (s) => s.put(registro));
  return registro;
}

// Respaldo completo en un objeto JSON
export async function exportarTodo() {
  const datos = { app: 'taller-gestion', version: DB_VERSION, fecha: new Date().toISOString() };
  for (const s of STORES) datos[s] = await todos(s);
  return datos;
}

export async function importarTodo(datos) {
  if (!datos || datos.app !== 'taller-gestion') throw new Error('El archivo no es un respaldo válido');
  for (const s of STORES) {
    if (!Array.isArray(datos[s])) continue;
    await operar(s, 'readwrite', (st) => st.clear());
    for (const r of datos[s]) await operar(s, 'readwrite', (st) => st.put(r));
  }
}
