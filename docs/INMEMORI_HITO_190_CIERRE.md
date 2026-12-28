# INMEMORI — HITO 190
## Trazabilidad diferida en la bandeja de privacidad

**Fecha:** 2026-12-26  
**HEAD documental de partida:** e6347694a20b1dc88b44489c4bd6260da3edbd82  
**HEAD funcional final:** 7777e5dd95a417f216b0080b6ad9ddbf386ae27b

### Brecha funcional
La bandeja administrativa de solicitudes de eliminación consultaba eventos, verificaciones, ejecuciones y retenciones para todas las solicitudes de una página (hasta 50), incluso si el administrador no abría ninguna. El volumen histórico podía crecer con independencia de la cantidad de solicitudes mostradas y retrasar innecesariamente la carga inicial.

### Implementación
- El GET de listado devuelve únicamente solicitudes paginadas y estado del worker.
- La consulta histórica se ejecuta en el handler ya inventariado `/api/admin/account-deletions` usando `requestId`, al expandir una solicitud.
- La consulta de detalle exige administrador global, valida UUID y existencia, filtra cada tabla por el mismo `request_id` y responde `private, no-store`.
- La UI muestra eventos, verificaciones, ejecuciones y retenciones bajo demanda; incluye carga, error, reintento y refresco después de mutaciones confirmadas.
- Se amplió `tests/account-deletion.test.ts` para cubrir separación entre listado y detalle, autorización global, privacidad y aislamiento por solicitud.

### Archivos
- `src/app/api/admin/account-deletions/route.ts`
- `src/components/admin/AccountDeletionInbox.tsx`
- `tests/account-deletion.test.ts`
- `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`
- `docs/HISTORIAL_MAESTRO_INMEMORI.md`
- `docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md`

### Privacidad y alcance
No se modifican migraciones, RPC, RLS, estados de solicitudes, reglas de consentimiento, procesador ni retenciones. No se añade una ruta API nueva: el detalle se integra en el handler existente para conservar el inventario de seguridad. No se alteran los datos de titulares ni se habilitan operaciones de borrado manual.

### Verificación
- CI automática del HEAD funcional `7777e5dd95a417f216b0080b6ad9ddbf386ae27b`: **10/10 SUCCESS** (3 `push` + 7 `pull_request`).
- PR #1 abierta en Draft, sin merge. `main` intacta: `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`.
- Sin workflows manuales, pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, nuevos recursos ni costos.

**Estado: HITO 190 CERRADO.**  
**Progreso global estimado:** 98% (estimación manual; no métrica automática).
