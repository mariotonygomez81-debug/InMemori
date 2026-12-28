# Hito 214 — Filtro por tema en la bandeja administrativa de soporte

## Objetivo
Permitir que el Administrador de la plataforma reduzca las conversaciones privadas de soporte por tema, combinando el filtro con el estado y la búsqueda por asunto ya existentes.

## Estado actual observado
- `src/components/admin/SupportInbox.tsx` conserva el estado del filtro de estado y de búsqueda por asunto, y transmite ambos en cada página.
- `src/app/api/admin/support/tickets/route.ts` valida estado y búsqueda, y aplica ambos antes de paginar.
- La migración `062_private_support_center.sql` define seis categorías cerradas: `account`, `stories`, `orders`, `payments`, `technical`, `other`.
- La bandeja administrativa muestra el tema en el detalle, pero no permite filtrar por él.

## Diseño aprobado por continuidad del usuario
Añadir un selector «Tema» con opción «Todos los temas» y las seis categorías existentes. El servidor valida el valor contra esa lista y aplica igualdad exacta sobre `support_tickets.category` antes del orden y la paginación. El selector combina con estado y búsqueda por asunto; los tres parámetros se conservan al cargar páginas adicionales. Cambiar tema reinicia lista, offset y selección, y las respuestas anteriores no pueden contaminar el resultado nuevo.

## Límites
- Solo UI y API administrativa existente; no se crean roles, estados, categorías, tablas, RPC, migraciones ni dependencias.
- Mantener autorización `getAdminContext()`, respuesta `private, no-store`, PAGE_SIZE=50, MAX_OFFSET=100000, orden estable y protección contra respuestas obsoletas.
- No tocar el Centro de soporte del titular, mensajes append-only, Supabase remoto, Storage, Render, despliegues ni proveedores.
- Coste cero; CI automática existente, sin tests locales ni workflows manuales.

## Criterios de aceptación
1. «Todos los temas» no añade filtro SQL; cada categoría válida genera `.eq("category", category)`.
2. Valores de categoría desconocidos devuelven HTTP 400 antes de consultar `support_tickets`.
3. El filtro de tema se combina con estado y búsqueda y se aplica antes de `.range()`.
4. La primera página y cada página adicional incluyen el tema seleccionado.
5. Cambiar tema limpia la lista/selección y reinicia paginación; se conservan estado y búsqueda.
6. El selector tiene etiqueta accesible y las pruebas contractuales cubren categorías válidas, inválidas y persistencia de parámetros.
