# Hito 194 — cierre

**Fecha:** 26 de diciembre de 2026  
**Estado:** cerrado  
**Prioridad:** P0 — completar el recorrido gratuito de historias de vida para personas y mascotas.

## Punto de partida
- HEAD documental inicial: `7cf4df28cb3ba04b3ddd14993eb59c53de5acd18`.
- Se leyeron primero los cuatro documentos rectores y el Historial Maestro.
- La brecha estaba en la vista previa gratuita anónima: el editor privado ya manejaba propósito/estado vital, pero el formulario sin registro y la transferencia del borrador no preservaban esos campos.

## Entrega
- Formulario gratuito con propósito explícito (homenaje, historia personal/perfil de mascota, álbum familiar, celebración y legado) y estado vital opcional (viva/o, falleció o no indicar).
- Labels y encabezados neutrales para historias de vida, personas y mascotas; fecha de fallecimiento deshabilitada cuando se selecciona estado vivo.
- Validación Zod estricta con defaults retrocompatibles y sin inferir estado desde fechas.
- API existente de creación/lectura y helper de propiedad conservan los campos bajo el token/cookie privado del borrador.
- Migración `072_anonymous_preview_story_lifecycle.sql`: añade columnas y constraints a `preview_drafts`; actualiza la RPC `finalize_preview_claim_transfer` para copiar propósito/estado vital a `memorials` dentro de la transacción de claim durable, preservando lease, generación, journal, snapshot y grants.
- Se mantiene intacto el consentimiento separado y revocable para publicar `life_status`; no hay exposición automática ni cambios a vistas públicas.
- Ambas matrices de seguridad API actualizadas y contratos de UI/API/SQL ampliados.

## Evidencia CI
Commit funcional: `d86d39d143ccc077e76bb081bc67411ab5b3fdf7`.  
Commit correctivo de test y HEAD funcional final: `e119387583eefe451384c5a3789e71714e1dbc44`.
- Push: **2/2 SUCCESS**.
- Pull request: **7/7 SUCCESS**.
- Total: **9/9 SUCCESS**.
- TypeScript estricto: SUCCESS.
- Pruebas de aplicación: **410/410 PASS**, cero fallos.
- ESLint: SUCCESS, 0 errores y 5 advertencias no bloqueantes.
- La cadena PostgreSQL desechable aplicó y verificó la migración 072, los constraints, grants, claim y gate de consentimiento público.
- Las suites de integración PostgreSQL/cola, audio privado, supervisor, vídeo read-only y Docker runtime contract finalizaron SUCCESS.

La primera CI señaló un contrato de test desactualizado por los nuevos campos de formulario. Se corrigió el conteo y se añadió comprobación de los selectores; la CI final del HEAD quedó verde. No se ejecutaron pruebas locales ni workflows manuales.

## Límites y seguridad
- Migración 072 versionada y probada solo en PostgreSQL desechable; **no aplicada en Supabase remoto**.
- Sin escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, recursos nuevos ni costos.
- Sin modificación de main, merge ni rebase. PR #1 permanece abierta en Draft.
- Prompt Maestro de Mejoras Futuras sin cambios; blob SHA: `bde231dd62e0f01800505d6312268b2b30caa014`.
- El resultado no certifica despliegue ni recorrido E2E productivo.

## Progreso
**93% estimado**, manual y provisional. El hito conecta el modelo de historias de vida con la vista previa gratuita y el claim autenticado; quedan pendientes verificaciones operativas/productivas bajo autorización explícita.

**Siguiente paso:** Hito 195 — releer los cuatro documentos rectores y el Historial Maestro para identificar la siguiente prioridad P0 sin repetir hitos cerrados.
