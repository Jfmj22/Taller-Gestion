// Listas fijas que usa toda la app.

export const ESTADOS = {
  recibido:   { nombre: 'Recibido',              color: '#64748b' },
  diagnostico:{ nombre: 'En diagnóstico',        color: '#0ea5e9' },
  aprobacion: { nombre: 'Esperando aprobación',  color: '#f59e0b' },
  repuesto:   { nombre: 'Esperando repuesto',    color: '#a855f7' },
  reparacion: { nombre: 'En reparación',         color: '#2563eb' },
  listo:      { nombre: 'Listo para entregar',   color: '#16a34a' },
  cancelado:  { nombre: 'Sin arreglo (por recoger)', color: '#dc2626' },
  entregado:  { nombre: 'Entregado – reparado',  color: '#334155' },
  devuelto:   { nombre: 'Devuelto sin reparar',  color: '#7f1d1d' }
};

export const ESTADOS_ACTIVOS = ['recibido', 'diagnostico', 'aprobacion', 'repuesto', 'reparacion', 'listo', 'cancelado'];
export const ESTADOS_CERRADOS = ['entregado', 'devuelto'];

export const ROLES = {
  dueno:     { nombre: 'Dueño' },
  admin:     { nombre: 'Administrador' },
  recepcion: { nombre: 'Recepción / Caja' },
  tecnico:   { nombre: 'Técnico' }
};

// Qué secciones del menú ve cada rol
export const PERMISOS = {
  dueno:     '*',
  admin:     '*',
  recepcion: ['inicio', 'ordenes', 'clientes', 'equipos', 'inventario', 'prestamos', 'caja'],
  tecnico:   ['inicio', 'ordenes', 'equipos', 'inventario', 'prestamos']
};

export const TIPOS_PRODUCTO = {
  repuesto:    'Repuesto',
  producto:    'Producto para venta',
  herramienta: 'Herramienta',
  reemplazo:   'Equipo de reemplazo'
};

export const METODOS_PAGO = ['Efectivo', 'Nequi', 'Daviplata', 'Transferencia', 'Tarjeta'];

export const ESTADOS_PRESTAMO = {
  prestado:  'Prestado',
  devuelto:  'Devuelto',
  consumido: 'Usado en orden',
  danado:    'Dañado',
  perdido:   'Perdido'
};

export const CONFIG_INICIAL = {
  id: 'negocio',
  nombre: 'Mi Taller',
  eslogan: 'Servicio técnico',
  nit: '',
  telefono: '',
  direccion: '',
  logo: '',
  colorPrimario: '#6d28d9',
  colorAcento: '#fbbf24',
  colorBarra: '#4c1d95',
  prefijo: '',
  consecutivo: 1,
  diasPrestamo: 7,
  diasSinRecoger: 15,
  valorRevision: 0,
  garantiaDias: 30,
  tiposEquipo: 'Impresora, Multifuncional, Fotocopiadora, Escáner, Plotter, Otro',
  textoRecibo: 'Los equipos no reclamados después de 30 días no son responsabilidad del taller. Garantía de 30 días sobre la reparación realizada.'
};
