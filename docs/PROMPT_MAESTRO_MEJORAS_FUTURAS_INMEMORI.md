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

## 3. Candidatas de evolución

Las siguientes ideas son propuestas para versiones posteriores. No representan funcionalidades ya construidas, contratadas ni aprobadas.

### 3.1 Experiencia familiar y comunidad

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-001 | Espacios familiares privados con permisos granulares por persona y por sección | Permitir que cada familia decida quién puede ver, aportar o administrar contenidos | Alta |
| FUT-002 | Invitaciones familiares con roles temporales y vencimiento configurable | Facilitar colaboración sin compartir credenciales ni conceder acceso permanente | Media |
| FUT-003 | Línea de tiempo con hitos, fechas y recuerdos relacionados | Organizar la historia de vida y facilitar su exploración | Media |
| FUT-004 | Libro de recuerdos colaborativo, con revisión y aprobación antes de publicar | Reunir aportes de familiares preservando control editorial | Alta |
| FUT-005 | Recordatorios opcionales de aniversarios y fechas significativas | Ayudar a recordar fechas elegidas por la familia, sin notificaciones invasivas | Media |

### 3.2 Conservación, portabilidad y legado

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-006 | Exportación integral del homenaje en formatos legibles y portables | Facilitar conservación familiar independiente de la plataforma | Alta |
| FUT-007 | Paquete de archivo de largo plazo con manifiesto, hashes y verificación de integridad | Mejorar preservación y detección de corrupción | Alta |
| FUT-008 | Herramienta de transferencia de titularidad y sucesión con controles reforzados | Resolver cambios de responsables de forma trazable | Alta |
| FUT-009 | Políticas configurables de conservación, descarga y eliminación de datos | Dar control transparente sobre el ciclo de vida de la información | Alta |

### 3.3 Accesibilidad e internacionalización

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-010 | Interfaz multilingüe con gestión de traducciones y contenido localizado | Ampliar el acceso a familias de distintos idiomas | Alta |
| FUT-011 | Preferencias de lectura accesible: tamaño, contraste, movimiento reducido y lectura asistida | Mejorar el uso para personas con distintas necesidades | Media |
| FUT-012 | Revisión integral de accesibilidad con auditorías automatizadas y pruebas manuales | Detectar barreras en formularios, navegación y contenidos multimedia | Media |

### 3.4 Administración, operación y aliados

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-013 | Panel de métricas agregadas de uso, salud operativa y calidad de servicio | Facilitar decisiones sin exponer datos personales innecesarios | Alta |
| FUT-014 | Centro de soporte con tickets, seguimiento y trazabilidad de resolución | Ordenar la atención a familias y aliados | Media |
| FUT-015 | Portal de aliados ampliado con catálogo, órdenes y seguimiento de servicios | Mejorar coordinación con funerarias, marmolerías y prestadores | Alta |
| FUT-016 | Herramientas de marca y dominios personalizados para instituciones autorizadas | Ofrecer experiencias institucionales configurables | Alta |
| FUT-017 | Gestión avanzada de planes, facturación, comprobantes y conciliación | Mejorar la administración comercial cuando el volumen lo justifique | Alta |

### 3.5 Contenido e inteligencia asistida

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-018 | Asistente de organización de recuerdos con consentimiento y revisión humana | Ayudar a ordenar materiales sin publicar automáticamente | Alta |
| FUT-019 | Búsqueda semántica dentro de un homenaje y sus archivos autorizados | Encontrar recuerdos por contexto, no solo por nombre de archivo | Alta |
| FUT-020 | Herramientas de transcripción y subtitulado accesible para audio/video | Hacer el contenido multimedia más accesible y consultable | Media |
| FUT-021 | Curaduría de álbumes y colecciones sugeridas, siempre sujetas a aprobación | Facilitar organización de grandes galerías | Media |

### 3.6 Integraciones y ecosistema

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-022 | API pública documentada con claves, scopes, límites y auditoría | Habilitar integraciones externas controladas | Alta |
| FUT-023 | Integraciones opcionales con proveedores de impresión y productos conmemorativos | Conectar contenidos digitales con productos físicos | Alta |
| FUT-024 | Importadores guiados desde plataformas y archivos de terceros | Reducir el trabajo de migración de homenajes existentes | Alta |

## 4. Requisitos transversales obligatorios para cualquier mejora

Toda mejora futura debe respetar, como mínimo:
- **Privacidad por defecto:** no hacer público contenido familiar, audio, fotos, ubicación o datos personales sin autorización explícita.
- **Autorización en servidor:** nunca confiar exclusivamente en ocultar controles de interfaz.
- **Consentimiento y transparencia:** explicar qué datos se procesan, para qué y durante cuánto tiempo.
- **Seguridad y trazabilidad:** validar entradas, limitar permisos, auditar acciones sensibles y evitar exposición de secretos.
- **Persistencia y recuperación:** contemplar fallos de red, respuestas ambiguas, reintentos, concurrencia, idempotencia y restauración.
- **Accesibilidad:** navegación por teclado, etiquetas, contraste, estados comprensibles y alternativas a medios.
- **Portabilidad:** evitar dependencias innecesarias que bloqueen la exportación o conservación de recuerdos.
- **Costo sostenible:** no incorporar servicios pagos, infraestructura nueva ni consumo variable sin aprobación explícita.
- **Compatibilidad:** no degradar datos existentes, QR ya impresos, URLs públicas, APIs ni experiencias móviles.
- **Pruebas:** añadir regresiones y criterios de aceptación verificables; no declarar terminado por una revisión visual solamente.

## 5. Plantilla para incorporar una nueva sugerencia

Copiar este bloque al final de la sección de propuestas y asignar el siguiente ID disponible:

```markdown
### FUT-XXX — Nombre breve de la mejora
- Estado: propuesta
- Versión candidata: posterior a 1.0
- Problema/oportunidad:
- Usuarios beneficiados:
- Comportamiento esperado:
- Dependencias:
- Riesgos de privacidad y seguridad:
- Impacto operativo/costo:
- Complejidad estimada: baja / media / alta
- Criterios de aceptación:
- Pruebas necesarias:
- Decisión del usuario:
- Evidencia / PR / commit:
```

## 6. Estados y priorización

- **Propuesta:** idea registrada; no autoriza implementación.
- **A evaluar:** análisis de valor, viabilidad, dependencias, riesgos y costos.
- **Planificada:** aprobada por el usuario para una versión futura.
- **En curso:** implementación autorizada y acotada.
- **Implementada:** código integrado en la rama de trabajo y validado según criterios definidos.
- **Descartada:** no se realizará; conservar motivo y fecha.

La prioridad de las mejoras futuras se determina después de alcanzar los criterios de INMEMORI 1.0. Entre propuestas aprobadas, priorizar impacto familiar, preservación de recuerdos, seguridad, accesibilidad, confiabilidad y sostenibilidad antes que novedades superficiales.

## 7. Prompt de continuidad para futuras versiones

Cuando INMEMORI 1.0 esté terminada y aceptada, utilizar este prompt:

> INMEMORI: iniciar planificación de mejoras para una versión posterior a 1.0. Leer íntegramente el Prompt Maestro V6, el Historial Maestro y este Prompt Maestro de Mejoras Pendientes. Verificar el estado real del producto, las propuestas existentes, sus dependencias y si alguna ya fue implementada por otro cambio. No duplicar funcionalidades ni asumir que una propuesta está aprobada. Presentar y justificar la siguiente mejora de mayor valor, con alcance, riesgos, costo, criterios de aceptación y pruebas. Implementar únicamente con autorización y dentro de las restricciones vigentes del usuario. Actualizar este backlog y el Historial Maestro con estados y evidencia. Mantener intactas las reglas de privacidad, seguridad, costo, infraestructura y continuidad.

## 8. Regla de separación entre 1.0 y versiones futuras

Este documento **no reduce, reemplaza ni modifica** el alcance del Prompt Maestro V6 ni las tareas necesarias para que INMEMORI 1.0 sea funcional y completa. Si una capacidad ya está comprometida en V6 o es necesaria para que un recorrido esencial funcione de punta a punta, permanece en el trabajo de 1.0.

La primera versión se considera lista solo cuando sus recorridos esenciales estén implementados, integrados, persistentes, protegidos, recuperables y validados con evidencia. Las mejoras de este backlog comienzan a priorizarse como evolución posterior, sin convertir la versión 1.0 en una demo permanente.


---

## 9. Ampliación del ecosistema: vida, mascotas, comunidad y objetos conectados

**Alineación de visión — 2026-12-20.** La visión ampliada está incorporada en el Prompt Maestro V6. Este backlog conserva las evoluciones que requieren planificación específica; no debe utilizarse para postergar capacidades esenciales de la visión que el usuario priorice para InMemori 1.0.

| ID | Propuesta | Beneficio | Complejidad inicial |
|---|---|---|---|
| FUT-025 | Red de historias en vida con perfiles personales, hitos y publicaciones controladas por el titular | Permitir celebrar y preservar la propia historia antes de un homenaje póstumo | Alta |
| FUT-026 | Ecosistema Huellitas para perfiles de mascotas vivas y fallecidas, álbumes, hitos y recuerdos | Incluir el vínculo con animales como parte central de la memoria familiar | Media/Alta |
| FUT-027 | Círculos privados de familia, amistades y comunidades con roles, invitaciones y revocación | Crear espacios de encuentro seguros y colaborativos | Alta |
| FUT-028 | Feed de historias y momentos con controles de descubrimiento, moderación y bienestar | Conectar historias sin copiar mecánicas adictivas de redes sociales | Alta |
| FUT-029 | Portarretratos 3D configurables con QR integrado, soporte/encastre y zonas para fotografía | Convertir una historia digital en un objeto físico cotidiano | Alta |
| FUT-030 | Catálogo paramétrico de objetos con QR: placas, marcos, medallones, llaveros y soportes | Ampliar fabricación y comercialización B2C/B2B | Alta |
| FUT-031 | Pruebas de legibilidad QR en prototipos físicos, tolerancias y fichas de impresión | Reducir fallos de escaneo y fabricación | Media |
| FUT-032 | Álbum vivo colaborativo, línea de tiempo y momentos familiares | Preservar recuerdos compartidos durante la vida | Media/Alta |
| FUT-033 | Eventos y encuentros vinculados a historias, perfiles y círculos | Crear puntos de encuentro digitales y presenciales | Media |
| FUT-034 | Mapa voluntario de recuerdos y lugares significativos con precisión configurable | Vincular historias con lugares sin revelar ubicaciones sensibles | Alta |
| FUT-035 | Mensajes y cápsulas de legado en vida con destinatarios, fechas y recuperación segura | Permitir preparar recuerdos para el futuro con control del titular | Alta |
| FUT-036 | Identificadores QR para mascotas con información de contacto opcional y acceso protegido | Ayudar a reunir mascotas extraviadas con sus responsables | Media |
| FUT-037 | Moderación, denuncia, bloqueo y prevención de suplantación para la comunidad | Proteger a titulares, familias, menores y mascotas | Alta |

Estas propuestas deben evaluarse con las reglas de la sección 4, especialmente privacidad por defecto, consentimiento, protección de menores, ubicación segura, accesibilidad, exportación, moderación y costo sostenible. La apertura de perfiles o feed públicos nunca debe ser requisito para utilizar InMemori.

| FUT-038 | Centro de configuración global de plataforma con valores versionados y rollback | Administrar parámetros sin editar secretos ni desplegar manualmente | Alta |
| FUT-039 | Gestión segura de planes, precios, catálogo y vigencia comercial | Actualizar oferta con historial, validación y auditoría | Alta |
| FUT-040 | Consola de salud operativa: colas, workers, Storage y servicios conectados | Diagnóstico y soporte con métricas agregadas sin exponer secretos | Alta |
| FUT-041 | Gestión de soporte y solicitudes de titulares con permisos y trazabilidad | Resolver incidencias sin acceder indiscriminadamente a recuerdos privados | Media |
| FUT-042 | Centro de seguridad: sesiones, alertas, políticas y revisiones de acceso | Reforzar protección y respuesta ante incidentes | Alta |
| FUT-043 | Gestión de respaldos, restauraciones y retención con simulacros verificables | Asegurar continuidad y recuperación operativa | Alta |
