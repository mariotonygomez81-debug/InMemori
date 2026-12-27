# Filtros de conversaciones del Centro de soporte — diseño

## Intención
Permitir que cada titular encuentre sus conversaciones privadas según el estado de seguimiento, sin tener que recorrer una lista cronológica extensa. La bandeja administrativa ya filtra por estado; el espacio del titular debe ofrecer una vista equivalente y comprensible.

## Alcance
- Incorporar filtros «Todas», «Activas», «Esperando tu respuesta» y «Resueltas».
- Aplicar filtros en la consulta del servidor antes de ordenar y paginar.
- Mantener la paginación incremental de 50 conversaciones, la selección válida, el historial incremental de mensajes y las respuestas.
- Conservar autenticación, aislamiento por `user.id`, respuestas `private, no-store`, protección CSRF y los estados de carga/error.

## Mapeo de estados
- `all`: todos los estados existentes.
- `active`: `open` e `in_progress`.
- `waiting_user`: `waiting_user`.
- `resolved`: `resolved` y `closed`.

## Enfoques considerados
1. Filtrar solo en el navegador: simple, pero incorrecto con más de 50 conversaciones y paginación.
2. Añadir un parámetro validado al GET del titular y filtrar en la consulta antes de `range`: elegido porque mantiene datos acotados, paginación correcta y patrón server-side ya usado por el producto.
3. Crear un endpoint separado por estado: descartado por duplicar contrato y aumentar superficie de mantenimiento.

## Restricciones y no objetivos
- Sin migraciones, RPC, escrituras remotas, cambios RLS, roles, proveedores, infraestructura ni dependencias.
- No cambiar los estados ni la máquina de estados de soporte.
- No modificar la bandeja administrativa.
- No exponer conversaciones de otras cuentas ni aceptar IDs de titular desde el cliente.

## Aceptación
- Estados desconocidos responden HTTP 400.
- Los filtros activos/resueltos agrupan exactamente los estados indicados.
- El filtro se aplica antes de paginar y el offset se reinicia al cambiarlo.
- La interfaz indica el filtro activo con `aria-pressed`, conserva el resto del flujo y maneja respuestas antiguas.
- Los contratos automáticos de CI pasan; no se ejecutan pruebas locales ni workflows manuales.
