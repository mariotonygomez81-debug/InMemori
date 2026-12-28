# Hito 217 — búsqueda server-side del historial de órdenes de aliados

## Objetivo
Completar la búsqueda del historial B2B para que abarque todas las órdenes del aliado, no solo las filas ya cargadas en el navegador.

## Diseño
- El endpoint existente GET /api/partner/overview?section=orders acepta q opcional, normalizado con trim() y limitado a 100 caracteres; más de 100 devuelve HTTP 400.
- Un UUID completo se compara con orders.id; el nombre del plan se busca mediante coincidencia parcial e insensible a mayúsculas en plans.name.
- Los caracteres %, _ y backslash se escapan antes de construir el patrón LIKE. Los IDs de planes resultantes se combinan con el UUID de orden mediante un OR sobre orders.id y orders.plan_id.
- Búsqueda, estado y partner_id = user.id se aplican antes de orden estable y paginación. La identidad se obtiene únicamente de auth.getUser().
- La UI aplica debounce de 350 ms, reinicia la página al cambiar el texto, transmite q en cada página adicional y descarta respuestas obsoletas.
- El campo aclara que el identificador requiere el UUID completo; la búsqueda por nombre de plan admite coincidencia parcial.

## Restricciones
Sin migraciones, tablas, roles, permisos, cambios RLS, dependencias, escrituras remotas, Storage, Render, despliegues, workflows manuales ni pruebas locales. Mantener main intacta y PR #1 Draft/open/unmerged. No modificar Prompt Maestro de Mejoras Futuras.

## Aceptación
1. q vacío mantiene el comportamiento previo; más de 100 caracteres devuelve HTTP 400.
2. Búsqueda por UUID completo o nombre de plan parcial, con comodines tratados como texto literal.
3. Búsqueda y estado se aplican antes de paginar, siempre bajo partner_id = user.id.
4. q se conserva en load-more; cambios de texto/estado reinician offset.
5. Respuestas obsoletas no alteran los resultados actuales.
6. Se mantienen estados de carga, error y vacío, sin búsqueda local engañosa.