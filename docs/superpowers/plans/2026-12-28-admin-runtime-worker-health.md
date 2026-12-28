# Panel de salud operativa de workers — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Exponer al Administrador una vista autenticada, saneada y de solo lectura del estado individual de los cuatro workers de InMemori.

**Architecture:** Un Route Handler protegido lee el endpoint loopback del supervisor con timeout y proyecta una allowlist de campos. Un componente React cliente presenta estados, heartbeats y reinicios con refresco manual/periódico.

**Tech Stack:** Next.js 15 App Router, TypeScript, React 18, Node test runner y GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-12-28-admin-runtime-worker-health-design.md`

## Global Constraints
- No escrituras remotas, despliegues, cambios de Render, Storage, pagos ni proveedores.
- No abrir latches ni modificar configuración de workers.
- Mantener `main` intacta y PR #1 Draft/sin merge.
- No revelar secretos, rutas internas ni errores crudos.
- Tests únicamente por CI automática existente; no ejecutar pruebas locales.

## Review Focus
- Usuario sin autorización: 403 antes de cualquier llamada al supervisor.
- Supervisor devuelve 503 con JSON útil: conservar los heartbeats y el estado degradado.
- Supervisor no responde o entrega JSON inválido: degradar sin excepción filtrada.
- Worker deshabilitado por latch cerrado: distinguirlo de un proceso caído.
- Refresco repetido: cancelar/ignorar respuestas obsoletas al desmontar el panel.

---

### Task 1: API administrativa de estado de workers

**Files:**
- Create: `src/app/api/admin/runtime/route.ts`
- Test: `tests/admin-console.test.ts`

**Interfaces:**
- Consumes: `getAdminContext()`, `getRuntimeEnv()`, supervisor `GET /healthz`.
- Produces: JSON privado `{status, workers, checkedAt}` con allowlist de workers y campos saneados.

- [x] **Step 1: Add contract assertions** — añadido al test de consola; CI automática todavía no devolvió ejecución RED.
- [x] **Step 2: Implement GET** — autorización primero, loopback timeout 1500 ms, proyección de cuatro workers y respuesta `no-store`.
- [x] **Step 3: Verify through existing CI** — no tests locales ni workflows manuales.

### Task 2: Panel administrativo de salud

**Files:**
- Create: `src/components/admin/RuntimeHealthPanel.tsx`
- Modify: `src/components/admin/AdminConsole.tsx`
- Test: `tests/admin-console.test.ts`

**Interfaces:**
- Consumes: GET `/api/admin/runtime`.
- Produces: panel con cuatro tarjetas, estado de heartbeat, reinicios y refresco cada 30 segundos/manual.

- [x] **Step 1: Implement panel** — estados de carga/error/reintento y protección contra respuestas obsoletas.
- [x] **Step 2: Integrate in Herramientas** — sin acciones mutativas.
- [x] **Step 3: Verify through existing CI** — tests de aplicación, TypeScript y ESLint automáticos.

### Task 3: Documentation and closeout

**Files:**
- Modify append-only: Prompt Maestro V6, Historial Maestro, Diseño UI/UX.
- Do not modify: Prompt Maestro de Mejoras Futuras.

- [x] Record CI evidence and resulting functional SHA `22ff0a94f631bd5f8f3c4532e80a3bf2575f2889`.
- [x] Confirm main remains unchanged and PR #1 remains open/Draft/unmerged.
