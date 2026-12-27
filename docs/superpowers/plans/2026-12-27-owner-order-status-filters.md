# Mis órdenes: filtros server-side por estado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Permitir que el titular filtre su historial completo de órdenes por etapa comercial existente.

**Architecture:** El endpoint de historial acepta un grupo de estado cerrado y lo traduce a igualdad o IN en la consulta autenticada, antes de paginar. El componente del panel obtiene la primera página del filtro seleccionado y mantiene ese filtro en todas las páginas siguientes.

**Tech Stack:** Next.js App Router, TypeScript, React, Supabase query builder, node:test contractual en CI.

**Spec:** `docs/superpowers/specs/2026-12-27-owner-order-status-filters-design.md`

## Global Constraints
- Dos roles: Usuario y Administrador de la plataforma.
- Mantener user.id derivado de auth.getUser(), private/no-store, Vary Cookie, PAGE_SIZE=50, MAX_OFFSET=100000 y orden estable.
- No crear estados, tablas, migraciones, RPC, dependencias ni recursos.
- Sin pruebas locales ni workflows manuales; usar solo CI automática existente.
- No escribir en Supabase/Storage remoto, modificar Render/AutoDeploy, desplegar, fusionar PR ni modificar main.

## Review Focus
- Grupo desconocido: HTTP 400 antes de consultar orders.
- pending y processing: IN contiene exactamente los estados especificados.
- Orden confirmada o despachada: igualdad exacta.
- Respuesta anterior en vuelo al cambiar filtro: no debe contaminar la lista nueva.
- Load-more: siempre envía el filtro actual y conserva offset/orden.

---

### Task 1: Contratos

**Files:**
- Modify: `tests/dashboard-workspace.test.ts`

**Interfaces:**
- API query param `status=all|pending|confirmed|processing|shipped`.
- UI filter values idénticos a los del endpoint.

- [ ] Añadir contratos para validación, traducción de grupos, filtro antes de range, owner scope y headers.
- [ ] Añadir contratos para botones accesibles, aria-pressed, consulta inicial filtrada, filtro en load-more y protección request sequence.
- [ ] Observar RED en CI automática si GitHub inicia workflows; no usar workflows manuales ni tests locales.
- [ ] Commit test-only.

### Task 2: Endpoint

**Files:**
- Modify: `src/app/api/dashboard/orders/route.ts`

- [ ] Validar el parámetro status con lista cerrada y devolver HTTP 400 para valor desconocido.
- [ ] Traducir pending => [draft,pending_payment], confirmed => paid, processing => [queued_render,ready_to_print,printed], shipped => shipped.
- [ ] Aplicar los filtros antes de order/range, conservando autenticación owner-scoped y no-store.
- [ ] Commit funcional de API.

### Task 3: Panel de órdenes

**Files:**
- Modify: `src/components/dashboard/OrderCollection.tsx`

- [ ] Añadir grupo accesible de cinco filtros y estado local del filtro.
- [ ] Cambiar de filtro invalida peticiones anteriores, reinicia offset/lista y carga la primera página.
- [ ] La carga incremental transmite el filtro actual y conserva validación de payload, deduplicación y errores.
- [ ] Mensaje vacío contextual y estados de carga claros.
- [ ] Commit funcional de UI.

### Task 4: Verificación y documentación

**Files:**
- Append: `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`
- Append: `docs/HISTORIAL_MAESTRO_INMEMORI.md`
- Append: `docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md`
- Update PR #1 body.
- Append completion to this plan.

- [x] CI automática consultada: 7/7 pull_request + 2/2 push SUCCESS; suite 432/432, TypeScript, ESLint y workflows complementarios SUCCESS.
- [x] HEAD/PR/base/compare verificados; main intacta; Prompt Maestro de Mejoras Futuras conserva su blob SHA.
- [x] Límites, evidencia, TDD no observado en RED, ausencia de revisor independiente y progreso 95% registrados en los tres documentos rectores y PR #1.


## Ejecución y verificación final (2026-12-27)
- Contratos test-only: `9faf823bccb90fa32d91339f14b3148386c57492`.
- API: `062b5574c588410ae12dba0f6a78ee8eae891d12`.
- UI inicial: `78aea5ab638de84178a33db46520476d34e0ede4`; corrección de visibilidad de error: `9ee9490833cb8ab5e0639eeebcacb719c94ed7f4`; contrato de error: `eb32c8106bd68cffd4f88d8f96361f5abd4fdd99`; alineación de tests heredados: `020fbc704c6aa55c31911fb1db53e20a409f8b38`; etiqueta «Pendientes» y aserción final: `98746f7de7924fcb1ae6ec437366c5d1b713274a`, `d87302f0afe069e8bbbd899e0365c64817503988`; especificación ajustada: `b749404b75658ffc01c9571648f382737eaf77c5`.
- CI del HEAD `b749404b75658ffc01c9571648f382737eaf77c5`: 7/7 pull_request + 2/2 push SUCCESS. Aplicación 432/432 PASS; TypeScript SUCCESS; ESLint 0 errores/5 warnings preexistentes; npm audit 0 vulnerabilidades.
- Workflows de migraciones PostgreSQL desechable, integración queue/render, supervisor, audio privado, inventario read-only y Docker runtime contract SUCCESS.
- Sin pruebas locales ni workflows manuales; sin escrituras remotas ni despliegue.
- Revisión final: inspección del endpoint, del estado de la UI y del diff. No se dispuso de un subagente/revisor independiente.
- Progreso global 95%, manual y provisional.
