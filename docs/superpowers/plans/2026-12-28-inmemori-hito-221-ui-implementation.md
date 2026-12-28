# Hito 221 — Implementación UI/UX Figma en código

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox syntax for tracking.

**Goal:** Implementar el lenguaje visual Figma en portada, dashboard de Usuario y Centro de Administración sin alterar los flujos reales.
**Architecture:** Reutilizar App Router, componentes y Tailwind existentes. Cambiar composición y tokens visuales en los shells; mantener componentes de datos y mutaciones existentes.
**Tech Stack:** Next.js App Router, React, TypeScript, Tailwind CSS, Lucide, GitHub Actions.
**Spec:** docs/superpowers/specs/2026-12-28-inmemori-hito-221-ui-implementation.md

## Global Constraints
- Costo cero; sin dependencias ni recursos nuevos.
- main intacta; PR #1 Draft/open/unmerged.
- No deploy, Render writes, Supabase/Storage writes, migraciones remotas ni proveedores.
- No tests locales ni workflows manuales.
- No implementar ideas del Prompt Maestro de Mejoras Futuras.

## Review Focus
- Portada: navegación pública desktop/móvil y CTA hacia preview real.
- Mascotas e historias en vida: rutas existentes y no rutas inventadas.
- Dashboard: owner scope, componentes reales y cinco accesos móviles.
- Administración: pestañas limitadas por scope y handlers actuales.
- Accesibilidad: foco, etiquetas, responsive y movimiento reducido.

---

### Task 1: Portada pública
**Files:** Modify src/components/marketing/ModernLandingShell.tsx; tests in tests/dashboard-workspace.test.ts.
- [x] Navegación horizontal desktop y barra inferior móvil.
- [x] Hero editorial y CTA real de vista previa.
- [x] Entradas Personas/Mascotas/Familias con rutas existentes.
- [x] Mantener FreePreviewForm, QrScanDemo y catálogo.

### Task 2: Espacio personal
**Files:** Modify src/app/dashboard/page.tsx, src/app/globals.css; tests in tests/dashboard-workspace.test.ts.
- [x] Sidebar de marca verde bosque y navegación desktop.
- [x] Topbar compacta y jerarquía de bienvenida.
- [x] Cinco destinos de navegación móvil.
- [x] Mantener StoryCollection, OrderCollection, CreateMemorialForm y paneles reales.

### Task 3: Centro de Administración
**Files:** Modify src/components/admin/AdminConsole.tsx, src/app/globals.css; tests in tests/admin-console.test.ts.
- [x] Sidebar verde bosque y estado activo.
- [x] Mantener tabs condicionadas por accessScope y componentes reales.
- [x] Preservar herramientas y salud de workers.

### Task 4: Documentación y CI
- [x] Especificación y plan registrados.
- [x] Prompt Maestro V6, Historial y Diseño actualizados append-only.
- [x] Prompt de Mejoras Futuras intacto.
- [x] Verificar CI automática final sin iniciar workflows manuales.

## Evidencia de cierre
- SHA funcional: `b10b33064c83f03dcaf611a788aa21a9a8bc70b8`.
- 7/7 workflows pull_request y 2/2 push SUCCESS; 444/444 pruebas; TypeScript estricto SUCCESS; ESLint 0 errores y 5 advertencias preexistentes.
- Main intacta `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierta/Draft/sin merge. Sin deploy, escrituras remotas, tests locales ni workflows manuales.
