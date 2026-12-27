# Hito 215 — filtros por estado en Mis órdenes

## Problema y objetivo
El titular puede consultar sus órdenes y cargar páginas adicionales, pero no puede aislar las órdenes según su etapa comercial. Añadir filtros server-side para encontrar rápidamente pagos pendientes, pagos confirmados, pedidos en preparación y envíos despachados.

## Comportamiento visible
En el panel «Mis órdenes» se muestra un grupo accesible de filtros:
- Todas
- Pago pendiente
- Pago confirmado
- En preparación
- Despachadas

Los grupos corresponden exclusivamente a estados ya existentes:
- pending: draft, pending_payment
- confirmed: paid
- processing: queued_render, ready_to_print, printed
- shipped: shipped

El filtro activo se conserva al cargar más páginas. Cambiarlo invalida peticiones anteriores, vacía la lista anterior, reinicia el offset y solicita la primera página del nuevo filtro. Un filtro sin resultados muestra un mensaje contextual, sin sugerir que la cuenta no tiene órdenes.

## Diseño técnico
- Extender GET /api/dashboard/orders con query param status opcional: all|pending|confirmed|processing|shipped.
- Validar status como lista cerrada. Valor desconocido devuelve HTTP 400 antes de consultar la tabla.
- Derivar user.id solo de supabase.auth.getUser(); nunca aceptar owner ID del cliente.
- Aplicar el filtro en la consulta orders antes de order/range. Para pending/processing usar .in("status", [...]); para confirmed/shipped usar .eq("status", ...); all no restringe.
- Mantener PAGE_SIZE=50, MAX_OFFSET=100000, orden estable por created_at e id, Cache-Control private/no-store y Vary Cookie.
- No cambiar los estados del dominio, la lógica de pagos, la creación/reintento de pagos, el tracking, ni el seguimiento por orden.

## Accesibilidad y experiencia
- Grupo con aria-label «Filtrar órdenes por estado» y botones con aria-pressed.
- Controles táctiles, composición responsive y lenguaje visual existente.
- Deshabilitar cambios mientras se solicita la primera página; las respuestas obsoletas nunca reemplazan la vista actual.
- La paginación incremental incluye siempre el filtro vigente.

## Límites
Sin nuevas tablas, migraciones, RPC, dependencias, roles, proveedores, operaciones reales, escrituras Supabase/Storage remoto, Render, despliegues ni costos. No ejecutar tests locales ni workflows manuales; usar CI automática existente. Mantener main intacta y PR #1 Draft/no fusionada.

## Aceptación
1. El endpoint acepta únicamente los cinco valores y rechaza otros con 400.
2. Cada grupo se traduce a los estados existentes definidos arriba, antes de paginar.
3. Todas mantiene el comportamiento actual.
4. El filtro combina con el usuario autenticado y conserva orden/paginación.
5. La UI solicita el filtro al servidor, persiste en load-more y evita respuestas obsoletas.
6. Los estados vacíos y de carga son contextuales y accesibles.
7. Los contratos cubren validación, mapping, owner scope, orden/paginación y UI.
