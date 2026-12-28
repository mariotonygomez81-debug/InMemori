# Cierre Hito 180 — historial de órdenes del titular paginado

Fecha: 2026-12-26

## Objetivo
Completar el recorrido de «Mis órdenes» para que el titular pueda recorrer su historial completo sin una consulta inicial ilimitada.

## Gap verificado
El dashboard consultaba todas las órdenes del titular y recuperaba todos sus eventos de seguimiento en la carga inicial. A diferencia de la biblioteca de historias y de otras bandejas ya paginadas, el historial de compras no tenía carga incremental.

## Implementación
- La carga inicial obtiene 50 órdenes y una fila de anticipación, ordenadas por `created_at DESC, id DESC`.
- Nueva ruta privada `GET /api/dashboard/orders?offset=N`, con sesión Supabase Auth, filtro por el titular autenticado, offset validado, páginas de 50 y respuesta `private, no-store; Vary: Cookie`.
- Los eventos de seguimiento se consultan solo para los IDs de órdenes de la página devuelta.
- Nuevo componente `OrderCollection` con «Cargar más órdenes», contador, validación de payload, deduplicación, protección ante cargas concurrentes, estados accesibles y conservación de resultados visibles ante errores.
- La consulta acotada de órdenes vinculadas a las primeras 50 historias conserva las verificaciones de pago y elegibilidad Legado que utiliza la biblioteca, sin recuperar todo el historial de compras.
- Las matrices `API_SECURITY_MATRIX_HITO_036.md` y `API_SECURITY_MATRIX_HITO036.md` incluyen la ruta nueva.
- Sin migraciones, escrituras remotas, nuevos permisos, dependencias o recursos.

## Archivos
- `src/app/dashboard/page.tsx`
- `src/app/api/dashboard/orders/route.ts`
- `src/components/dashboard/OrderCollection.tsx`
- `tests/dashboard-workspace.test.ts`
- `docs/API_SECURITY_MATRIX_HITO_036.md`
- `docs/API_SECURITY_MATRIX_HITO036.md`
- Prompt Maestro V6, Historial Maestro y Prompt de Diseño UI/UX actualizados append-only.

## Verificación
- La CI automática de los commits funcional y documental se revisará sin iniciar ni reintentar workflows.
- PR #1 debe permanecer abierta Draft y sin merge; `main` no debe modificarse.
- No se ejecutan pruebas locales ni se realizan escrituras remotas Supabase/Storage, migraciones remotas, cambios Render o despliegues.
- El Prompt Maestro de Mejoras Futuras no se modifica.

Progreso global estimado: **97%**. Estimación manual de cobertura funcional, no métrica automática.


### Aclaración de continuidad — elegibilidad al paginar la biblioteca (Hito 180)

- La paginación de `GET /api/dashboard/stories` también devuelve, para los IDs de orden vinculados a esa página y verificados bajo el mismo titular autenticado, los conjuntos `verifiedPaidOrderIds` y `capsuleEligibleOrderIds`.
- `StoryCollection` incorpora esos conjuntos de forma acumulativa y deduplicada al anexar cada página. Así, las capacidades ya existentes de placas QR y cápsulas Legado no se pierden al cargar historias antiguas que no pertenecen a las órdenes recientes.
- La consulta de elegibilidad permanece acotada a los IDs de órdenes de las historias de la página, con filtro adicional por `user_id`; no se restaura la consulta ilimitada del historial de órdenes.
- Esta precisión conserva el comportamiento previo de Hito 177 y no amplía permisos ni cambia las reglas de pago.


### Verificación de cierre — Hito 180 (2026-12-26)

- Commit funcional verificado: `beed73f25c857128ddc51f3c01fbf27014e07449`.
- CI automática: **9/9 SUCCESS** — 7 workflows `pull_request` y 2 workflows `push`. Sin iniciar ni reintentar workflows manualmente.
- Pasaron TypeScript estricto, ESLint, pruebas automatizadas de aplicación y wizard, validación de migraciones en entorno aislado, integración PostgreSQL/cola/supervisor, helpers de audio privado, inventario de video de solo lectura y contratos estáticos de Docker/npm.
- PR #1 permanece abierta, Draft y sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no fue modificado (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias o costos nuevos.

