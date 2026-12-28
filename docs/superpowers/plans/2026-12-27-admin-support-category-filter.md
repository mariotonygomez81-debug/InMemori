# Filtro por tema en la bandeja administrativa de soporte — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir un filtro administrativo por las seis categorías existentes de soporte, combinado con estado y búsqueda.

**Architecture:** El endpoint administrativo valida una categoría cerrada y aplica igualdad exacta en la consulta antes de paginar. El componente conserva el tema seleccionado en la primera página y en las páginas siguientes; al cambiarlo reinicia la lista.

**Tech Stack:** Next.js App Router, TypeScript, React, Supabase query builder, node:test contractual en CI.

**Spec:** `docs/superpowers/specs/2026-12-27-admin-support-category-filter-design.md`

## Global Constraints
- Mantener dos roles de cuenta: Usuario y Administrador de la plataforma.
- Mantener `getAdminContext()`, `private, no-store`, PAGE_SIZE=50, MAX_OFFSET=100000 y orden estable.
- No añadir categorías, roles, tablas, migraciones, dependencias ni recursos.
- No ejecutar pruebas locales ni workflows manuales; usar únicamente CI automática existente.
- No escribir en Supabase/Storage remoto, no modificar Render/AutoDeploy y no desplegar.
- Mantener `main` intacta y PR #1 Draft/no fusionada.

## Review Focus
- Categoría desconocida: HTTP 400 antes de consulta.
- «Todos los temas»: no restringe resultados.
- Tema combinado con estado y q: los tres filtros se aplican antes de paginar.
- Cambio de tema con una petición previa en vuelo: la respuesta anterior no reemplaza la lista nueva.
- Carga incremental: todas las páginas conservan tema, estado y q.

---

### Task 1: Contratos del filtro administrativo por tema

**Files:**
- Modify: `tests/support-center.test.ts`

**Interfaces:**
- Consumes: rutas actuales de bandeja administrativa.
- Produces: contratos para validación, consulta server-side, UI y paginación.

- [ ] **Step 1: Añadir contratos RED**
  - Categorías aceptadas: account, stories, orders, payments, technical, other.
  - Rechazar unknown category antes de `from("support_tickets")`.
  - Aplicar `.eq("category", category)` antes de `.range()`.
  - La UI envía `category` en primera página y load-more y reinicia selección/paginación al cambiar.
  - Selector etiquetado «Tema» y opción «Todos los temas».
- [ ] **Step 2: Observar RED en CI automática**
  - Esperado: nuevos contratos fallan porque la API/UI aún no implementan category.
- [ ] **Step 3: Commit test-only**

### Task 2: Implementación mínima

**Files:**
- Modify: `src/app/api/admin/support/tickets/route.ts`
- Modify: `src/components/admin/SupportInbox.tsx`
- Test: `tests/support-center.test.ts`

**Interfaces:**
- API: query param opcional `category`, con lista cerrada de seis valores.
- UI: estado category, default `all`; query param solo cuando no es `all`.

- [ ] **Step 1: Validar category después de autorización y antes de consultar**
  - Ausente o `all`: sin filtro.
  - Valor no incluido en la lista: HTTP 400.
  - Categoría válida: `.eq("category", category)`.
- [ ] **Step 2: Conectar selector accesible**
  - Etiqueta «Tema»; opción «Todos los temas» y las seis categorías en español.
  - Conservar status y q al cambiar categoría.
  - Incluir category en load y loadMore.
  - Reiniciar tickets, selectedId, hasMore y offset al cambiar categoría.
- [ ] **Step 3: Observar GREEN en CI automática**
  - Esperado: suite aplicación, TypeScript y ESLint SUCCESS.
- [ ] **Step 4: Commit funcional**

### Task 3: Cierre documental y verificación

**Files:**
- Append: `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`
- Append: `docs/HISTORIAL_MAESTRO_INMEMORI.md`
- Append: `docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md`
- Modify PR #1 body.

- [ ] **Step 1: Registrar evidencia RED/GREEN y límites reales**
- [ ] **Step 2: Verificar SHA funcional CI, HEAD, main, PR y estado de workflows**
- [ ] **Step 3: Cerrar Hito 214 sin modificar Prompt Maestro de Mejoras Futuras**


## Ejecución y verificación (2026-12-27)
- Especificación y plan guardados antes de los cambios funcionales.
- Contratos añadidos en commit test-only `8ac0906d686ed94c69b2acfe6395992326d8280a`; la CI no devolvió ejecuciones para ese SHA, por lo que no se observó RED en ese commit.
- API/UI implementadas en `948de0bffc1d276fbb6b331c8c4158f0a5cbaa4a` y `a094278a748d949980ef7bec6184d8ec53cffc42`; aserción de contrato alineada en `3c7c1f20e14ecbe914ec7d5d6a08ac8c4edc2ab`.
- CI automática del HEAD documental: 7/7 pull_request y 2/2 push SUCCESS; aplicación 430/430 PASS, TypeScript SUCCESS y ESLint 0 errores/5 advertencias preexistentes. Los workflows de migraciones y PostgreSQL desechable también SUCCESS.
- No tests locales, workflows manuales, despliegues ni operaciones remotas. Revisión final independiente por subagente no disponible; se realizó inspección de código/diff y verificación de contratos mediante CI.
- Progreso global se mantiene en 95%, manual y provisional.
