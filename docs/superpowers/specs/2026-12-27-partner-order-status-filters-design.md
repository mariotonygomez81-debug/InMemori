# Hito 216 — filtros server-side del historial de órdenes de aliados

## Objetivo
Permitir que una cuenta de aliado filtre sus órdenes por cualquiera de los estados comerciales existentes y que el filtro alcance todo el historial, no solo los registros ya cargados en el navegador.

## Diseño
- El endpoint existente `GET /api/partner/overview?section=orders` acepta `status=all|draft|pending_payment|paid|queued_render|ready_to_print|printed|shipped`.
- Los valores desconocidos se rechazan con HTTP 400 antes de consultar órdenes.
- La consulta conserva `partner_id = user.id`, donde `user.id` procede de `auth.getUser()`; aplica estado antes de ordenar y paginar.
- La UI vuelve a pedir offset 0 al cambiar el estado, transmite el estado en cada página adicional y muestra el total devuelto por el servidor.
- La búsqueda textual existente por identificador/plan sigue siendo local sobre las filas cargadas y se comunica expresamente. No se simula una búsqueda global.
- Los cambios de filtro invalidan respuestas anteriores para impedir que una carga atrasada restaure datos de otro estado.

## Restricciones
Sin migraciones, tablas, roles, permisos, dependencias, cambios RLS, operaciones remotas, Storage, Render, despliegues ni workflows manuales. No se ejecutan pruebas locales.

## Aceptación
1. Lista cerrada de estados y HTTP 400 para valores desconocidos.
2. Filtro server-side antes de paginación, con aislamiento de aliado autenticado.
3. Estado preservado en load-more y reinicio al cambiar.
4. Respuestas obsoletas no modifican el estado visible.
5. Estados vacíos, errores y carga siguen comunicándose.
6. La búsqueda local no se presenta como global.
