# INMEMORI — PROMPT MAESTRO DE MEJORAS PENDIENTES
## Backlog estratégico para versiones posteriores a la primera versión funcional y completa

**Estado:** documento vivo de propuestas.  
**Producto:** INMEMORI.  
**Fuente de verdad de la versión inicial:** `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`, el código vigente y `docs/HISTORIAL_MAESTRO_INMEMORI.md`.  
**Propósito:** conservar oportunidades de evolución sin desviar recursos de la finalización, estabilización y puesta en funcionamiento de INMEMORI 1.0.

---

## 1. Regla rectora: primero INMEMORI 1.0

INMEMORI 1.0 debe ser una primera versión funcional, completa y utilizable en condiciones reales. No debe confundirse con una demo, prototipo, maqueta o recorrido visual.

Mientras la versión 1.0 no cumpla sus criterios de aceptación, el trabajo debe concentrarse en:
- completar los recorridos principales de familias, titulares, visitantes, administradores y aliados que formen parte del alcance original;
- garantizar persistencia real, permisos, privacidad, seguridad, integridad de datos y recuperación ante errores;
- conectar de extremo a extremo las interfaces, APIs, base de datos, almacenamiento y procesos asíncronos previstos;
- resolver defectos funcionales y regresiones, y comprobar los flujos con pruebas automatizadas y evidencia reproducible;
- preparar operación, soporte, monitoreo, copias de seguridad y recuperación de acuerdo con la infraestructura ya autorizada.

**No convertir una función que ya forma parte del Prompt Maestro V6 en una “mejora futura” para postergar su implementación.** El alcance comprometido en V6 sigue perteneciendo a la primera versión, salvo decisión explícita del usuario.

## 2. Cómo usar este documento

Este archivo es un backlog estratégico y un prompt de continuidad, no una orden para implementar todas las propuestas inmediatamente.

Cada propuesta debe:
1. identificarse con un código estable;
2. explicar el problema u oportunidad que resuelve;
3. indicar el beneficio para familias, titulares, instituciones o aliados;
4. describir dependencias, riesgos de privacidad/seguridad y costo operativo;
5. estimar complejidad (baja, media o alta) sin inventar precisión;
6. mantenerse como **propuesta** hasta que el usuario apruebe priorizarla;
7. pasar a **planificada**, **en curso**, **implementada** o **descartada** únicamente con evidencia y registro;
8. incluir criterios de aceptación y pruebas antes de considerarse terminada.

No duplicar funcionalidades existentes ni crear una segunda fuente de verdad. Antes de proponer o ejecutar algo, revisar el Prompt Maestro V6, el Historial Maestro, el código y el estado real del producto.


## 2.1 Bloqueo explícito de ejecución antes de la autorización del usuario

**Este prompt NO se ejecuta durante la construcción de INMEMORI 1.0.** Mientras la primera versión funcional y completa no esté terminada, el asistente solo puede incorporar, ordenar, aclarar o depurar ideas en este documento cuando el usuario lo solicite. No puede convertir propuestas de este backlog en hitos de desarrollo, tareas técnicas, cambios de código, migraciones, pruebas de producto ni refactorizaciones de la versión 1.0.

La ejecución de este prompt queda reservada para después de que INMEMORI 1.0 haya alcanzado y demostrado sus criterios de aceptación. Incluso entonces, **solo comienza cuando el usuario lo indique expresamente**. La finalización de 1.0 no constituye por sí sola autorización automática para iniciar una versión posterior.

Hasta recibir esa autorización:
- no implementar ninguna propuesta FUT;
- no interrumpir ni ampliar el alcance de 1.0 por estas propuestas;
- no crear tareas de desarrollo a partir de este backlog;
- sí se permite registrar nuevas ideas futuras y mantener este documento organizado;
- ante una duda sobre si algo pertenece a 1.0 o al backlog, prevalece el alcance del Prompt Maestro V6 y la prioridad de terminar 1.0; no reclasificar silenciosamente una función comprometida en V6 como futura.


## 2.2 Registro de etapas pausadas por dependencias, costos o habilitaciones

Este registro conserva etapas ya iniciadas o comprometidas que no pudieron completarse por límites de ejecución, permisos, cuota, disponibilidad de servicios o costos. **No son propuestas FUT nuevas ni se consideran descartadas.** Se mantienen en estado **EN ESPERA** hasta que se cumplan sus condiciones de reanudación y el usuario dé una instrucción expresa.

Reglas de reanudación:
- No iniciar, reintentar ni contratar servicios automáticamente. La autorización del usuario debe ser explícita y vigente para la etapa concreta.
- Antes de reanudar, comprobar que la dependencia indicada ya está habilitada y que el entorno, cuota, permisos y presupuesto permiten ejecutarla sin costos no autorizados.
- No pedir ni crear recursos pagos como atajo. Si la condición sigue bloqueada, conservar el estado **EN ESPERA** y continuar con trabajo independiente de INMEMORI 1.0 que sí pueda construirse y validarse.
- No repetir diagnósticos que ya produjeron el mismo resultado; reabrir una etapa solo ante nueva evidencia o un cambio verificable de condición.
- Al reanudar, volver a leer los documentos rectores vigentes, conservar la cobertura de pruebas y registrar evidencia, resultado y cambios en el Historial Maestro.
- La inclusión en este registro no equivale a autorización de ejecución ni cambia por sí sola el porcentaje global de avance.

### Registro de etapas

| ID | Etapa pausada | Motivo y evidencia disponible | Condición para reanudar | Estado |
|---|---|---|---|---|
| PAU-001 | Hito 283 — reproducir de forma aislada `tests/support-center.test.ts` y resolver la discrepancia TAP/source maps | No se dispone de terminal/runner autorizado para ejecutar el checkout exacto `dcf4502e78871a19af03b284f3225c3020741e64` con Node 20.20.2, npm 10.8.2 y tsx 4.23.16. El CI disponible mostró 502 pruebas aprobadas y 1 fallida, con atribución TAP a `api.indexOf` que no coincide con el código de la línea señalada. La causa raíz no está demostrada. | Tras la comercialización, habilitar/autorizar un runner o terminal capaz de ejecutar el SHA exacto con las versiones indicadas; contar además con instrucción expresa del usuario para reanudar. Reproducir primero el test aislado, luego la suite completa, comparar TAP/source maps y corregir solo una causa demostrada, sin reducir cobertura. | **EN ESPERA** |
| PAU-002 | Verificación de cuota disponible de GitHub Actions | El endpoint de uso/cuota no pudo consultarse con los permisos de integración disponibles; no se pudo certificar el saldo de minutos. Los workflows automáticos existentes pueden consumir cuota y superar la incluida puede generar cargos. | Disponer de lectura autorizada y verificable de la cuota/uso, o de una confirmación explícita del usuario sobre la disponibilidad y el presupuesto; antes de cualquier ejecución adicional, comprobar el costo potencial y no despachar/reintentar workflows manualmente. | **EN ESPERA** |
| PAU-003 | Migraciones/escrituras de Supabase y cambios/despliegues de Render que requieran habilitación o autorización posterior | No están autorizados en el estado actual de construcción; no se deben inferir permisos a partir de configuraciones previas ni ejecutar cambios remotos. No se registra una operación concreta como aprobada. | Definir la operación concreta, verificar que el servicio y los permisos necesarios estén habilitados, confirmar impacto/costo y recibir autorización expresa del usuario para esa operación. | **EN ESPERA** |

Cuando el usuario indique “reanudar” una etapa, identificarla por su ID o nombre, verificar sus condiciones actuales y ejecutar únicamente el alcance autorizado. Si alguna condición no se cumple, explicar qué sigue bloqueado y mantenerla en espera, sin detener otras tareas independientes de INMEMORI 1.0.




## 10. Nuevas oportunidades para evaluar en versiones posteriores

Las siguientes propuestas se agregan como ideas de evolución. Permanecen en estado **propuesta** y no autorizan trabajo de implementación.

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-044 | Verificación de autenticidad y procedencia de archivos con historial de versiones y huellas criptográficas | Ayudar a distinguir originales, restauraciones y ediciones sin alterar el recuerdo fuente | Alta |
| FUT-045 | Reglas familiares de publicación y revisión colaborativa con resolución de desacuerdos | Evitar publicaciones no consentidas y ofrecer un proceso claro cuando hay varios titulares | Alta |
| FUT-046 | Modo de consulta de bajo consumo y conectividad limitada para homenajes públicos | Facilitar el acceso desde dispositivos modestos o redes inestables | Media |
| FUT-047 | Monitor de disponibilidad de QR y enlaces públicos con alertas de enlaces rotos | Detectar placas o códigos que dejaron de dirigir al contenido esperado | Media |
| FUT-048 | Panel de transparencia para titulares: accesos, descargas, cambios y permisos concedidos | Dar visibilidad comprensible sobre el uso de sus contenidos | Alta |
| FUT-049 | Políticas regionales configurables de residencia, retención y exportación de datos | Adaptar la operación a requisitos legales y contractuales de distintos países | Alta |
| FUT-050 | Entorno de pruebas de integraciones para aliados, con datos ficticios y credenciales separadas | Permitir validar integraciones sin tocar recuerdos ni cuentas reales | Alta |
| FUT-051 | Catálogo de temas visuales y plantillas con controles de legibilidad y personalización | Ampliar la expresión visual sin sacrificar accesibilidad ni coherencia | Media |
| FUT-052 | Herramientas de migración y verificación de QR ya distribuidos, incluyendo redirecciones seguras | Facilitar cambios de infraestructura sin inutilizar placas existentes | Alta |
| FUT-053 | Informes de sostenibilidad operativa y costos por servicio, con datos agregados | Controlar crecimiento y evitar costos inesperados | Media |
| FUT-054 | Centro de preferencias de comunicación por canal, frecuencia y tipo de evento | Evitar comunicaciones excesivas y respetar preferencias familiares | Media |
| FUT-055 | Detección asistida de contenido duplicado o archivos dañados en galerías | Reducir desorden y mejorar la conservación de archivos | Media |
| FUT-056 | Mecanismos de delegación temporal de administración con doble confirmación para acciones críticas | Facilitar continuidad familiar sin compartir cuentas ni credenciales | Alta |

Las propuestas nuevas deben pasar por la plantilla de evaluación y por los requisitos transversales antes de cualquier aprobación. No se debe priorizar por novedad tecnológica: el valor real, la seguridad, la accesibilidad, la preservación y el costo sostenible tienen precedencia.
