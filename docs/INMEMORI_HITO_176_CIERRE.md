# InMemori 1.0 — Hito 176: acceso administrativo al directorio completo de usuarios

**Fecha:** 26/12/2026  
**HEAD documental de partida:** `175fd4349c02c01a7d63235cd5a7de0385991979`  
**Rama:** `chore/reproducible-npm-lock`  
**PR:** #1, abierta, Draft y sin merge.

## Revisión previa obligatoria

Antes de construir se consultó la CI automática del HEAD de partida: 7/7 workflows `pull_request` y 2/2 workflows `push`, todos `SUCCESS`. No se iniciaron ni reintentaron workflows.

Se consultaron los cuatro documentos rectores en el SHA de partida:

- `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`
- `docs/HISTORIAL_MAESTRO_INMEMORI.md`
- `docs/PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md`
- `docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md`

El Prompt Maestro de Mejoras Futuras se conservó sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`). No se implementó ninguna propuesta de versiones posteriores.

## Inventario y gap priorizado

Los directorios de órdenes y homenajes, auditoría, comisiones B2B, historial multimedia y otros historiales administrativos ya contaban con paginación incremental. El endpoint `GET /api/admin/users` también devolvía páginas de 200 usuarios, y el directorio global tenía un control «Cargar más usuarios».

El gap estaba en la sección **Permisos administrativos**: su selector para conceder acceso y su lista de accesos activos reutilizaban el conjunto paginado, pero esa sección no ofrecía avanzar a las páginas siguientes. Cuando existían más de 200 perfiles, desde esa pantalla no era posible localizar ni administrar todos los titulares. El helper `loadMoreUsers` ya existía, pero no estaba conectado a la interfaz de permisos.

## Implementación

Archivo funcional: `src/components/admin/AdminConsole.tsx`.

- Se muestra cuántos usuarios están cargados y si todavía hay páginas pendientes.
- El selector de concesión aclara que contiene los usuarios ya consultados, evitando presentar una lista parcial como completa.
- La lista de accesos activos indica que su cobertura corresponde al conjunto cargado.
- Se agrega en la propia sección de permisos el control «Cargar más usuarios para gestionar permisos», conectado al endpoint paginado y al helper existente.
- El control se deshabilita durante la carga y durante una actualización general. Se conserva la deduplicación por ID y la protección frente a respuestas obsoletas ya existentes.
- Al anexar páginas, el selector y la lista de permisos activos reciben el mismo conjunto ampliado. Se mantienen las reglas de excluir al administrador que realiza la operación, exigir motivo explícito y validado, requerir alcance global y auditar concesiones/revocaciones.

Contrato actualizado: `tests/admin-console.test.ts`, con cobertura estática de que la sección de permisos muestra el contador, el estado `hasMore`, el control de carga y el estado de carga.

## Límites preservados

- Sin cambios en roles o tipos de cuenta: siguen siendo únicamente Usuario y Administrador de la plataforma.
- No se conceden permisos automáticamente ni se altera el alcance de un grant existente.
- No se modifican consentimiento, pagos, contenido de homenajes, datos de titulares ni políticas RLS.
- Sin migraciones, dependencias, servicios, recursos o costos nuevos.
- Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, pruebas locales ni operaciones manuales de CI.

## Verificación y cierre

- SHA funcional con código y contrato: `10c4819c93622b145d97e580ec942cb365daba47`.
- CI automática de ese SHA: al momento de esta anotación todavía no había publicado ejecuciones asociadas; no se iniciaron ni reintentaron workflows manualmente. No declarar validación CI hasta que GitHub publique sus resultados.
- La validación final del HEAD documental, PR #1 y `main` se registra en el mensaje de cierre del Hito 176.
- Progreso global estimado: **93% → 93%**. Este ajuste cierra una limitación operativa de la consola, pero no justifica por sí solo elevar la estimación global de cobertura funcional.

---

Este archivo es un registro complementario append-only del Hito 176. No reemplaza ni reescribe los documentos maestros anteriores.
