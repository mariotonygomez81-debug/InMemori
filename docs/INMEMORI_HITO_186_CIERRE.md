# INMEMORI — HITO 186: exportación recuperable de archivos originales

**Fecha:** 2026-12-26  
**Estado:** Implementación y documentación registradas; verificación CI pendiente al momento de crear este cierre.  
**Progreso global estimado:** 98% (estimación manual, no métrica automática).

## Brecha
La exportación de cuenta incluía datos estructurados y metadatos, pero excluía los archivos binarios originales y no ofrecía enlaces para recuperarlos.

## Implementación
- GET /api/account/export genera enlaces firmados con vigencia de 600 segundos para fotografías listas en memorial-uploads, pistas de audio listas en memorial-audio, videos completados en memorial-videos y artefactos QR STL/SVG en el bucket privado registrado en cada placa.
- Todas las consultas se limitan a la sesión autenticada y a los homenajes del titular. Fotos y audio también validan owner_id; los videos se limitan a render_jobs completados de esos homenajes.
- La exportación añade mediaDownloads y mediaDownloadExpiresInSeconds. La interfaz descarga el JSON y presenta enlaces individuales con nombres de archivo legibles.
- Los paths de Storage se usan solo en servidor y se eliminan de mediaMetadata, renderJobs y qrPlateArtifacts. No se exponen buckets, paths, secretos, tokens, PIN ni datos de otras cuentas.
- Si una lectura o firma falla, la exportación responde con error y no presenta una copia parcial como completa.
- No se modifica Storage: solo se crean URLs firmadas de lectura; no hay uploads, deletes, cambios de visibilidad ni migraciones.

## Archivos
- src/app/api/account/export/route.ts
- src/components/auth/AccountDataExport.tsx
- tests/account-data-export.test.ts
- docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md
- docs/HISTORIAL_MAESTRO_INMEMORI.md
- docs/PROMPT_MAESTRO_DISENO_UI_UX_INMEMORI_V3.md
- docs/INMEMORI_HITO_186_CIERRE.md

## Restricciones respetadas
Sin pruebas locales, Docker, despliegues, cambios Render, migraciones remotas, escrituras remotas Supabase/Storage, recursos nuevos ni workflows manuales. El Prompt Maestro de Mejoras Futuras no se modificó.

## Verificación
La CI automática del SHA funcional se consultará por sus eventos push y pull_request. El resultado se consignará solo después de observar su conclusión. No se atribuye aprobación a workflows pendientes.


## Aclaración de seguridad
Los enlaces temporales de Storage incluyen la referencia del objeto y una firma bearer válida durante 600 segundos. Los paths no aparecen como campos separados en los metadatos exportados, pero la URL completa debe protegerse como credencial temporal: no compartirla públicamente ni registrarla en logs. Los tokens excluidos del JSON son los de sesión/proveedor y secretos persistentes.


## Verificación final observada
- SHA funcional/contractual: 3a9f32956079f0bbc8b2faba6bc1dca30acc2d14.
- CI automática: **9/9 SUCCESS** (7 pull_request + 2 push); 0 fallos y 0 pendientes.
- App-checks: **402/402 pruebas PASS**; TypeScript estricto SUCCESS; ESLint SUCCESS con cinco advertencias no bloqueantes; npm audit: 0 vulnerabilidades.
- La primera ejecución automática encontró una aserción estática Docker obsoleta que prohibía el uso server-side de storage_path. Se actualizó el contrato para verificar sanitización de metadatos y firma temporal; la CI automática final terminó 9/9 SUCCESS.
- No se ejecutaron pruebas locales, workflows manuales ni contenedores. No hubo escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
