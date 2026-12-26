# Cierre Hito 179 — historial público paginado de condolencias

Fecha: 2026-12-26

## Objetivo
Permitir que visitantes de homenajes públicos recorran todos los mensajes de condolencia aprobados, sin limitar la experiencia a los primeros 100 registros.

## Implementación
- La carga SSR inicial obtiene 50 mensajes y una fila adicional para determinar si existe otra página.
- La ruta pública existente `GET /api/public/memorials/[slug]/condolences` admite offset validado, máximo 100.000, y devuelve páginas de 50 con orden estable `created_at DESC, id DESC`.
- La lectura utiliza exclusivamente la vista pública `public_memorial_condolences`, que proyecta solo mensajes aprobados y respeta publicación y consentimiento familiar vigentes.
- La interfaz agrega «Cargar más mensajes», valida las respuestas, evita duplicados por ID y conserva las páginas visibles si falla una lectura posterior.
- Envío idempotente, moderación familiar, denuncias, velas virtuales y consentimiento de publicación permanecen sin cambios.

## Archivos
- `src/app/m/[slug]/page.tsx`
- `src/app/api/public/memorials/[slug]/condolences/route.ts`
- `src/components/memorials/PublicCondolenceBook.tsx`
- `tests/condolences.test.ts`
- `docs/API_SECURITY_MATRIX_HITO_036.md`
- `docs/API_SECURITY_MATRIX_HITO036.md`
- Prompt Maestro V6, Historial Maestro y Prompt de Diseño UI/UX actualizados append-only.

## Verificación
- SHA funcional validado: `9c950c339b9bbda76f5d6da5d273cce783bede69`.
- CI automática: **9/9 SUCCESS** (7 pull_request + 2 push).
- TypeScript estricto, pruebas de aplicación, ESLint, migraciones en PostgreSQL desechable, cola/supervisor, worker, audio privado, inventario de video read-only, contrato Docker estático y lockfile/npm finalizaron correctamente.
- No se agregó migración. No se aplicaron cambios a Supabase remoto ni se realizaron escrituras en Storage.
- PR #1 continúa abierta Draft y sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- Sin pruebas locales, workflows manuales, cambios Render, despliegues, dependencias, recursos ni costos nuevos.
- Prompt Maestro de Mejoras Futuras sin modificaciones.

Progreso global estimado: **96%**. Estimación manual de cobertura funcional, no métrica automática.
