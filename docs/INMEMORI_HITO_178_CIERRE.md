# Cierre Hito 178 — revocación del consentimiento antes del tratamiento

Fecha: 2026-12-26

## Alcance
Se completó el retiro de consentimiento para solicitudes de eliminación de cuenta aprobadas administrativamente, siempre que el procesador todavía no haya creado una ejecución durable.

## Comportamiento y seguridad
- La RPC server-only `withdraw_account_deletion_request` bloquea la fila de solicitud antes de evaluar el estado.
- Se permiten `requested`, `reviewing`, `on_hold` y `approved` únicamente cuando no existe un run en `account_deletion_processing_runs`.
- La fila de solicitud se bloquea en el mismo orden que `begin_account_deletion_run`; revocación e inicio del tratamiento quedan serializados.
- Si ya existe cualquier run, incluso bloqueado, fallido o con lease vencido, no se permite cancelar: podría haber tratamiento parcial.
- El evento `withdrawn` conserva trazabilidad append-only con estado de retiro y confirmación de que el procesamiento no había comenzado.
- La API calcula `canWithdraw` en servidor. La UI muestra el control solo cuando la consulta confirma que no existe ejecución durable.
- No se habilita ninguna acción de eliminación desde la interfaz administrativa ni se abre la compuerta del worker.

## Archivos
- `supabase/migrations/070_revoke_deletion_consent_before_processing.sql`
- `src/app/api/account/deletion/route.ts`
- `src/components/auth/AccountDeletionRequest.tsx`
- `tests/account-deletion.test.ts`
- `workers/tests/test_account_deletion_processor_postgres.py`
- `.github/workflows/migration-chain-postgres.yml`
- Actualización append-only de Prompt Maestro V6, Historial Maestro y Prompt de Diseño UI/UX.

## Evidencia
- SHA funcional: `131c582771c0b4503b0799648aae706e6ab49085`.
- CI automática: **10/10 SUCCESS** (7 pull_request + 3 push).
- TypeScript estricto, suite de aplicación, ESLint, migración 070, pruebas PostgreSQL del procesador y resto de workflows automáticos finalizaron SUCCESS.
- Los cambios documentales son posteriores al SHA funcional y no reciben atribución de la CI 10/10.
- PR #1 continúa abierta Draft y sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- La comparación de ramas final se consigna en el cierre conversacional; no se hizo merge ni rebase.
- El Prompt Maestro de Mejoras Futuras no se modificó.
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, costos o recursos nuevos.

Progreso global estimado: **95%**. Estimación manual de cobertura funcional, no métrica automática.
