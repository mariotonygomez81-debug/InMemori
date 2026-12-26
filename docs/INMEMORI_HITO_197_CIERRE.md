# INMEMORI — CIERRE HITO 197
Fecha: 2026-12-26

## Objetivo
Alinear el modo PWA sin conexión con el modelo de historias de vida de InMemori 1.0 y evitar que las copias locales queden desactualizadas ante cambios de propósito o estado vital consentido.

## Implementación
- La ruta pública de estado obtiene `story_purpose` y `life_status` desde `public_memorial_profiles`, valida los enums y los integra en `contentRevision`.
- `life_status` solo se incluye cuando la vista pública lo expone con consentimiento explícito y vigente; de lo contrario permanece null.
- La copia offline se invalida si cambia el propósito, cambia el estado vital publicado o se revoca el consentimiento, al recuperar conexión.
- El guardado, la biblioteca offline y los mensajes de fallback usan lenguaje neutral de «historia».
- Se preservan los límites de privacidad: solo perfil público, fotografías públicas autorizadas y cápsulas liberadas; no se cachean rutas privadas ni vídeos privados.
- Se conservan guardado voluntario, TTL de siete días, verificación antes/después del guardado, rollback de la copia previa ante fallos y eliminación segura al confirmar cambios/revocaciones.

## Commits
- Implementación: `e8f9281f1af56b993225133fbe190f6e6feec0a4`.
- Corrección de contratos: `38a8168f239b03fc76340aa9f53bc5e925892214`.
- HEAD funcional final: `0d62d78718ebe2b7b666177f8125d5afbb83b64b`.

## Verificación automática
- Push: 2/2 SUCCESS.
- Pull request: 7/7 SUCCESS.
- Total: **9/9 SUCCESS**.
- TypeScript estricto: SUCCESS.
- Pruebas de aplicación: **414/414 PASS**, 0 fallos.
- ESLint: 0 errores, 5 advertencias no bloqueantes.
- Migraciones PostgreSQL/cola, audio privado, vídeo read-only, supervisor y Docker runtime contract: SUCCESS.

La primera ejecución detectó un contrato estático que esperaba la consulta anterior; se actualizó el test. Una segunda ejecución encontró una expectativa antigua en el contrato de árbol familiar; se actualizó también. No se deshabilitaron pruebas ni se relajaron controles. La CI final del HEAD funcional aprobó todos los workflows.

## Restricciones y estado operativo
- No se realizaron pruebas con usuarios; se harán cuando la plataforma esté funcionando.
- No se ejecutaron pruebas locales ni workflows manuales.
- No hubo escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, nuevos recursos ni costos.
- PR #1 continúa abierta en Draft, sin merge.
- `main` permanece intacta.
- El Prompt Maestro de Mejoras Futuras no se modificó.

## Progreso
**95% estimado, manual y provisional.** El modo offline ahora conserva coherencia con el propósito y el estado vital consentido, pero la CI no demuestra despliegue ni operación E2E productiva.
