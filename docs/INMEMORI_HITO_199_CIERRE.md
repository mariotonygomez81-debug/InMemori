# InMemori 1.0 — Cierre Hito 199

**Fecha:** 2026-12-26  
**HEAD funcional validado:** `e5e6d5845cd88fb121f51fafa7e3c92c74df12c4`  
**Rama:** `chore/reproducible-npm-lock`

## Objetivo y hallazgo P0

Corregir la incompatibilidad entre la experiencia de titular «Generar mi placa» y el trigger de base de datos de `memorial_qr_plates`. La API ya autenticaba y limitaba el memorial a su propietario, pero el trigger solo aceptaba actores con concesión administrativa, por lo que rechazaba al titular legítimo.

## Implementación

- Nueva migración versionada `supabase/migrations/073_owner_qr_plate_authorization.sql`.
- El titular puede generar la placa únicamente cuando `generated_by` coincide con `memorials.user_id` y la orden es exactamente la vinculada a esa historia.
- Un actor no propietario requiere un grant administrativo activo con `access_level='admin'` y alcance `operations` o `global`.
- Se mantienen para ambas vías las validaciones de titularidad de orden, pago aprobado por Mercado Pago, fecha/referencia de pago, coincidencia de precio y entitlement de placa.
- Sin ampliar permisos de tabla o Storage; bucket privado y URLs firmadas de 60 segundos sin cambios.
- Se reubicaron dentro de la clase de tests tres contratos PostgreSQL de QR que habían quedado fuera del descubrimiento automático de unittest. Se amplió la prueba para cubrir titular propio permitido, titular ajeno rechazado, pago no aprobado y orden incorrecta.
- Workflows actualizados para aplicar/validar la migración 073 en PostgreSQL desechable.

## Verificación automática

Commits de implementación y corrección:
- `ac3a93faeec46d99f92ce4ed86923baf2be85f8f`
- `f76b82da6ec3f6b7ab0088e15f52281633fb93a6`
- `e5e6d5845cd88fb121f51fafa7e3c92c74df12c4` (HEAD funcional final)

CI automática del HEAD funcional final:
- Push: **2/2 SUCCESS**.
- Pull request: **7/7 SUCCESS**.
- TypeScript estricto: SUCCESS.
- Aplicación: **415/415 PASS**.
- PostgreSQL full-schema/RLS: **64 PASS**, 4 skips preexistentes.
- Integración PostgreSQL de cola: **31 PASS**.
- Workers: **114 PASS**.
- Cadena de migraciones/contratos PostgreSQL: **34 PASS**.
- Contratos QR de titular y administración: PASS.
- Docker runtime contract: SUCCESS; no ejecutó contenedores.

La primera ejecución encontró dos aserciones con tipos UUID inconsistentes; se corrigieron las comparaciones de pruebas y la CI final aprobó. No se desactivaron pruebas ni se relajó la autorización.

## Límites respetados y pendientes

- No pruebas locales ni pruebas con usuarios.
- No se aplicó migración ni se realizaron escrituras en Supabase remoto o Storage.
- No cambios Render ni despliegues.
- No workflows manuales.
- No nuevos recursos, dependencias ni costos.
- No cambios en `main`, merge ni rebase. PR #1 sigue abierta en Draft.
- El código y los contratos están versionados y validados por CI, pero la función no se declara operativa en producción hasta que la plataforma esté funcionando y se autorice su puesta en marcha.
- El procesador de eliminación de cuentas permanece fail-closed; no se abrió su compuerta ni se ejecutó tratamiento real.
- Prompt Maestro de Mejoras Futuras permanece intacto.

## Estado global

**Hito 199 cerrado. Progreso global estimado: 95%** (estimación manual y provisional; no es una métrica automática ni una certificación de disponibilidad productiva).
