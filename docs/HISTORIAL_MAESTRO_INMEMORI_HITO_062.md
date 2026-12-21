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

## ADDENDUM — DIRECTIVA DE PRIORIDAD DE INTERFAZ (2026-12-21)

Se incorporó al final de `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md` la directiva **Construcción de interfaz gráfica y funcionalidad**. Desde este punto se priorizan las pantallas, navegación, componentes responsive y recorridos web funcionales ya especificados; las auditorías exhaustivas y validaciones repetitivas se limitan a lo estrictamente necesario durante la construcción y se amplían después mediante pruebas iterativas. Se mantienen sin cambios las restricciones de seguridad crítica, privacidad, autorizaciones y prohibición de operaciones remotas no autorizadas. La regla de desempate favorece construir la interfaz y su comportamiento real por encima de auditorías no bloqueantes.

Este addendum registra la incorporación documental; no afirma que se haya construido o probado ninguna pantalla nueva en este cambio.


## Hito 063 — espacio personal web responsive

Se priorizó y reconstruyó `src/app/dashboard/page.tsx` como la primera pantalla autenticada de alto valor: navegación lateral para escritorio y horizontal para móvil, resumen con datos reales, órdenes, creación de borrador, lista de homenajes y cuenta. Se conservaron las consultas y controles de autenticación, permisos, pago verificado y componentes existentes. Se agregó `tests/dashboard-workspace.test.ts` y se incluyó en `test:preview`. Los workflows automáticos se dispararon por el push y estaban queued en la primera consulta; falta confirmar su resultado. Sin escrituras remotas, migraciones, Storage, Render, deploy ni merge.


### Hito 064 — espacio de edición del homenaje y vista rápida — 21/12/2026

- **Recorrido priorizado:** edición del borrador privado desde `/dashboard/memorials/[id]`, núcleo del trabajo de la familia antes de compartir una vista previa.
- **Interfaz implementada:** editor reorganizado en secciones de identidad, historia, ubicación y fotografías; diseño mobile-first con tarjetas, jerarquía visual InMemori y acciones de guardado persistentes en móvil. En escritorio se incorpora una vista rápida lateral que refleja en vivo nombre, categoría, fechas, epitafio e historia mientras se edita.
- **Comportamiento funcional:** la vista rápida enlaza a la vista previa privada real; se mantienen el PATCH existente, la carga de fotos existente, el gestor de render existente y las restricciones de borrador privado. Se agregan validaciones inmediatas de orden cronológico y de coordenadas GPS completas, que bloquean el guardado hasta corregirse. No se alteran contratos de API, tablas, Storage ni permisos.
- **Prueba focalizada:** se amplía `tests/memorial-wizard.test.ts` para cubrir secciones, vista rápida, navegación a preview, guardado/carga, diseño responsive y bloqueos de fecha/GPS. La prueba queda dentro de `test:preview` ya existente.
- **CI del Hito 063:** los cinco workflows push consultados finalizaron completed/success: audio SQL (#50858374558), validación audio (#50858374375), generación lockfile (#50858374702), contrato npm/Docker (#50858374355) y pruebas mezcla audio (#50858374378). Sus jobs y pasos figuran completados con éxito. Esta CI valida sus respectivos contratos; no constituye por sí sola una ejecución de la nueva prueba del editor.
- **Validación del Hito 064:** los cambios de interfaz y prueba quedaron versionados. La nueva prueba debe ser confirmada por los workflows automáticos disparados por los commits; no se ejecutó ni reintentó CI manualmente. No se declara aún la prueba como aprobada.
- **Límites:** sin migraciones/escrituras Supabase remotas, sin llamadas a Storage real, sin Render/AutoDeploy, sin despliegue, sin merge, sin secretos ni servicios pagos.


- **Ajuste de integración del Hito 064:** al revisar el contenido versionado del componente se detectó un cierre JSX duplicado introducido en la primera edición. Se corrigió inmediatamente en un commit separado antes de dar por cerrado el hito. La CI automática del nuevo estado debe confirmar TypeScript y la prueba focalizada; no se ejecutó manualmente.
