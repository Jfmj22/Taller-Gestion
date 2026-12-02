// Secciones de la app: las usa la barra lateral y los accesos rápidos del Inicio.
// `oculto: true` = no aparece en la barra ni en los accesos, pero la ruta sigue funcionando.
export const MENU = [
  { grupo: null, items: [
    { id: 'inicio', titulo: 'Inicio', desc: 'Resumen del día' }
  ]},
  { grupo: 'Taller', items: [
    { id: 'ordenes', titulo: 'Órdenes de trabajo', desc: 'Equipos recibidos y su estado' },
    { id: 'clientes', titulo: 'Clientes', desc: 'Datos e historial' },
    { id: 'equipos', titulo: 'Equipos', desc: 'Historial por serial' }
  ]},
  { grupo: 'Inventario', items: [
    { id: 'inventario', titulo: 'Productos y repuestos', desc: 'Stock, entradas y ajustes' },
    { id: 'prestamos', titulo: 'Préstamos', desc: 'Lo que salió y debe volver', oculto: true },
    { id: 'compras', titulo: 'Compras y proveedores', desc: 'Mercancía que entra' }
  ]},
  { grupo: 'Dinero', items: [
    { id: 'caja', titulo: 'Caja', desc: 'Ingresos, egresos y ventas' },
    { id: 'reportes', titulo: 'Reportes', desc: 'Números del mes' }
  ]},
  { grupo: 'Administración', items: [
    { id: 'usuarios', titulo: 'Usuarios y técnicos', desc: 'Accesos, roles y PIN' },
    { id: 'configuracion', titulo: 'Configuración', desc: 'Marca, colores y reglas' }
  ]}
];
