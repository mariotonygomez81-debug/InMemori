# INMEMORI — CIERRE HITO 237
## Navegación móvil accesible del dashboard
**Fecha:** 2026-12-29
**Rama:** main
**Estado:** correcciones aplicadas; CI automático pendiente.

### Objetivo
Mejorar la usabilidad real de la navegación inferior del dashboard en teléfonos estrechos, sin cambiar destinos ni lógica funcional.

### Implementación
- La barra de accesos móviles cambia de una cuadrícula rígida de siete columnas a una fila horizontal desplazable.
- Cada uno de los siete accesos conserva un ancho mínimo de 3.25rem para evitar compresión excesiva de iconos y etiquetas.
- Se mantiene el desplazamiento nativo, el orden, los textos, los destinos, el foco visible y el padding de safe-area inferior.
- No se agregan dependencias ni servicios, y no se modifican APIs, permisos, roles, persistencia o datos.

### Pruebas
- Se actualiza `tests/dashboard-workspace.test.ts` para comprobar overflow horizontal, ancho mínimo y scrollbar visualmente oculta.
- No se ejecutaron pruebas locales ni workflows manuales. El resultado de CI automático debe verificarse antes de declarar esta mejora validada.

### Operaciones y límites
- Sin escrituras remotas en Supabase/Storage.
- Sin despliegues ni reinicios de Render; AutoDeploy no se modificó.
- No se modifica ni ejecuta `docs/PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md`.
- No se declara validación visual E2E; las capturas auténticas de móvil y escritorio siguen pendientes.

### Resultado
Cambio UI-first preparado en `main`. Hito 237 queda pendiente de CI. Progreso global permanece en **96% provisional**.


### Corrección posterior a CI #2224 y #2225
- Ambos runs fallaron en TypeScript con `TS2657`: el enlace de salto y `main` no compartían un único elemento raíz JSX. Se envolvieron en un fragmento.
- Se detectó también que `flex-[1_0_3.25rem]` establece la propiedad flex, pero no el display; se añadió `flex` explícitamente a los siete accesos.
- Se añadieron regresiones para la raíz JSX única y la combinación de display flex + ancho mínimo. La validación de estas correcciones queda pendiente del CI automático.


### Seguimiento CI #2227
CI #2227 (run `52513328948`) falló en TypeScript por sintaxis inválida en las expresiones regulares de la prueba de regresión (TS1005, TS1517). Se sustituyeron por comprobaciones de inclusión de cadenas literales equivalentes. La validación posterior queda pendiente.
