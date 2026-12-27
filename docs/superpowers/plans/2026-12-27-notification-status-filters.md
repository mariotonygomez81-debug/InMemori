# Hito 211 — Filtros de notificaciones por estado — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Incorporar filtros server-side «Todos» y «Sin leer» en la bandeja privada de notificaciones.

**Architecture:** El endpoint GET existente valida status=all|unread y filtra el feed por read_at solo en modo unread. El componente controla el filtro y su paginación; tras marcar como leído en modo unread recarga la primera página.

**Tech Stack:** Next.js App Router, React, TypeScript, Supabase server/admin clients, node:test contract suite.

**Spec:** docs/superpowers/specs/2026-12-27-notification-status-filters-design.md

## Global Constraints
- Solo dos cuentas: Usuario y Administrador de la plataforma; el centro pertenece al titular autenticado.
- Toda consulta user_notifications se limita por user_id=user.id derivado de auth.getUser().
- Mantener Cache-Control private, no-store, PAGE_SIZE=50 y MAX_OFFSET=100000.
- No migraciones, escrituras Supabase/Storage remoto, Render, despliegues, nuevos recursos ni workflows manuales.
- No modificar main ni fusionar PR #1; trabajar en chore/reproducible-npm-lock.
- No ejecutar pruebas locales; validar con CI automática existente.
- Prompt Maestro de Mejoras Futuras no se modifica.

## Review Focus
- Parámetro status desconocido o vacío: HTTP 400 sin consultar avisos.
- status=unread: filtrar el feed y el contador por el titular; no filtrar ni contar otra cuenta.
- Cambiar de filtro durante una petición: la respuesta antigua no debe sobrescribir la lista nueva.
- Paginar en unread: conservar status=unread y offset independiente del filtro anterior.
- Marcar como leído desde unread: el elemento desaparece después de confirmar PATCH y recargar; si PATCH falla, no se elimina.

---

### Task 1: Contratos RED para filtro y UI

**Files:**
- Modify: tests/notifications.test.ts

**Interfaces:**
- Consumes: GET /api/notifications con offset existente.
- Produces: contratos explícitos para status=all|unread, rechazo de status inválido, consulta feed filtrada, estado UI y paginación por filtro.

- [x] Añadir test que exige lectura de searchParams.get(status), validación de all/unread y HTTP 400 para un valor no admitido.
- [x] Añadir test que exige que el filtro unread aplique is(read_at, null) al feed ya limitado por user.id, sin eliminar la consulta separada de unreadCount.
- [x] Añadir test UI que exige controles «Todos»/«Sin leer», aria-pressed, query status, reinicio de offset y recarga tras PATCH confirmado en modo unread.
- [x] Confirmar que el contrato nuevo está presente antes de implementación; no ejecutar tests localmente.
- [x] Commit solo tests con mensaje test: cover notification status filters.

### Task 2: Implementación mínima API y componente

**Files:**
- Modify: src/app/api/notifications/route.ts
- Modify: src/components/dashboard/NotificationCenter.tsx

**Interfaces:**
- Consumes: contratos de Task 1.
- Produces: GET status opcional all|unread; UI con filtro all|unread; paginación ligada al filtro activo.

- [x] API: parsear status (default all), rechazar valores diferentes de all/unread con HTTP 400 y noStore.
- [x] API: aplicar .is(read_at, null) a feed solo cuando status=unread; conservar consulta unreadCount separada y owner-scoped.
- [x] UI: añadir estado filter, controles accesibles con aria-pressed y enviar status en cada GET.
- [x] UI: al cambiar filtro, invalidar páginas previas y cargar offset 0; conservar protección requestSequence para respuestas obsoletas.
- [x] UI: tras PATCH exitoso en unread, invalidar solicitudes anteriores y recargar la primera página; en all, conservar actualización local actual.
- [x] Mantener busy/loading, manejo de errores, enlaces y diseño responsive existente.
- [x] Commit implementación con mensaje feat: filter notification feed by read state.

### Task 3: Verificación automática y cierre documental

**Files:**
- Modify: docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md
- Modify: docs/HISTORIAL_MAESTRO_INMEMORI.md
- Modify: docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md

**Interfaces:**
- Consumes: API/UI de Task 2 y workflows automáticos existentes.
- Produces: evidencia CI, estado de rama/PR/main y registro append-only del Hito 211.

- [x] Consultar workflows automáticos disparados por commits; no iniciarlos ni reintentarlos manualmente.
- [x] Confirmar pruebas de aplicación, TypeScript y ESLint, además de workflows pertinentes, según lo que ejecute CI.
- [x] Si CI falla, corregir mediante test primero y commit en la rama existente; no afirmar cierre hasta verde.
- [x] Actualizar documentos rectores permitidos en modo append-only; mantener intacto Prompt Maestro de Mejoras Futuras.
- [x] Verificar HEAD, main, PR #1 Draft/open/unmerged y diff final.
- [x] Registrar progreso global como 95% salvo que la mejora demuestre avance sustancial verificable adicional.
- [x] Commit documental final.

## Execution record

- Review performed by the implementer (no subagent reviewer tool available); inspected the API, component, and contract-test diffs.
- RED observed in CI at e8f62d92eca5a5b4b9d85f3fd78baa9067867523; both new contracts failed for the intended missing behavior.
- GREEN functional HEAD: 2696d3db635640da77bac96e20459baeb087d270; 421/421 tests PASS, TypeScript and ESLint SUCCESS, npm audit reports 0 vulnerabilities; 7/7 pull_request and 3/3 push workflows SUCCESS.
- Documentation HEAD before this plan closure: 076e9d93e91e9906567be304601e630411cb2e7a. No remote deployment or data writes.
