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
- [ ] Añadir contrato que exige validación estricta de all|active|waiting_user|resolved y filtros .in/.eq antes de range.
- [ ] Añadir contrato UI para controles accesibles y status en GET inicial y carga incremental.
- [ ] Commit solo de pruebas y verificar CI RED por las aserciones nuevas.

### Task 2: Filtro server-side
**Files:** Modify `src/app/api/support/tickets/route.ts`.
- [ ] Validar el parámetro status, default all; rechazar otros valores con 400.
- [ ] Aplicar active mediante .in(status,[open,in_progress]), waiting_user mediante .eq y resolved mediante .in(status,[resolved,closed]), antes de range.
- [ ] Commit y verificar CI GREEN para contratos de API.

### Task 3: Controles del titular
**Files:** Modify `src/components/dashboard/SupportCenter.tsx`.
- [ ] Añadir filtro controlado con aria-pressed, manteniendo el sistema visual actual.
- [ ] Enviar status en primera página y páginas posteriores; cambio de filtro reinicia selección/paginación de forma segura.
- [ ] Commit y verificar CI GREEN, TypeScript y lint en la CI existente.

### Task 4: Cierre
- [ ] Revisar diff y riesgos de titularidad, paginación y carreras.
- [ ] Actualizar append-only los tres documentos rectores permitidos; dejar Mejoras Futuras intacto.
- [ ] Verificar HEAD, main, PR #1 y CI final; registrar evidencia y límites.
