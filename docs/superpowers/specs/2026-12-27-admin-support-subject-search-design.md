# Búsqueda de conversaciones por asunto en el Centro de soporte administrativo

**Hito:** 213
**Fecha:** 2026-12-27
**Estado:** aprobada para construcción como parte de la continuidad solicitada de InMemori 1.0.

## Problema y resultado esperado

La bandeja administrativa de soporte ya permite filtrar por estado y paginar, pero no permite localizar una conversación concreta por su asunto. Cuando crece el número de solicitudes, el Administrador de la plataforma debe recorrer páginas o cambiar filtros para encontrarla.

Añadir una búsqueda por asunto en la bandeja administrativa, aplicada por la API antes de ordenar y paginar. La búsqueda será insensible a mayúsculas/minúsculas, ignorará espacios externos y tratará los caracteres de patrón SQL LIKE como texto literal, no como comodines proporcionados por el usuario.

## Experiencia
- Añadir un campo «Buscar por asunto» y un botón «Buscar» dentro del encabezado de la bandeja.
- La búsqueda se aplica al enviar el formulario, no en cada pulsación; esto evita consultas repetidas mientras se escribe y mantiene la navegación explícita.
- «Limpiar» vacía el campo y aplica la bandeja sin búsqueda.
- El filtro de estado actual se conserva al buscar o limpiar.
- Cada nueva búsqueda reinicia la lista, la paginación y la selección de conversación; la primera página vuelve a seleccionar una conversación que coincida si sigue disponible, o la primera del nuevo resultado.
- Las páginas siguientes conservan el mismo término de búsqueda.
- Mantener estados de carga/error, controles accesibles, historial append-only, diseño responsive y protección contra respuestas obsoletas.

## Contrato de API
- Reutilizar GET /api/admin/support/tickets.
- Parámetro opcional q, máximo 100 caracteres tras trim. Ausente o vacío equivale a no filtrar. Más de 100 caracteres devuelve HTTP 400 con error genérico de validación.
- Buscar solo en support_tickets.subject con coincidencia parcial ILIKE, sin distinguir mayúsculas/minúsculas.
- Escapar backslash, porcentaje y guion bajo para que se interpreten literalmente y no amplíen la búsqueda como comodines.
- Aplicar status y q antes de .range(offset, offset + PAGE_SIZE).
- Mantener PAGE_SIZE=50, MAX_OFFSET=100_000, orden estable, getAdminContext(), private, no-store y el modelo vigente de permisos.
- No incluir el historial de mensajes en la lista ni consultar perfiles para búsqueda.

## Seguridad y límites
- Solo sesión administrativa vigente según getAdminContext().
- No aceptar IDs de usuario ni parámetros de identidad desde el navegador.
- No usar .or() ni interpolar filtros compuestos. Aplicar .ilike('subject', pattern) mediante el builder existente.
- Sin migraciones, RPC nuevas, cambios RLS, Storage, pagos, roles, proveedores, Render, despliegues, dependencias ni recursos/costos nuevos.
- No cambiar la bandeja del titular.

## Criterios de aceptación
1. La búsqueda parcial por asunto ignora mayúsculas/minúsculas y espacios externos.
2. %, _ y backslash dentro de q se tratan como caracteres literales.
3. q vacío no altera los resultados.
4. q de más de 100 caracteres se rechaza antes de consultar datos.
5. El filtro de asunto se aplica antes de la paginación y se mantiene al cargar páginas adicionales.
6. Buscar/limpiar conserva el filtro de estado, reinicia el offset y evita mostrar una conversación seleccionada que no pertenece a los nuevos resultados.
7. Los errores y respuestas siguen siendo privados, no cacheables y sin detalles internos.
8. CI automática de aplicación, TypeScript y ESLint pasa. No se ejecutan pruebas locales ni workflows manuales.