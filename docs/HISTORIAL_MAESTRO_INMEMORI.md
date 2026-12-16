# HISTORIAL MAESTRO DE CONSTRUCCIÓN — INMEMORI
**Documento vivo:** actualizar al cerrar cada etapa, hito, revisión o decisión.  
**Fuente rectora:** [Prompt Maestro InMemori v6 Élite](./INMEMORI_PROMPT_MAESTRO_V6_ELITE.md).  
**Estado general:** 🟡 Etapa 1 iniciada — base de aplicación y esquema inicial versionados; verificación pendiente.  
**Última actualización:** 2026-12-16.

## Propósito y reglas de continuidad
Este archivo es la memoria operativa del proyecto desde el inicio hasta su finalización. Antes de cada nueva tarea de construcción, revisión o corrección se debe leer este historial y contrastarlo con el estado real del repositorio. Al finalizar cada hito se agrega una entrada cronológica con:
- objetivo y alcance;
- archivos/rutas modificados;
- decisiones técnicas y motivos;
- verificaciones ejecutadas y resultados observados;
- pendientes, riesgos y dependencias;
- commit SHA y enlace cuando exista.

No marcar como terminado algo que solo tenga interfaz, documentación o mocks. Diferenciar siempre **implementado**, **verificado**, **desplegado** y **operativo en producción**. No inventar resultados de tests ni estados de servicios.

## Identidad y alcance invariables
- Producto: InMemori, plataforma SaaS Memorial Tech.
- Subtítulo: “HOMENAJES DIGITALES • MEMORIAS QUE TRASCIENDEN”.
- Eslogan familias: “Sus historias viven para siempre.”
- Paleta: alabastro `#FAF9F6`, pizarra `#0F172A`, dorado `#D97706`.
- Tipografías: Playfair Display e Inter.
- Mobile-first, accesibilidad y legibilidad a plena luz en cementerios.
- Ruta pública QR: `/m/[slug]`.
- Diferenciadores: vista previa gratis, IA, video asíncrono, GPS, PWA offline, STL 3D watertight, árbol familiar, cápsulas del tiempo, condolencias moderadas y portal B2B.

## Arquitectura rectora
- Next.js 14+ App Router, TypeScript estricto, Tailwind, Shadcn/UI, Lucide y Zod.
- Supabase: PostgreSQL, Auth, Storage, Realtime y RLS.
- Video: tabla `render_jobs`, worker Python separado del ciclo HTTP, concurrencia 1, progreso Realtime.
- IA: Gemini para biografía; Hugging Face opcional para restauración facial.
- Pagos: Mercado Pago con verificación de webhook.
- 3D: Python, `qrcode`, `numpy-stl`; geometría sólida verificable.
- Producción: Docker, web + worker, Render y endpoint de health.
- No exponer secretos. Los valores reales se configuran como secretos/variables de entorno; nunca se guardan en Git.

## Roadmap maestro
| Etapa | Alcance | Estado |
|---|---|---|
| 0 | Incorporar prompt rector, registrar historial y relevar repositorio/infraestructura | Registrada |
| 1 | Esquema Supabase, RLS, Auth/roles, clientes, middleware, configuración base | En curso (implementación inicial) |
| 2 | Landing, demo, preview gratuita, planes, checkout, webhook, portal B2B | Pendiente |
| 3 | Wizard de memorial, biografía/restauración IA, cola y worker de video Realtime | Pendiente |
| 4 | Perfil público PWA/GPS, familia/cápsulas/condolencias, panel admin y STL/SVG | Pendiente |
| 5 | Docker, arranque dual, Render, health checks y pruebas E2E | Pendiente |
| 6 | Auditoría integral de seguridad, privacidad, accesibilidad, resiliencia y producción | Pendiente |

## Registro cronológico

### 2026-12-16 — Hito 000: Inicio, recepción del blueprint y baseline GitHub
**Objetivo:** establecer el documento rector y una memoria persistente de construcción.

**Fuente recibida:** `Prompt_Maestro_InMemori_v6_Elite.pdf`, 7 páginas, 103.914 bytes. SHA-256: `0087ab09c20ac2089d8313e231e37870bbc4273058cf6daada239c8968db05b1`.

**Relevamiento GitHub:**
- Repositorio identificado: `mariotonygomez81-debug/InMemori`.
- Visibilidad reportada: público.
- Rama predeterminada: `main`.
- En la búsqueda inicial el repositorio informó tamaño 0 y la búsqueda de archivos no devolvió resultados; se trató como repositorio sin contenido previo comprobable. Esto es un baseline de la consulta, no una afirmación sobre servicios externos.
- No se verificó en esta etapa acceso ni estado del proyecto Supabase ni del servicio Render mencionados en el PDF.

**Cambios guardados:**
- `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md`: transcripción estructurada y consultable del blueprint completo, con sus cinco etapas y especificaciones.
- Este archivo: historial maestro y roadmap para continuidad.

**Commit inicial:** `5039600072a6001bb8b02506cf66451ea7f96353`  
**Enlace:** https://github.com/mariotonygomez81-debug/InMemori/commit/5039600072a6001bb8b02506cf66451ea7f96353

**Verificaciones:** se confirmó la existencia del repositorio y se incorporó el prompt en GitHub. No se ejecutaron migraciones, no se escribieron datos en Supabase, no se desplegó Render y no se ejecutaron pruebas de aplicación en este hito.

**Pendientes inmediatos:**
1. Registrar este historial en GitHub.
2. Relevar nuevamente el árbol/estado de `main` y los recursos reales Supabase/Render antes de operar sobre ellos.
3. Ejecutar Etapa 1: scaffold Next.js, dependencias, configuración, esquema SQL revisable y políticas RLS.
4. Auditar el esquema propuesto por el PDF antes de aplicarlo: consistencia relacional, permisos, políticas, trigger, Storage, Realtime y seguridad de secretos.
5. Mantener las migraciones como archivos versionados; no aplicarlas a Supabase remoto sin confirmar proyecto/entorno y autorización explícita para esa operación.

## Protocolo para cada continuación
1. Leer este archivo y el prompt maestro antes de modificar código.
2. Inspeccionar el estado actual del repo y los commits; no asumir que el estado anterior sigue vigente.
3. Elegir el siguiente pendiente del roadmap sin saltar dependencias.
4. Implementar código funcional y tipado; evitar mocks presentados como funcionalidad real.
5. Ejecutar verificaciones apropiadas y registrar literalmente sus resultados.
6. Actualizar este historial en el mismo hito de construcción, incluyendo commit SHA.
7. Cerrar cada etapa con un resumen claro de lo terminado, lo verificado y lo que falta.

**Criterio de finalización:** todas las etapas implementadas, verificadas, integradas y desplegadas de forma controlada; flujos críticos probados E2E; controles de seguridad y operación documentados; ninguna funcionalidad esencial simulada.
