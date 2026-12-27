# INMEMORI — HITO 207: bootstrap verificable del Administrador de la plataforma

**Fecha:** 27-12-2026  
**Estado:** cerrado documentalmente; brecha de verificación P0 corregida  
**Rama:** `chore/reproducible-npm-lock`  
**HEAD funcional/contractual:** `e6df06291fc97b194bc99dcda9230bc9ffb33a12`  
**Progreso global estimado:** 95% (manual y provisional)

## Brecha identificada

Las migraciones `20261222170000_designated_platform_admin.sql` y `20261222170200_designated_admin_access_grant.sql` constituyen el bootstrap de la identidad administrativa designada. La primera sincroniza el perfil; la segunda crea/actualiza el grant global requerido por `get_current_admin_access()` y `getAdminContext()`.

La cadena de PostgreSQL desechable no incluía esas migraciones ni sus contratos. Esto dejaba sin comprobar un punto crítico para el primer acceso al panel: un perfil con `role='admin'` sin grant global no tiene autorización efectiva.

## Implementación

- Se añadieron las dos migraciones timestamped al final de `.github/workflows/migration-chain-postgres.yml`, tras las migraciones que establecen el modelo de dos tipos de cuenta y los grants.
- Se agregó `workers/tests/sql/designated_admin_bootstrap_assertions.sql`.
- El test inserta un fixture Auth antes de aplicar las migraciones y verifica el backfill de perfil + grant global activo con el motivo `designated_owner_bootstrap`.
- Después elimina únicamente el fixture efímero y vuelve a insertarlo para ejecutar el trigger `handle_new_user` como registro futuro; comprueba que se cree perfil admin y grant global.
- Un segundo fixture ordinario envía `role=admin`, `access_level=admin` y `scope=global` en metadata de usuario; la prueba exige que permanezca como `user` y sin grant.
- Se añadieron los paths de la nueva aserción a los filtros push y pull_request del workflow para conservar la cobertura en cambios futuros.

## Verificación

- HEAD funcional/contractual: `e6df06291fc97b194bc99dcda9230bc9ffb33a12`.
- CI automática: **10/10 SUCCESS** (3 push + 7 pull_request).
- Las dos ejecuciones del workflow de migraciones (push y pull_request) terminaron SUCCESS; los pasos «Apply designated platform administrator bootstrap migrations» y «Assert designated global admin bootstrap and reject client metadata escalation» terminaron SUCCESS.
- Los otros workflows automáticos del HEAD también terminaron SUCCESS: aplicación/TypeScript/ESLint, PostgreSQL y colas, workers, audio privado, inventario read-only, supervisor, Docker runtime contract sin ejecución de contenedores y lockfile reproducible.

## Límites respetados

- PostgreSQL efímero de CI únicamente. No se aplicaron migraciones a Supabase remoto ni se modificaron cuentas reales.
- No escrituras Supabase/Storage remotas, cambios Render, despliegues, pruebas locales, workflows manuales, merge/rebase, modificación de `main`, recursos nuevos ni costos.
- PR #1 continúa abierta en Draft, sin merge. El Prompt Maestro de Mejoras Futuras permanece intacto.
- No se afirma que el administrador esté activado en producción ni que la plataforma esté desplegada.

**Cierre:** Hito 207 completado. Progreso global estimado 95%, manual y provisional.
