# INMEMORI — CIERRE HITO 237
## Navegación móvil accesible del dashboard
**Fecha:** 2026-12-29
**Rama:** main
**Estado:** implementación registrada; CI automático pendiente.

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
