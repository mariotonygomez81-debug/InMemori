# Historial Maestro InMemori — continuación append-only Hito 062

### Hito 062 — consulta cronológica del historial de decisiones de revisión MP4 — 21/12/2026

- Base verificada: rama `chore/reproducible-npm-lock`, HEAD `4bf255310be182f3df7fcd7851c50e7716ce7f46`; repositorio correcto `mariotonygomez81-debug/InMemori`. La discrepancia anterior provenía de consultar por error el repositorio EDUNEXA-public.
- PR #1: abierto, draft, sin fusionar; head coincide con el HEAD de trabajo.
- La migración 052 conserva eventos append-only en `render_storage_upload_review_events`, pero `list_render_storage_upload_reviews` devuelve el estado actual desde `render_storage_upload_intents`; no había RPC para consultar eventos por review_id. Defecto confirmado.
- Se agrega migración versionada 053 con RPC `list_render_storage_upload_review_events`: permiso superadmin global no revocado validado dentro de la RPC, orden cronológico descendente, cursor keyset por `(created_at,id)`, límite acotado, actor, acción, estados anterior/siguiente, reason_code, versión y snapshot de hashes/tamaños. No retorna `storage_path`, `origin_claim_token` ni identificadores privados innecesarios.
- Se agrega endpoint GET separado con revalidación superadmin en servidor, respuesta no-store y validación estricta de cursor/limit; la vista de historial queda montada en cada revisión del panel Superadministrador.
- La consulta solo lee eventos; no invoca Storage, no cambia referencias ni modifica objetos. La protección append-only preexistente de la tabla se conserva.
- Se agregan pruebas contractuales para autorización, keyset, campos de auditoría y exclusión de datos privados. La validación real PostgreSQL/concurrencia queda sujeta a CI automática; no se aplican migraciones remotas.
- Restricciones: sin escrituras/migraciones remotas Supabase, sin Storage real, sin Render/AutoDeploy, sin despliegue, sin merge y sin reintentos manuales de workflows.

### Siguiente etapa preparada — Hito 063
- Verificar CI automática de Hito 062; completar pruebas PostgreSQL de lectura histórica, autorización revocada, keyset bajo inserciones concurrentes e inmutabilidad; revisar accesibilidad y rendimiento de la vista.
- No aplicar migración 053 remotamente ni desplegar sin autorización expresa.