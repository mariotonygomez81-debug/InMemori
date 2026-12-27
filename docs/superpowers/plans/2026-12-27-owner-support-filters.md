# Filtros de conversaciones del Centro de soporte — Implementation Plan

> **For agentic workers:** Implementar cada tarea en la rama existente mediante GitHub; pruebas RED/GREEN verificadas únicamente por CI automática. No ejecutar pruebas locales ni workflows manuales.

**Goal:** Añadir filtros server-side a la bandeja privada de soporte del titular.

**Architecture:** Extender el GET existente con un parámetro `status` validado y mapearlo a los estados reales de `support_tickets`. La UI conserva el patrón actual de carga, selección, paginación y control de respuestas obsoletas.

**Tech Stack:** Next.js App Router, TypeScript, Supabase server client, Zod y pruebas de contrato Node existentes.

**Spec:** `docs/superpowers/specs/2026-12-27-owner-support-filters-design.md`

## Global Constraints
- Trabajar solo en `chore/reproducible-npm-lock`; mantener `main` intacta y PR #1 abierta en Draft, sin merge.
- Coste cero; no desplegar ni cambiar Render/AutoDeploy.
- No realizar escrituras/migraciones en Supabase remoto ni operaciones Storage/proveedores/workers.
- No ejecutar tests locales, Docker ni workflows manuales; usar solo CI automática existente.
- Mantener dos tipos de cuenta, autenticación y titularidad server-side.
- Mantener el Prompt Maestro de Mejoras Futuras intacto.
- Aplicar filtro antes de paginación; PAGE_SIZE=50 y MAX_OFFSET=100000.

## Files
- Modify `src/app/api/support/tickets/route.ts`: validar y aplicar `status`.
- Modify `src/components/dashboard/SupportCenter.tsx`: estado y controles de filtro, solicitudes filtradas.
- Modify `tests/support-center.test.ts`: contratos RED/GREEN.
- Append Hito 212 a Prompt Maestro V6, Historial Maestro y Diseño UI/UX después de CI verde.

## Review Focus
- Estado desconocido: HTTP 400 sin consultar datos.
- `active`: incluir open e in_progress y excluir waiting_user.
- `resolved`: incluir resolved y closed.
- Cambiar filtro durante una carga: respuesta antigua no debe reemplazar la lista nueva.
- Paginación: nextOffset debe avanzar solo dentro del conjunto filtrado y reiniciarse a cero al cambiar filtro.

### Task 1: Contratos de API y UI
**Files:** Modify `tests/support-center.test.ts`.
- [x] Añadir contrato que exige validación estricta de all|active|waiting_user|resolved y filtros .in/.eq antes de range.
- [x] Añadir contrato UI para controles accesibles y status en GET inicial y carga incremental.
- [x] Commit solo de pruebas y verificar CI RED por las aserciones nuevas.

### Task 2: Filtro server-side
**Files:** Modify `src/app/api/support/tickets/route.ts`.
- [x] Validar el parámetro status, default all; rechazar otros valores con 400.
- [x] Aplicar active mediante .in(status,[open,in_progress]), waiting_user mediante .eq y resolved mediante .in(status,[resolved,closed]), antes de range.
- [x] Commit y verificar CI GREEN para contratos de API.

### Task 3: Controles del titular
**Files:** Modify `src/components/dashboard/SupportCenter.tsx`.
- [x] Añadir filtro controlado con aria-pressed, manteniendo el sistema visual actual.
- [x] Enviar status en primera página y páginas posteriores; cambio de filtro reinicia selección/paginación de forma segura.
- [x] Commit y verificar CI GREEN, TypeScript y lint en la CI existente.

### Task 4: Cierre
- [x] Revisar diff y riesgos de titularidad, paginación y carreras.
- [x] Actualizar append-only los tres documentos rectores permitidos; dejar Mejoras Futuras intacto.
- [x] Verificar HEAD, main, PR #1 y CI final; registrar evidencia y límites.


## Completion record — 2026-12-27

- Implemented in commits `58df01a0e8595f266a2761f8508bc4d6672d4495` (API), `ea3654ba9ed435dd441ec6511d5886a51878b52b` (UI) and subsequent contract-alignment commits.
- Functional verification on `f4b9deb5d7ace8d8989faa33f28fe9790f4cfac4`: 423/423 application tests PASS, TypeScript SUCCESS, ESLint 0 errors / 5 pre-existing warnings; 7/7 pull_request workflows SUCCESS.
- Final documentation and PR record: `0f65de0d29ad160488945b17be56d64fe76ded6e`.
- Final self-review found no critical or important issue in status validation, owner scoping, filter-before-range ordering, pagination reset or stale-response handling. No independent reviewer/subagent was available in this session.
- No local tests, manual workflow dispatch, deployment, remote Supabase/Storage mutation or Render changes.
