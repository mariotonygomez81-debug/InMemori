# Hito 218 — búsqueda en Mis órdenes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Añadir búsqueda server-side por UUID completo o nombre de plan en el historial autenticado del titular.

**Architecture:** El endpoint valida q y resuelve nombres de planes a IDs; filtra órdenes del usuario por UUID o plan antes de ordenar y paginar. El componente mantiene query/status como criterios aplicados y los reenvía en cada página.

**Tech Stack:** Next.js 15, React, TypeScript, Supabase JS, node:test/tsx.

**Spec:** docs/superpowers/specs/2026-12-27-owner-order-search-design.md

## Global Constraints
- Solo usuario autenticado; siempre `.eq("user_id", user.id)`.
- PAGE_SIZE=50, MAX_OFFSET=100000.
- q máximo 100; UUID completo exacto o nombre de plan parcial.
- Cache-Control private/no-store y Vary Cookie.
- Sin cambios en main, merge, despliegue, Render, Supabase remoto, Storage remoto, dependencias ni recursos.

## Review Focus
- Búsqueda vacía y límites 100/101.
- UUID exacto vs texto de plan y plan inexistente.
- Consulta sin coincidencias no debe quitar el filtro del propietario ni ampliar resultados.
- Cambio rápido de criterios no debe permitir respuestas antiguas.
- load-more debe conservar ambos criterios.

---

### Task 1: búsqueda por ID/plan de órdenes propias

**Files:**
- Modify: `src/app/api/dashboard/orders/route.ts`
- Modify: `src/components/dashboard/OrderCollection.tsx`
- Test: `tests/dashboard-workspace.test.ts`

**Interfaces:**
- API: GET `/api/dashboard/orders?offset=0&status=all&q=...`.
- UI: estado de consulta aplicada `q` y filtro existente `filter`.

- [ ] Añadir pruebas de contrato que detecten validación q, resolución de planes, filtro propietario antes de paginar, UUID exacto y persistencia q/status al cargar más.
- [ ] Verificar fallo RED mediante CI automática del commit test-only; no iniciar workflows manuales ni ejecutar pruebas locales.
- [ ] Implementar normalización y validación q (máximo 100); escapar comodines LIKE en búsqueda del plan.
- [ ] Resolver IDs desde `plans` con `name.ilike`; aplicar `.eq("id", q)` para UUID completo o `.in("plan_id", planIds)` para texto. Sin IDs coincidentes, responder página vacía con metadata consistente.
- [ ] Añadir búsqueda explícita, limpiar, mantener estado al cambiar búsqueda y filtros, y reenviar q/status en load-more.
- [ ] Revisar stale-response, accesibilidad, mensajes vacíos/errores y no filtrado client-side.
- [ ] Verificar GREEN con CI automática ya configurada en el commit funcional; sin ejecutar workflows manualmente.
- [ ] Commit funcional y actualización documental append-only.

## Cierre y verificación
- Verificar HEAD, main, PR #1 Draft/open/unmerged y workflows automáticos del SHA funcional.
- Actualizar los tres documentos rectores permitidos y el cuerpo del PR. No modificar Prompt Maestro de Mejoras Futuras.
- Declarar límites de verificación y revisión independiente con transparencia.
