# INMEMORI — CIERRE HITO 233
## Diagnóstico y endurecimiento del arranque web en Render
**Fecha:** 2026-12-29  
**Estado:** CERRADO — corrección preparada y CI aprobada; despliegue expresamente no realizado.

### Objetivo
Investigar el fallo de disponibilidad de Next.js observado en el deploy dep-dcpdic3tqb8s73agvqg0, comparar la instancia saludable 6zrw9 con la fallida wtwgz, preparar una corrección defensiva mínima de arranque y cubrir su contrato con pruebas automatizadas.

### Diagnóstico basado en evidencia
- En la instancia saludable, Next.js registró bind en 0.0.0.0:10000, Starting y Ready in 6.1s; luego /healthz respondió 200.
- En la instancia fallida, el entrypoint ejecutó npm run start; aproximadamente cuatro segundos después comenzó el apagado y el supervisor recibió SIGTERM. No aparecieron logs de bind, Starting, Ready ni excepción de Next.js.
- Los workers y el supervisor llegaron a iniciar en ambos casos. No hay evidencia suficiente para atribuir causalidad a los workers ni para identificar qué originó el SIGTERM. El motivo interno definitivo de Render no estuvo disponible.
- Dockerfile y start.sh no cambiaron entre ambos despliegues; el commit que originó el fallo solo modificaba una aserción de prueba. La causa raíz permanece no demostrada.

### Corrección defensiva preparada
- El entrypoint inicia Next.js antes que los workers.
- Espera HTTP 200 de http://127.0.0.1:$PORT/api/health antes de iniciar workers.
- Timeout predeterminado de 45 segundos, configurable mediante INMEMORI_WEB_READY_TIMEOUT_SECONDS; intervalo configurable mediante INMEMORI_WEB_READY_INTERVAL_MS.
- Registra diagnóstico si Next.js termina antes de readiness o si vence el timeout.
- Supervisa procesos críticos con wait -n; maneja SIGTERM/SIGINT y apaga también el proceso de readiness.
- Es una medida defensiva y de aislamiento, no una solución probada de la causa raíz.

### Pruebas y CI
- Se añadió tests/runtime-startup-contract.test.ts con cuatro contratos: sintaxis Bash; orden Next/readiness/workers; timeout y diagnósticos; supervisión y apagado graceful.
- La suite se incorporó a test:preview.
- Se corrigió la aserción de inventario de rutas en tests/admin-console.test.ts para evitar una expresión regular inválida.
- HEAD a7d1ef1cc9a5e9fd5ef377db945130aa1bf5dbf5, rama main; GitHub Actions push #2181, run 52426097247, job 162173871218: completed / success.
- Pasaron instalación, auditoría npm (step completado), TypeScript strict check, pruebas de aplicación/wizard/comercio/biografía IA y ESLint.

### Límites y operaciones no realizadas
- No se desplegó, reinició ni revirtió Render. AutoDeploy sigue OFF (autoDeploy=no, autoDeployTrigger=off); servicio activo y no suspendido.
- No se modificó Supabase, Storage, variables de entorno ni configuración de Render.
- El workflow separado Render keepalive 52426097225 figuraba pendiente; no forma parte del resultado de CI de aplicación #2181.
- No se modifica docs/PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md.
- No se afirma que el nuevo arranque haya sido probado en producción, ni que la causa raíz del SIGTERM esté identificada.

### Resultado
Hito 233 cerrado como diagnóstico documentado, endurecimiento de arranque preparado y cobertura CI aprobada. El despliegue y la validación del comportamiento en Render quedan fuera de este Hito por la instrucción expresa de no desplegar. Progreso global permanece en 96% provisional.
