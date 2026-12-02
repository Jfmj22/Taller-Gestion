# Contexto del proyecto: taller-gestion

App web (PWA) para talleres de servicio técnico (impresoras, fotocopiadoras, etc.): órdenes de trabajo, clientes, equipos, inventario, préstamos, compras, caja y reportes. Pensada como **plantilla multi-negocio**: cada negocio pone su nombre, logo y colores en Configuración.

- Repositorio: `Jfmj22/taller-gestion` (rama `main`)
- Publicada en GitHub Pages: https://jfmj22.github.io/taller-gestion/
- Sin compilación: HTML + CSS + JavaScript con módulos ES. Se edita el archivo y listo.

## Estado actual (v1, dic 2026)
- Plantilla genérica: sin nombres ni colores de ningún negocio real. Colores por defecto: morado (principal `#6d28d9`, acento `#fbbf24`, barra `#4c1d95`). El texto de los botones principales se pone blanco o negro solo, según el color elegido (`textoSobre` en `ui.js`).
- Los datos viven **solo en el navegador** (IndexedDB). Aún no hay nube ni sincronización.
- Funciona sin internet gracias al service worker (`sw.js`) y se puede instalar como app.
- Respaldo manual: Configuración → Descargar / Restaurar respaldo (JSON).

## Estructura de archivos
| Archivo | Qué hace |
|---|---|
| `index.html` | Página base; carga `js/app.js` |
| `css/estilos.css` | Todos los estilos. Colores de marca en variables `--primario`, `--acento`, `--barra` |
| `sw.js` | Modo sin internet. **Subir `VERSION` cada vez que cambie un archivo** y agregar archivos nuevos a `ARCHIVOS`. Pide los archivos con `cache: 'no-cache'` y la app recarga sola cuando se activa una versión nueva |
| `manifest.webmanifest` + `icons/` | Datos para instalar la app |
| `js/app.js` | Menú lateral (grupos), navegación por `#/ruta`, aplica la marca, contadores del menú |
| `js/db.js` | Base de datos local (IndexedDB): `todos`, `obtener`, `guardar`, `borrar`, exportar/importar |
| `js/constantes.js` | Estados de orden, roles y permisos, tipos de producto, métodos de pago, configuración inicial |
| `js/logica.js` | Reglas de negocio: stock por movimientos, totales de orden, consecutivo, caja, actividad |
| `js/sesion.js` | Primer uso, inicio con PIN, permisos (`puedeVer`, `esAdmin`, `puedeCobrar`) |
| `js/ui.js` | Ayudas: modales, avisos, formato de pesos y fechas, impresión |
| `js/iconos.js` | Íconos SVG |
| `js/menu.js` | Lista de secciones (grupos, nombre, descripción, `oculto`). La usan la barra lateral y los accesos rápidos del Inicio |
| `js/modulos/*.js` | Una sección del menú por archivo; cada uno exporta `render(el, ctx, params)` |

## Menú (orden acordado)
La barra lateral está **escondida** y se abre con el botón de tres líneas (arriba a la izquierda, en una barra superior que también trae el nombre del negocio, un punto verde/naranja de internet y el botón +). Diseño de la barra: **tarjeta flotante** del color `--barra` (opción 3 del lienzo de opciones), ítem activo en blanco. Arriba: logo + nombre + botón **+** blanco (Nueva orden). Abajo: usuario/cerrar sesión y el aviso **Con internet / Sin internet** en una pastilla blanca. El contenido va en un panel blanco redondeado sobre un fondo tinte de la marca (`--fondo-app`). Texto de la barra blanco o negro automático (`--texto-barra`).

**Préstamos** está oculto en la barra y en los accesos (`oculto: true` en menu.js); se entra desde un botón en Productos y repuestos o desde la alerta de vencidos.

**Inicio:** buscador, alertas, accesos rápidos en cuadros por grupo (con contadores) y la tabla de equipos en el taller. Se quitaron las tarjetas de números y el botón Nueva orden.

Secciones: · Inicio · **Taller:** Órdenes, Clientes, Equipos · **Inventario:** Productos y repuestos, Préstamos, Compras y proveedores · **Dinero:** Caja, Reportes · **Administración:** Usuarios y técnicos, Configuración.

## Datos (stores de IndexedDB)
`config` (id `negocio`), `usuarios`, `clientes`, `ordenes`, `productos`, `movimientos`, `prestamos`, `proveedores`, `compras`, `caja`, `actividad`.
- Todo registro tiene `id` (UUID), `creado`, `actualizado` y `pendiente: 1` → preparado para sincronizar luego.
- **Stock = suma de `movimientos`** (no un número fijo), para que no se pisen los cambios al sincronizar varios equipos.
- Orden: `numero` (prefijo + consecutivo), `clienteId`, `equipo{tipo,marca,modelo,serial}`, `estado`, `items[]`, `manoObra`, `abonos[]`, `historial[]`.
- Préstamo: `productoId`, `cantidad`, `aTipo` (tecnico/cliente), `aId`, `ordenId`, `vence`, `estado` (prestado/devuelto/consumido/danado/perdido).

## Cierre de órdenes
Botón **Cerrar orden** en el detalle (solo quien puede cobrar). Ventana con dos resultados:
- **Reparado** → estado `entregado`; cobra el saldo (editable, avisa si queda saldo) y fija `garantiaHasta` (días en Configuración).
- **Sin reparación** → estado `devuelto`; el cobro se escribe ahí mismo (por defecto `valorRevision` de Configuración, puede ser **0**) y queda en `totalFinal`, que reemplaza el total de la orden. Repuestos del inventario marcados vuelven al stock. Si el cliente abonó más, se registra la devolución como egreso en Caja (abono negativo con `devolucion: true`). Motivo en `notaCierre`.
- Estado `cancelado` = "Sin arreglo (por recoger)": sigue activo hasta que se cierra.
- Al cerrar se ofrece imprimir el comprobante de salida.

## Roles
Dueño y Administrador: todo. Recepción: inicio, órdenes, clientes, equipos, inventario, préstamos, caja. Técnico: inicio, sus órdenes, equipos, inventario, sus préstamos.

## Pendiente / ideas siguientes
- Conectar a la nube (Supabase) con sincronización: cola de `pendiente: 1`, número de orden definitivo al sincronizar, tabla `negocios` + `negocio_id` + RLS para multi-negocio.
- Licencias / prueba gratuita por negocio.
- Lector de código de barras en órdenes e inventario.
- Cotizaciones, garantías, envío de recibo por WhatsApp como PDF.
