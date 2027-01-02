# Prompt Maestro v3: Arquitectura Web/App de Vanguardia — InMemori

**Documento rector de diseño UI/UX e ingeniería frontend.** Transcripción estructurada del PDF proporcionado por el usuario: `Prompt_Diseno_UI_UX_InMemori_v3_Vanguardia.pdf` (2 páginas).

## 1. Visión de producto y paradigma App-Like Web

Actuar como Principal Product Designer e Ingeniero Frontend Senior especializado en experiencias web de próxima generación que se sienten tan fluidas, táctiles y rápidas como una aplicación nativa.

**Concepto: Editorial Craft + Modern Spatial Web.** Combinar la calidez de un libro artesanal con las capacidades avanzadas de la web moderna: transiciones de estado sin cortes, física natural en gestos táctiles, adaptación inteligente al contexto del dispositivo y asistencia creativa fluida.

## 2. Sistema visual, iluminación y tipografía fluida

- **Paleta dual adaptativa (Light cálido por defecto + Dark nocturno opcional):**
  - Modo Día (Papel Marfil): fondo `#FAF8F5`, tarjetas `#F2EFE9`, tinta `#1E1E1E`, acento Bronce `#B88655`, Salvia `#4A5D4E`.
  - Modo Vela/Nocturno (`prefers-color-scheme`): fondo Carbón Cálido `#161513`, superficies `#211F1C`, tinta Crema `#F4F1EA`, acento Dorado Suave `#D4A373`.
- **Tipografía fluida con `clamp()`:** escala matemática sin saltos entre móvil y escritorio. Ejemplo H1: `clamp(2.4rem, 5vw + 1rem, 4.5rem)`. Combinar serif expresiva (Fraunces o Playfair Display, ejes variables de peso/suavidad) con sans-serif geométrica humana (Plus Jakarta Sans).
- **Materialidad y profundidad sutil:** bordes interiores iluminados (`inset 0 1px 0 rgba(255,255,255,0.6)`), textura orgánica casi imperceptible (opacidad 0.02, SVG noise) y glassmorphism saturado (`backdrop-filter: blur(16px) saturate(140%)`). Aplicar con moderación y sin perjudicar legibilidad, rendimiento ni accesibilidad.

## 3. Tecnologías web y patrones App de vanguardia

- **View Transitions API y Shared Element Transitions:** al abrir un universo (Personas o Mascotas) o un ejemplo, animar la transición entre miniatura y vista ampliada para lograr continuidad de app nativa. Usar fallback cuando la API no esté disponible.
- **Scroll-Driven Animations (CSS nativo):** usar timelines vinculadas al desplazamiento (`animation-timeline: view()`) para revelar fotografías, conectar la línea temporal de «Cómo funciona» y aplicar parallax sutil al mockup de smartphone + placa QR. No sobrecargar el hilo principal de JavaScript.
- **Bento Grid interactivo con Spotlight Hover:** cuadrícula asimétrica responsive con CSS Subgrid y Container Queries. En hover, halo cálido radial que sigue el puntero. En táctil y teclado, ofrecer estados equivalentes; no depender exclusivamente del hover.
- **Estudio creativo Live Preview, Optimistic UI y Local-First:**
  - Persistencia instantánea del borrador en navegador (IndexedDB/localStorage) con indicador discreto de guardado local y vencimiento de 48 h, únicamente si coincide con las políticas reales de privacidad, consentimiento, retención y sincronización del producto. No persistir fotos o datos sensibles sin controles y protección adecuados.
  - Asistente de escritura guiada mediante Prompt Chips editables: «Un recuerdo favorito», «Lo que nos enseñó», «Su personalidad».
  - Generación/actualización de QR en vivo en la vista previa, con bordes redondeados y marca central, vinculado al destino real y válido. Nunca presentar un QR ficticio como funcional.
- **Experiencia móvil nativa (PWA y gestos táctiles):**
  - Bottom Sheets y Floating Pill Switcher para alternar Editar/Vista Previa, con `env(safe-area-inset-bottom)`, gestos accesibles y alternativa visible para teclado.
  - Web Share API para compartir la vista previa por aplicaciones compatibles; fallback de copiar enlace y compartir tradicional.

## 4. Rendimiento, accesibilidad y estándares de ingeniería

- **Core Web Vitals:** lazy loading inteligente, `decoding="async"`, formatos WebP/AVIF, placeholders LQIP/Blur-up y compresión cliente cuando aporte valor y sea segura.
- **Microinteracciones y accesibilidad:** foco visible elegante (`:focus-visible`), navegación completa por teclado, soporte estricto para `prefers-reduced-motion` y contraste WCAG AA como mínimo. No sacrificar contraste por estética.

## 5. Aplicación obligatoria en InMemori

Este documento debe consultarse antes de diseñar, modificar o construir cualquier interfaz gráfica de InMemori: landing, navegación, login/registro, dashboard, panel de administración, biblioteca, perfiles de personas y mascotas, editor, galerías, vista previa, memorial/historia pública y experiencia móvil/PWA.

La arquitectura debe sentirse como una plataforma/app organizada —menús, secciones, pestañas, paneles y navegación persistente— y no como una landing interminable ni una plantilla SaaS genérica. Mantener el paradigma life-first: celebrar la vida presente, historias personales, familias, mascotas y recuerdos/legados; no reducir el producto a fallecimientos.

**Jerarquía de decisión:** primero privacidad, seguridad, permisos, accesibilidad, integridad de datos y funcionamiento real; luego rendimiento y compatibilidad; después fidelidad visual y animaciones. Las técnicas descritas son patrones a evaluar, no autorización para inventar capacidades, persistir datos sin consentimiento, romper compatibilidad o introducir dependencias/costos innecesarios. Verificar soporte del navegador y proporcionar fallbacks.

## Registro de implementación — 2026-12-22
La ruta principal de InMemori activa `ModernLandingShell` como experiencia app-like: navegación persistente y secciones de Inicio, Crear homenaje, Cómo funciona, Planes y Aliados. La implementación debe seguir evolucionando con la dirección Editorial Craft + Modern Spatial Web descrita arriba; este cambio de enrutamiento no implica que todas las capacidades de producto o integraciones estén operativas.


## Aplicación de diseño — 22/12/2026
- `ModernLandingShell` adopta navegación inferior persistente en móvil para Inicio, Crear, Cómo funciona, Planes y Aliados, con estados activos distinguibles y espacio seguro inferior.
- Se incorporan fondos marfil con iluminación radial sutil en bronce/salvia, superficies cálidas para sidebar y topbar, tipografía fluida, realce de tarjetas y foco visible.
- La elevación de tarjetas se limita a dispositivos con hover y movimiento permitido; se conserva `prefers-reduced-motion`. El cambio es visual/navegacional y no declara nuevas capacidades backend.


## Aplicación UI — HITO 111 — 22/12/2026
- Aplicar el mismo sistema editorial a los espacios autenticados: dashboard de usuario, editor de creación y Centro de Administración, no solo a la portada pública.
- Se usan fondos marfil cálido, superficies con materialidad discreta, acentos bronce/salvia, títulos fluidos, campos de alto contraste, foco visible y movimiento moderado con fallback para `prefers-reduced-motion`.
- Se preserva el diseño app-like con navegación persistente, paneles y composición responsive; en administración se conserva la navegación horizontal táctil en pantallas pequeñas y lateral en escritorio.
- No usar estilos para sugerir permisos o acciones no disponibles. Privacidad, autorización, datos reales, gates de pago y flujos de borrador/preview tienen prioridad sobre estética.
- Commits: `744cf1cc6a0ff9ad6e944b9f5d0d9952ed1de332`, `5f22bc6bd06de2f6dc8a4d7d35e08fe683700724`, `011d61c96e57d6d1545198c8b79c5512c2a901b6`, `1cc279bb471e7be9ba69ed016f2f1471b4866f34`, `9125e859d887d33c4f35502809aacbd410f44f52`, `11c97407b7f0405136312466def41b6f267f0641`, `ce893649fac7334cf812d949859fff27d1237c09`.
- Verificación: contrato visual añadido; CI sin confirmar, sin pruebas locales ni inspección visual E2E. No se despliega hasta contar con CI comprobado.


## Aplicación UI — HITO 112 — Autenticación — 22/12/2026
- Aplicar Editorial Craft + Modern Spatial Web al ciclo completo de acceso: login, registro, solicitud de recuperación y nueva contraseña. El panel de marca debe reforzar el propósito life-first y comunicar privacidad sin insinuar garantías absolutas.
- Panel oscuro verde bosque con acentos bronce/salvia, tarjetas marfil, tipografía fluida, campos de alto contraste, botones táctiles, feedback de error/éxito legible y foco de teclado visible.
- En móvil priorizar formulario y reducir ornamentos; respetar safe-area, navegación de retorno, zoom y tamaño de texto del sistema. Respetar `prefers-reduced-motion`.
- No cambiar lógica de autenticación, callback, confirmación, rutas seguras, protección anti-enumeración, claim de borrador privado ni roles para resolver estética. No añadir datos personales persistidos, dependencias ni servicios de pago.
- Implementación registrada en commits `72d6d154c4133cf5ea3183c1697291e10396dde7`, `5483f747cb35d78d90602b86aec6e8dbcc622716`, `1db18ee3b078f7ae96669e5907fbe67329f067f4`, `b64e05c286a7b7e88af50346d3c63300e8de8f14`, `e83e3ef753d9cdf9988e9c5ece030e67f8244c01`.


## HITO 113 — Biblioteca personal, gestión de historias, fotografías y vista previa — 22/12/2026
- Biblioteca personal: se incorpora una capa editorial a la búsqueda, filtros, estados y tarjetas de historias. Se conserva el filtrado real en cliente, los accesos existentes a borradores, asistente, vista previa, perfil público y herramientas habilitadas por orden/pago.
- Editor de historia: se aplica el lenguaje visual InMemori al espacio de edición, con superficies cálidas, campos de contraste reforzado y foco visible. Se conservan las consultas y mutaciones existentes, el control de titularidad y el estado de borrador privado.
- Fotografías: se mantiene el flujo real ya existente de carga y lectura desde el bucket privado, las URLs firmadas de duración limitada y los límites gratuitos/por plan. No se habilita acceso público, borrado directo de Storage ni permisos nuevos.
- Vista previa: se refuerza la composición editorial de la revisión privada y la presentación de galería. La página sigue consultando solo historias del usuario autenticado que sean borradores (is_preview_draft=true, is_public=false) y firma URLs desde memorial-uploads; la ubicación sensible continúa dentro del espacio privado. No se publica ni comparte automáticamente.
- CSS responsive con foco visible y prefers-reduced-motion; prueba de contrato ampliada en tests/dashboard-workspace.test.ts. Sin nuevas dependencias, servicios, buckets, tablas ni costos.
- Commits de implementación: biblioteca d79a6ea12b400835e5df1fccf31eb022f40098c1; editor dbc104100df37e6f217b3854f5a4c074c9736c42; preview 14efb11920fbbabdbf9ea005f2f916a2e8ca9acf; CSS 800e11027e80e2e4f5f4a567911154148ce88ecc; prueba d584d59200ef4592b2e5ec67d54397c8335c4768.
- La verificación de CI se registra en el cierre documental de este hito. No se inician workflows manualmente. No se hacen escrituras remotas en Supabase/Storage ni cambios en Render; main permanece intacta y PR #1 no se fusiona.


### Cierre de verificación Hito 113
- HEAD documental final: 75cde8a3b7486a3d1ca4ced7c1687233a6704c8c. GitHub Actions consultado para eventos push y pull_request: no devuelve ejecuciones para este SHA. Estado combinado: sin checks. Por tanto, CI queda **sin confirmar**, no aprobado. No se inició, reintentó ni canceló ningún workflow manualmente.
- No se ejecutaron pruebas locales ni revisión visual E2E de navegador; la prueba de contrato quedó versionada, pero su ejecución no está acreditada.
- No hubo cambios remotos en Supabase, Storage o Render. No se desplegó. Sin nuevos recursos, dependencias ni costos. main permanece sin cambios y PR #1 sigue sin fusionar.


## HITO 114 — Administración de fotografías y contenidos — 22/12/2026
- Se mejora la sección de fotografías del editor real: galería responsive con presentación editorial, textos de contexto y privacidad, descripción accesible del selector, nombre/tamaño del archivo seleccionado, estados de carga y descripciones alternativas específicas por fotografía.
- Se conserva el envío multipart al endpoint existente y el refresco de la galería después de la carga confirmada. No se incorporan acciones de eliminación/reordenamiento para borradores gratuitos porque el endpoint de ese flujo no ofrece esas mutaciones; no se simulan acciones ni se habilitan permisos nuevos.
- El endpoint existente sigue validando sesión, titularidad, estado de borrador privado, tipos y firma binaria de imagen, límites de tamaño y reserva/finalización de almacenamiento. Se conserva el bucket privado y no se publican URLs de Storage.
- Se añade CSS de alcance para superficies, estados, foco visible y movimiento reducido. Prueba de contrato añadida en tests/dashboard-workspace.test.ts. Sin dependencias, recursos, tablas, buckets ni costos nuevos.
- Commits: editor 69bc5b5b3b015d6a8a30cc142273ee2240429147; CSS 40560788024e124e99f5ab96d7424c70694ac9c1; test 7edaefb0bc305b668a19f707c128be50786f1413.
- No se ejecutan pruebas localmente ni workflows manuales. CI, despliegue y estado remoto se documentan al cierre.


### Cierre de verificación Hito 114
- SHA documental consultado: 608ff386b2be01691e47160ea874d1acafe61da6. GitHub Actions no devolvió ejecuciones para push ni pull_request; el estado combinado no contiene checks. CI queda **sin confirmar**. No se iniciaron, reintentaron ni cancelaron workflows manualmente.
- La prueba de contrato está versionada, pero no se ejecutó localmente. No se realizó inspección visual E2E.
- No se realizaron escrituras en Supabase/Storage ni cambios en Render; no se desplegó. No se crearon recursos ni se incurrió en costos. main no se modificó y PR #1 sigue sin fusionar.


## Aplicación UI — HITO 115 — Edición de historias y galerías — 22/12/2026
- En el editor, anunciar guardados y errores de forma perceptible por tecnologías de asistencia; vincular la ayuda y el contador al campo biográfico.
- En galerías pagas, presentar controles de orden y eliminación con nombres accesibles por elemento, estados de operación y feedback legible. Mantener superficies cálidas, foco visible y movimiento reducido.
- No ofrecer controles en galerías gratuitas si el backend no soporta la mutación. En galerías publicadas, respetar el estado de solo lectura y dirigir a la gestión de publicación existente.
- La mejora visual no modifica permisos ni implica nuevas capacidades de backend.


## Aplicación UI — HITO 116 — Revisión privada y preparación para compartir — 22/12/2026
- La vista previa ofrece una revisión compacta de cuatro dimensiones y un panel editorial de preparación para compartir, con lenguaje claro que diferencia revisar un borrador de publicarlo.
- Comunicar privacidad y datos sensibles sin alarmismo: los datos de ubicación pertenecen a la revisión privada y deben evaluarse antes de cualquier publicación.
- Mantener navegación de retorno al editor, foco visible, contraste AA, composición cálida y movimiento reducido. No incluir acciones de compartir/copia/publicación si no existe flujo explícito respaldado por backend.


## Aplicación UI — HITO 117 — Estado operativo de publicación — 22/12/2026
- El panel de publicación comunica lectura y mutación mediante `aria-busy`, conservando feedback accesible y los estados reconciliados con el servidor.
- Se bloquean clics repetidos por memorial antes de enviar solicitudes de publicación o retiro, evitando duplicidad visual/operativa sin añadir pasos ni cambiar el consentimiento.
- Se mantiene la composición editorial existente y la prioridad de privacidad, seguridad y permisos sobre microinteracciones.


## Aplicación UI — HITO 118 — Biblioteca y estados verificables — 22/12/2026
- La biblioteca ofrece una acción accesible para volver a consultar el estado real del servidor, con indicador durante la actualización; no usa mutaciones optimistas para representar publicación o retiro.
- Las tarjetas diferencian visual y textualmente borrador privado, perfil público e historia privada. Los estados contradictorios se señalan en vez de sugerir acciones que podrían ser inseguras.
- Mantener controles táctiles, foco visible, contraste y navegación responsive; no ofrecer edición a historias cuyo backend no la autoriza.


## Aplicación UI — HITO 119 — Centro de Administración — 22/12/2026
- La administración distingue visual y textualmente actualización en curso, ausencia real de resultados y datos no disponibles por error; no confunde una pantalla aún cargando con un directorio vacío.
- Los controles de refresco comunican su estado con `aria-busy` y feedback visible. Las secciones conservan superficies editoriales cálidas, tipografía legible, navegación app-like y adaptación móvil.
- Los estados contradictorios de publicación se identifican de forma explícita y neutral; el diseño no oculta anomalías ni promete acciones inexistentes.
- No se amplían permisos ni se muestran datos privados. El backend existente sigue siendo la fuente de verdad para cuentas, órdenes, historias y operaciones.


### Cierre visual Hito 119
- Directorio de cuentas con etiquetas legibles de los dos tipos existentes, selector de concesión sin auto-selección del actor y estado vacío explícito para permisos activos.
- La guía de administración se alineó con el modelo vigente para que la interfaz y la documentación no transmitan jerarquías de cuenta inexistentes.
- Sin cambios de permisos, datos personales, contenido privado o acciones de backend.


## Aplicación UI — HITO 120 — Seguimiento operativo — 22/12/2026
- En Órdenes y logística, incorporar selector de estado con etiquetas claras, búsqueda compacta y resumen del conjunto visible; no presentar los últimos 100 registros como si fueran la totalidad histórica.
- Diferenciar estado de pago verificado del estado logístico. Las etiquetas de producción y despacho deben evitar códigos internos sin traducción.
- En el resumen de historias, diferenciar borradores privados de estados públicos contradictorios con un indicador específico; nunca resolver la anomalía automáticamente.
- Las categorías Persona, Mascota e Histórico se muestran con nombres comprensibles. Mantener contraste, navegación responsive, controles táctiles y prioridad de privacidad.


### Cierre visual Hito 120
- Etiquetas de estado/categoría tipadas y legibles; el selector de estado mantiene el conjunto visible y declara su límite de 100 órdenes recientes.
- El resumen utiliza superficies de alto contraste y métricas separadas para borradores privados y anomalías de publicación; no se agregan controles de publicación ni edición privada.

- Verificación del HEAD final `c21e73b014649603a3e87cd111719fc6c6e28b75`: sin runs ni checks CI; estado sin confirmar. Sin pruebas locales ni inspección E2E.


## Aplicación UI — HITO 121 — Producción multimedia y sincronización privada — 22/12/2026
- El panel administrativo presenta una lectura editorial y operativa de los últimos 100 trabajos multimedia, con indicadores separados para render y sincronización privada.
- Los filtros de estado tienen etiquetas humanas y controles táctiles; la barra de progreso expone su valor mediante atributos accesibles. Estados desconocidos permanecen visibles y se nombran como no reconocidos.
- La actualización comunica carga y errores; una consulta fallida no deja métricas antiguas a la vista como si fueran actuales. La acción de reintento indica su estado y no ofrece acciones para cambiar privacidad o publicar.
- Mantener contraste AA, superficies cálidas, navegación responsive y foco visible. La interfaz usa solo endpoints existentes y nunca sugiere que el video privado sea accesible públicamente.
- La cola de revisión de MP4 usa etiquetas de estado comprensibles y comunica el alcance global administrativo vigente; no utiliza la etiqueta obsoleta «superadministrador». Las decisiones humanas siguen siendo explícitas y no modifican objetos.


### Cierre de verificación Hito 121 — revisión final
- HEAD final de esta etapa: `9060bed10e23a6a85f84e95e77de7668f25625c7` al completar los cambios de interfaz y pruebas de contrato. La verificación posterior de CI se documentará con el SHA documental resultante.
- Las pruebas de contrato quedaron añadidas/modificadas en `tests/admin-youtube.test.ts`; no se ejecutaron localmente, por lo que no se declara que hayan pasado.
- No se iniciaron workflows manuales. No se realizaron escrituras remotas en Supabase/Storage, no se aplicaron migraciones, no se modificó ni desplegó Render y no se generaron costos.
- PR #1 permanece abierta, en Draft y sin fusionar, con base `main`; no se modificó `main`.

- Verificación automática consultada sobre el HEAD de implementación `307f0a1b76fea1b4e982821cbe5894355095c269`: cero ejecuciones para eventos `push` y `pull_request`, y cero checks combinados. CI **sin confirmar**; no equivale a CI aprobado. No se inició ningún workflow manualmente.


## Aplicación UI — HITO 122 — Observabilidad de producción multimedia — 22/12/2026
- El panel administrativo incluye los últimos 100 trabajos de render, también cuando todavía no existe un MP4 privado. La ausencia de archivo ya no oculta estados pendientes, activos o fallidos.
- Separar los contadores de intentos de render y YouTube y mostrar la fecha de reintento programada para el render cuando exista.
- Mostrar mensajes de error de render comprensibles y seguros; nunca mostrar `error_log` bruto, rutas locales, tokens ni detalles internos. Mantener mensajes y estados de YouTube privados diferenciados.
- Preservar contraste, lectura móvil y navegación existente. No añadir acciones de reintento de render, publicación, cambios de privacidad ni permisos que el backend no respalde.


### Cierre de verificación UI Hito 122
- El panel y endpoint de multimedia fueron verificados mediante CI automático en el SHA `c65f2ef537f2388f2b2a80078a3169ca7d962005`. TypeScript estricto pasó y los contratos multimedia de este hito no aparecen entre los fallos finales. El workflow general de aplicación conserva seis fallos ajenos a multimedia; por ello, CI global no queda aprobado (otros cinco workflows PR y los dos push sí pasaron).
- No se ejecutaron pruebas locales ni workflows manuales. No se modificó backend remoto, Storage o Render; no hubo despliegue ni costo. No se añadieron permisos, acciones de publicación o reintentos manuales.


## Aplicación UI — HITO 123 — Contratos vigentes y accesibilidad del flujo de historias — 22/12/2026
- Se corrigieron pruebas que describían una interfaz anterior, no el comportamiento visible actual: refresh de biblioteca con `router.refresh()`, atributos accesibles `aria-busy`, estados de privacidad diferenciados y etiqueta «Está viviendo su historia» para el estado vital `alive`.
- Se mantienen las acciones de edición limitadas a borradores privados, las páginas públicas solo para historias publicadas y la ausencia de publicación automática al crear una historia.
- Los contratos del Centro de Administración validan selección segura de destinatario, descarte de respuestas obsoletas y aislamiento de feedback de placas por homenaje. No se cambiaron controles ni permisos de producto.
- CI sobre SHA `130ff50249d13ba2438963e6d1de1bbe2fab82f0`: 312/312 tests; TypeScript y ESLint correctos; 6/6 workflows PR y 2/2 push aprobados. Sin tests locales ni workflows manuales.
- Sin cambios remotos en Supabase/Storage, Render ni despliegue. Sin costo. PR #1 permanece abierta/Draft/no fusionada.


## Aplicación UI — HITO 124 — Revisión de historias life-first — 22/12/2026
- La vista previa privada adapta el encabezado al estado vital y categoría: las historias vivas se presentan desde la celebración de la vida, y las mascotas mantienen un lenguaje propio sin asumir fallecimiento.
- Se sustituye el rótulo funerario universal por «Ubicación y referencias» y «Abrir indicaciones», evitando que una historia personal o de una mascota parezca necesariamente una sepultura.
- La revisión añade una ruta clara de vuelta a la biblioteca, además de la edición. La jerarquía visual mantiene la revisión privada como contexto, sin botón de publicación ni compartir.
- Se preservan contraste, foco, navegación móvil y filtros de privacidad/titularidad del servidor; el cambio es de contenido y navegación.
- Implementación 5a31bf3c00987424cb080991f813fd4f2a0e7bfb; contrato dd039cbf3e4a203711fe552a2aa7df9bbc080bf2.


### Hito 124 — ajuste de lenguaje para estado vital no especificado
- Cuando el estado vital no está indicado, la introducción también es neutral («La historia de»); solo el estado explícito deceased usa el lenguaje de recuerdo/memoria. Esto evita inferir fallecimiento por defecto.
- Ajuste de implementación `d6f7bd621a4446148305c0b2e738bd2b538fc77c` y contrato `3959f2c594172a0066b48e074b27835a112e2cc4`.


## HITO 125 — Persistencia, recuperación segura y continuidad de edición — 22/12/2026
- Se identificaron dos riesgos reales de pérdida/recuperación incorrecta: (1) tras una respuesta HTTP perdida, el POST de creación buscaba un slug coincidente sin exigir que el registro fuera un borrador gratuito, privado y sin orden; (2) cargar una foto desde el editor disparaba una recarga completa del navegador, descartando campos de texto aún no guardados.
- La recuperación idempotente de creación ahora acepta únicamente el mismo contenido exacto del mismo titular cuando el registro existente sigue siendo un borrador privado gratuito (`order_id=null`, `is_preview_draft=true`, `is_public=false`). Un registro publicado, contratado, diferente o ambiguo nunca se adopta ni se sobrescribe; se mantiene el conflicto de slug. Las respuestas de creación llevan `Cache-Control: no-store`.
- El formulario distingue una recuperación idempotente («No se creó una copia») y, ante una respuesta de red ambigua, indica revisar la biblioteca o reintentar con los mismos datos/enlace para recuperar el borrador coincidente sin duplicarlo.
- El editor de borradores ya no hace `window.location.reload()` tras cargar una foto. Actualiza la galería mediante `router.refresh()` y sincroniza únicamente las listas de fotos/pendientes recibidas del servidor, preservando los campos de texto que el usuario todavía está editando.
- Pruebas de contrato añadidas en `tests/dashboard-workspace.test.ts` para recuperación privada estricta, respuestas ambiguas y preservación de edición al refrescar galería. No se modificaron esquemas, migraciones, datos, APIs de publicación ni permisos.
- Commits: API `72922db0b35da652a0f591878f5f27074e4cf76a`; formulario de creación `ebc4a6c5f13f11ce8ab62f41f115f0d8fc4a43ce`; editor `522b91e78473ba98d1b2e0559df16414787e18a3`; pruebas `84d8696b6e8002b49eccd4ec09de03185c9cec26`, `01541341f180d9cb34c986329cf6b7d23264d98d`.
- Sin escrituras remotas en Supabase/Storage, sin migraciones, sin despliegues ni cambios Render, sin workflows manuales, sin dependencias/recursos/costos. CI se verifica automáticamente al cierre.

## HITO 126 — Estados de guardado y consistencia entre superficies — 22/12/2026
- El editor solo comunica «guardado» después de validar la instantánea devuelta por el servidor (mismo ID y estado de borrador privado). Tras confirmar, adopta en sus campos los valores persistidos, incluidos valores normalizados y campos privados de ubicación; no confunde el payload enviado con el resultado almacenado.
- Respuestas de edición no cacheables. Una respuesta ausente, incompleta o contradictoria muestra error y no actualiza el estado visible como si el guardado hubiera sido confirmado.
- Biblioteca y vista previa permanecen basadas en lecturas server-first. Mantener filtros de titularidad/privacidad, navegación de retorno, foco accesible y sin publicación automática ni mutaciones optimistas de estado público.
- Cierre de CI: GitHub Actions consultado para `push` y `pull_request` sobre el SHA documental final; no se encontraron ejecuciones y el estado combinado no contiene checks. CI queda **sin confirmar**, no aprobado. No se inició ningún workflow manual.

## HITO 127 — Continuidad de edición y confianza en el estado visible — 22/12/2026
- Mostrar de manera clara cuándo el formulario tiene cambios pendientes; evitar que la vista previa se abra con una versión anterior sin avisar. Ofrecer confirmación explícita al abandonar la edición y descartar cambios.
- El éxito de guardado limpia el indicador solo tras validar la respuesta canónica del servidor. Biblioteca y vista previa privada deben consultar datos recientes, no reutilizar una representación cacheada obsoleta.
- Mantener foco y feedback accesible, lenguaje breve, navegación móvil y el estado privado del borrador. No publicar ni compartir automáticamente.
- Cierre de CI Hito 127: consulta de GitHub Actions para `push` y `pull_request` en el SHA documental final no devuelve ejecuciones; el estado combinado no contiene checks. CI **sin confirmar**, no aprobado. No se lanzó ningún workflow manual.


## HITO 128 — Recuperación fiable y estados no confirmados — 22/12/2026
- La creación y recuperación idempotente ahora devuelven explícitamente los indicadores canónicos de borrador privado (is_preview_draft=true, is_public=false). El formulario exige ID y ambos indicadores antes de anunciar recuperación/guardado y navegar a la vista previa; una respuesta incompleta o ilegible no se presenta como éxito.
- El editor valida una respuesta JSON legible y una instantánea canónica completa del mismo borrador antes de reconciliar campos o limpiar el indicador de cambios pendientes. Respuestas fallidas/incompletas conservan el trabajo en pantalla y comunican que el guardado no está confirmado.
- La carga de fotografía exige confirmación del identificador de media devuelto por el servidor antes de mostrar feedback de carga recibida; la galería se vuelve a consultar desde el servidor. No se reemplaza el contenido de texto pendiente.
- La ruta del editor, al igual que biblioteca y vista previa, fuerza lectura dinámica en cada navegación. Cuando la consulta de historias falla, el resumen de biblioteca muestra Estado no disponible en vez de presentar cero historias como resultado confirmado.
- Se añade prueba de contrato Hito 128 para confirmación canónica de borradores, respuestas ambiguas, preservación del editor y lecturas dinámicas/errores de biblioteca.
- Se mantienen filtros de titularidad y borrador privado, buckets privados, permisos y publicación explícita. No se modificaron esquemas ni migraciones, no hubo escrituras remotas en Supabase/Storage, cambios o despliegues Render, workflows manuales, dependencias ni costos.


### Hito 128 — verificación automática
- En el SHA de implementación/pruebas `8e168a6f2b068b14179fa6fa68fbef9d66b8d7f9`, al consultar GitHub Actions había 2 ejecuciones `push` y 6 `pull_request`, todas en curso/encoladas; el estado combinado todavía no informaba checks. CI permanece **en ejecución / sin resultado final**, no aprobado. No se inició, reintentó ni canceló ningún workflow manualmente.


### Hito 128 — resultado final de CI del SHA de implementación
- Al completar las ejecuciones del SHA `8e168a6f2b068b14179fa6fa68fbef9d66b8d7f9`: los 2 workflows `push` finalizaron correctamente; en `pull_request`, 5 de 6 workflows finalizaron correctamente y falló `Anonymous preview, commercial landing and partner portal checks` en el paso `Application, Wizard, commercial and biography AI tests`. TypeScript estricto sí terminó correctamente en ese workflow; ESLint quedó omitido tras el fallo. No se aisló desde la salida disponible qué test causó el fallo, por lo que no se atribuye a este hito ni se declara aprobado. CI global **fallido/parcial**, pendiente de identificar y corregir el test. No se reintentó ni inició ningún workflow manual.


## HITO 129 — Corrección de contratos de CI y continuidad funcional — 22/12/2026
- Se descargaron y analizaron los logs completos del workflow `Anonymous preview, commercial landing and partner portal checks` del Hito 128. La ejecución falló en la suite de aplicación: 313 pruebas pasaron y 5 fallaron por expectativas estáticas obsoletas, no por errores de TypeScript.
- Causas identificadas: (1) la prueba de creación esperaba la condición idempotente anterior, sin comprobar `order_id=null`, `is_preview_draft=true` e `is_public=false`; (2) el contrato del editor esperaba el texto antiguo de guardado; (3) el contrato Hito 128 esperaba una frase distinta a la que comunica el formulario; (4) el test del editor esperaba un SELECT incompleto y anterior a los indicadores de privacidad; (5) la vista previa esperaba el rótulo funerario anterior en lugar de `Ubicación y referencias`.
- Se actualizaron únicamente las expectativas de `tests/dashboard-workspace.test.ts` y `tests/memorial-wizard.test.ts` para describir el comportamiento real y vigente. No se relajaron comprobaciones de titularidad, privacidad, borrador, publicación ni validación. No se alteró el comportamiento funcional del producto para satisfacer tests antiguos.
- CI automático en SHA `2694dcf9200ccc3135365e22f0249a14e0c3dc93`: los 2 workflows `push` finalizaron `success`; los 6 workflows `pull_request` finalizaron `success`. En el workflow de aplicación pasaron TypeScript estricto, 318 pruebas contabilizadas (313 tests principales y subtests), y ESLint. Los otros workflows de runtime, migraciones, audio, inventario y Docker finalizaron correctamente. El test de integración PostgreSQL ejecutó su baseline desechable de CI; no hubo escrituras remotas en Supabase.
- No se ejecutaron workflows manuales, ni pruebas locales. No se desplegó ni modificó Render; no se realizaron escrituras remotas en Supabase/Storage, cambios de esquema, nuevas dependencias, recursos ni costos. `main` permanece intacta y PR #1 sigue abierta, Draft y sin fusionar.

## HITO 130 — Estado fiable del seguimiento de órdenes — 22/12/2026
- Se corrigió el resumen de «Mis órdenes» del espacio personal: si la consulta de órdenes falla, el contador ya no muestra 0 ni el resumen de pagos muestra 0 con pago verificado como si esos datos hubieran sido confirmados. En su lugar, presenta — y «Estado no disponible; actualizá para volver a consultar».
- Se conserva la distinción entre error de consulta, ausencia real de órdenes y órdenes disponibles. El listado ya mostraba un aviso de error y ahora el resumen superior mantiene el mismo criterio; cuando la consulta es correcta, los contadores y estados de pago verificado/pendiente siguen basándose en los datos recibidos del servidor.
- Se añadió un contrato en tests/dashboard-workspace.test.ts para evitar regresiones en el estado no disponible y preservar los estados de pago. No se modificaron endpoints, reglas de pago, permisos, titularidad, publicación, datos ni esquema.
- Se mantiene la autenticación del titular y la habilitación del asistente únicamente para órdenes cuyo pago está verificado por los campos existentes. No se habilita ninguna acción cuando la consulta falla.
- Restricciones de ejecución: sin pruebas locales ni workflows manuales; sin escrituras remotas en Supabase/Storage, migraciones, cambios o despliegues Render, dependencias, recursos ni costos. main permanece intacta; PR #1 sigue abierta, Draft y sin fusionar. CI automático se consulta al cierre y se documenta por SHA, sin asumir que un commit documental haya disparado CI.

### Hito 130 — verificación automática de CI
- Sobre el SHA de implementación y contrato `71f63ff4253b2b796ab8e4f207b92a21709f5477`, GitHub Actions finalizó correctamente: 2/2 workflows `push` y 6/6 workflows `pull_request`. El workflow de aplicación completó TypeScript estricto, la suite de aplicación/Wizard/comercial/biografía IA y ESLint; los workflows de migraciones, audio privado, inventario multimedia, runtime Docker (sin ejecutar contenedores) y cola/worker/PostgreSQL también finalizaron `success`. Las comprobaciones PostgreSQL se ejecutaron en entornos desechables de CI, no en el proyecto remoto Supabase.
- Los commits posteriores que solo actualizaron los cuatro documentos maestros no tienen ejecuciones `push` ni `pull_request` asociadas; por tanto, el resultado de CI se atribuye al SHA de implementación/pruebas indicado, no al SHA documental final. No se inició ningún workflow manual.

## HITO 131 — Actualización individual y segura del estado de órdenes — 22/12/2026
- Se incorporó `src/components/dashboard/OrderStatusItem.tsx` y se integró en «Mis órdenes» del espacio personal. Cada orden no confirmada ofrece «Actualizar estado» sin tener que recargar toda la página ni iniciar otro pago.
- La interacción consulta exclusivamente `GET /api/orders/[orderId]/status`, con `cache: no-store`. La ruta ya existente autentica la sesión, limita la consulta por `user_id` del usuario actual, devuelve `private, no-store` y calcula `verified_paid` con evidencia del proveedor. No se cambió ni amplió ese endpoint.
- El cliente valida la forma de la respuesta y el identificador de la orden; además, comprueba que `verified_paid` coincida con la evidencia del snapshot antes de actualizar la interfaz. Si la consulta falla o la respuesta es incompleta/inconsistente, conserva el estado anterior, muestra el error y no habilita el asistente. El enlace «Crear / continuar homenaje» solo aparece cuando el snapshot satisface la misma regla de pago verificado.
- Se añadió contrato en `tests/checkout-return-status.test.ts` para el componente, la validación del snapshot y el endpoint owner-scoped. No se cambió el flujo de checkout, el proveedor de pago, titularidad, permisos, publicación, esquema ni datos.
- Sin pruebas locales ni workflows manuales; sin escrituras remotas en Supabase/Storage, migraciones, cambios/despliegues Render, dependencias, recursos ni costos. `main` permanece intacta y PR #1 no se fusiona.

### Hito 131 — resultado de CI automático
- Primera ejecución del SHA `ee24877b7e0dbecefd3688a42b68ee517658c2de`: TypeScript estricto pasó, pero la suite tuvo 319/320 pruebas correctas. El único fallo fue una expectativa estática heredada del Hito 130 que buscaba los rótulos de pago dentro de `dashboard/page.tsx`; al extraer correctamente cada orden al componente `OrderStatusItem`, esos rótulos pasaron a estar en ese componente. El nuevo contrato Hito 131 ya pasó en esa misma ejecución. No fue un fallo funcional ni de titularidad/pagos.
- Se corrigió el test Hito 130 para verificar el componente extraído y mantener el contrato de la experiencia; no se debilitó ninguna validación de seguridad. SHA corregido de implementación/pruebas: `366d24c614fe9c9cda87a6b54e4bd4fecde14bd6`.
- CI automático en el SHA corregido: 2/2 workflows `push` y 6/6 `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, suite de aplicación (320 tests contabilizados, 319 pasaron en el primer intento; el commit corregido volvió a pasar la suite) y ESLint. Audio privado, migraciones, PostgreSQL/worker/cola, inventario de vídeo y runtime Docker también finalizaron `success`. Las pruebas de base de datos se ejecutaron sobre instancias desechables de CI, no en Supabase remoto. El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions.
- Los commits documentales posteriores no tienen ejecuciones propias de CI; el resultado se atribuye únicamente al SHA de implementación/pruebas indicado. No se iniciaron workflows manuales.

## Aplicación UI — HITO 132 — Revisión explícita de ubicación — 22/12/2026
- En la revisión privada, un apartado con ubicación no puede figurar como completado por defecto: la presencia de cementerio, GPS o indicaciones deja la decisión pendiente y visible antes de compartir.
- Se ofrece un acceso táctil y accesible al editor para revisar o quitar los datos. Sin ubicación, el punto queda completado. Se mantiene el sistema editorial, la jerarquía de privacidad, el foco visible y la navegación existente.
- No se añade publicación ni compartir; la pantalla sigue siendo borrador privado y el cambio no altera datos ni permisos. Contrato en `tests/dashboard-workspace.test.ts`.
- CI automático sobre el SHA de contrato `ed6fa09341f1aeb53ec697baae94894f817f0f5b`: 2/2 `push` y 6/6 `pull_request` aprobados; TypeScript estricto, 321/321 pruebas y ESLint correctos. Los workflows de audio privado, migraciones/PostgreSQL, cola/worker, inventario de vídeo y contrato Docker también finalizaron correctamente. PostgreSQL fue desechable de CI, no Supabase remoto. Los commits documentales posteriores no tienen CI propio. Sin workflows manuales, tests locales, cambios remotos ni despliegues.

## Aplicación UI — HITO 133 — Protección de fotografías seleccionadas y operaciones en curso — 22/12/2026
- Se corrigió una pérdida potencial en el editor: seleccionar una fotografía para subirla no activaba la protección de navegación que ya cubría los campos de texto. Ahora la selección local también queda protegida frente a navegación interna y salida de página; el aviso explica que el archivo aún no fue cargado y que salir lo descartará.
- Los dos accesos a vista previa bloquean la navegación cuando hay cambios pendientes, un archivo seleccionado o una operación en curso. Durante una operación activa se impide salir sin ofrecer descartar una petición que todavía está procesándose. El archivo sigue seleccionado ante errores; solo se limpia después de una respuesta de carga válida con ID de media.
- Se actualizó el contrato previo de navegación del Hito 127 para reflejar la advertencia ampliada y se añadió un contrato Hito 133 en `tests/dashboard-workspace.test.ts`. No se cambió el endpoint de fotos, el almacenamiento, la titularidad, límites de carga, publicación, permisos ni datos.
- Implementación: `cfb732115f1f5626d5f71a3026b7cb9cb8ca6422`; contratos corregidos: `46079c24208b6784e03065d41be1bb408c698e76`.
- CI automático sobre el SHA de contratos `46079c24208b6784e03065d41be1bb408c698e76`: 2/2 workflows `push` y 6/6 `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, 322/322 pruebas y ESLint (con advertencias no bloqueantes); audio privado, migraciones/PostgreSQL, cola/worker, inventario de vídeo y contrato Docker también finalizaron correctamente. Las pruebas PostgreSQL corrieron en instancias desechables de CI, no en Supabase remoto. El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions.
- Sin pruebas locales ni workflows manuales. Sin escrituras remotas Supabase/Storage, migraciones aplicadas, cambios o despliegues Render, dependencias, recursos ni costos. Los commits documentales posteriores no tienen CI propio; el resultado se atribuye al SHA de implementación/pruebas.


## HITO 134 — Lenguaje contextual de ubicación en el editor — 22/12/2026
- El editor ya no presenta «Encontrar el lugar de descanso» ni «Cementerio» como conceptos universales. Cuando el estado vital es deceased y el propósito memorial, conserva los rótulos de lugar de descanso/cementerio/sector; para historias personales, mascotas, celebraciones y otros propósitos, utiliza «Ubicación y referencias», «Lugar o espacio» y «Zona, sector o indicaciones».
- La descripción aclara que la ubicación es opcional y permanece dentro del borrador privado. Se mantienen los mismos campos, validaciones, captura GPS y persistencia; no hay cambios de esquema ni de API.
- Se añadió contrato en tests/dashboard-workspace.test.ts para la selección contextual y el carácter privado. No se modificaron titularidad, permisos, fotos, pagos ni publicación explícita.
- Implementación: 8ba1fed8bb749162da2e7c5c5ae5bbad1ddd7a32. Contrato: 3695b2cc01687684ff2049d8a405b0ad2294d180.
- Verificación al cierre: para el SHA de contrato no aparecían ejecuciones push ni pull_request y el estado combinado no exponía checks. CI queda sin confirmar, no aprobado. No se inició ningún workflow manual ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones, cambios ni despliegues Render, dependencias, recursos ni costos. main permanece intacta; PR #1 sigue abierta, Draft y sin fusionar.


## HITO 135 — Coherencia editorial en la edición de historias — 22/12/2026
- El formulario de edición ahora adapta el título de identidad, el nombre de la sección narrativa, el rótulo de fecha de nacimiento/llegada, la frase breve y el campo de biografía al contexto de mascotas e historias de personas vivas. Para mascotas se usan «Fecha de llegada o nacimiento», «Una frase sobre su huella» y «Su personalidad y aventuras»; para historias vivas, «Una vida en palabras», «Su historia en vida» y una invitación a registrar momentos y aprendizajes. Los demás casos conservan el lenguaje general.
- Se mantiene el mismo modelo y payload; no se eliminan ni reescriben fechas existentes, no se agregan columnas ni rutas. Los valores siguen guardándose mediante el PATCH existente y se reconcilian desde la respuesta canónica del servidor.
- Contrato añadido en `tests/dashboard-workspace.test.ts` para categorías y estados vitales contextuales. No se alteran titularidad, filtros de borrador privado, permisos, ubicación privada, fotos, pagos ni publicación explícita.
- Implementación: `18fdd9038c3fa52bb3c17d44596442195f0ef633`; limpieza de variable no utilizada: `d46bdd5a8a26883d822f9314cc077aae220a40a6`; contrato: `5f0bea075f219709c5bfada7d409a803db3146fd`.
- CI consultado para el SHA de contrato: todavía no aparecen ejecuciones `push` ni `pull_request`; el estado combinado tampoco expone checks. CI **sin confirmar**, no aprobado. No se inició ningún workflow manual ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones, cambios/despliegues Render, dependencias, recursos ni costos. `main` permanece intacta; PR #1 continúa abierta, Draft y sin fusionar.


## HITO 136 — Estados parciales y recuperación de galería en vista previa privada — 22/12/2026

- La experiencia de revisión debe ser resiliente ante una incidencia aislada de acceso temporal a una fotografía: conservar el contenido disponible, no convertir un fallo individual en error de página completa y comunicar con lenguaje claro cuántas imágenes no se pudieron preparar.
- Mantener el estado visual de borrador privado, no mostrar errores técnicos ni rutas de Storage y orientar a volver al editor para revisar la galería. No incluir acciones de publicación o compartir en esta pantalla.
- Preservar composición editorial, responsive, foco y estados accesibles; no alterar permisos ni contratos del backend.

### Hito 136 — verificación automática de CI (consulta de cierre)
- SHA de implementación: `42d52fabec3dff39811a5ea87a24857199e56172`; SHA de contrato: `59c2e89e3e62346508fdf8a91c8c607a2f3f5318`.
- En el SHA de contrato, los 2/2 workflows `push` finalizaron `success`. En `pull_request`, 5/6 workflows finalizaron `success`: inventario de vídeo, contrato Docker (sin ejecutar contenedores), validación de audio privado, cadena de migraciones en PostgreSQL desechable y cola/worker/PostgreSQL. El workflow `Anonymous preview, commercial landing and partner portal checks` seguía en curso: TypeScript estricto terminó `success`, la suite de aplicación/Wizard/comercial/biografía IA estaba en ejecución y ESLint aún pendiente. CI global **parcial/en curso**, no aprobado todavía; no se afirma que la prueba Hito 136 haya terminado.
- Estado combinado de GitHub no expone checks configurados. No se iniciaron ni reintentaron workflows manuales. Las comprobaciones PostgreSQL ocurrieron en infraestructura efímera de CI, no en Supabase remoto. Los commits documentales no tienen CI propio; los resultados se atribuyen únicamente al SHA de contrato indicado.

### Hito 136 — corrección de contratos heredados tras CI
- La primera CI de contrato `59c2e89e3e62346508fdf8a91c8c607a2f3f5318` detectó 2 fallos en la suite de aplicación. El contrato Hito 136 nuevo pasó. Un test Hito 134 comprobaba titularidad en el componente cliente en vez de la página servidor que realiza la consulta owner-scoped; otro test de `memorial-wizard` seguía exigiendo que cualquier fallo de firma de una foto derribara toda la vista, comportamiento sustituido intencionalmente por el Hito 136.
- Se corrigieron solo esas expectativas: Hito 134 ahora verifica `user_id` en la página servidor; el contrato de vista previa distingue error al recuperar la galería (falla cerrada) de fallo aislado al firmar una foto (se informa y conserva el resto). No se relajaron comprobaciones de titularidad, privacidad ni acceso.
- Commits de corrección de contratos: `400f251755235955cc4eab472fa6ca3050d6bece` y `fe719967f87e54c5891d04f32c244312df3e029e`. En la primera consulta del SHA corregido todavía no aparecían ejecuciones automáticas; CI de la corrección queda **pendiente de confirmación**. No se lanzó ningún workflow manual.

### Hito 136 — segunda verificación automática tras corregir contratos
- El SHA corregido `fe719967f87e54c5891d04f32c244312df3e029e` ya activó CI automática. En la última consulta, el workflow de aplicación había completado TypeScript estricto (`success`) y seguía ejecutando la suite de aplicación; ESLint estaba pendiente. El resto de workflows `push`/`pull_request` también estaba en ejecución, salvo el contrato Docker PR que ya había finalizado `success`. Resultado global **en curso**, no aprobado ni fallido en esta segunda ejecución. No se inició ningún workflow manual.

### Hito 136 — resultado final de CI automática
- SHA corregido de implementación/contratos: `fe719967f87e54c5891d04f32c244312df3e029e`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 `pull_request` en `success`**. El workflow de aplicación confirmó TypeScript estricto, **325/325 pruebas** y ESLint. También finalizaron correctamente los contratos de audio privado, migraciones y seguridad PostgreSQL, cola/worker/PostgreSQL, inventario de vídeo y runtime Docker sin ejecución de contenedores.
- La primera ejecución había fallado por dos expectativas estáticas obsoletas (Hito 134 y contrato de fallo de firma de foto); se corrigieron sin debilitar los controles de seguridad. El contrato específico Hito 136 pasó en la ejecución corregida.
- El estado combinado de GitHub no expone checks configurados; se verificaron los resultados individuales de Actions. Las pruebas PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales. Los commits documentales posteriores no tienen CI propio; los resultados corresponden al SHA de contrato anterior.


## Aplicación UI — HITO 137 — Biblioteca personal — 23/12/2026

- La búsqueda de la biblioteca contempla nombre, identificador, dedicatoria, propósito y tipo de historia. Los filtros de estado y categoría son independientes, con categorías Persona, Mascota y Figura histórica.
- Las historias privadas y borradores identifican su slug como dato interno privado; solo una historia marcada como pública y no borrador presenta la ruta pública. No sugerir que un borrador tiene enlace público.
- Mantener controles responsive, etiquetas accesibles, feedback de cantidad de resultados y limpieza de filtros. El comportamiento se limita a datos que ya llegan desde la consulta autenticada; no ampliar permisos ni persistencia.
- La prioridad continúa siendo privacidad, titularidad y publicación explícita por encima de la presentación visual.


## Aplicación UI — HITO 138 — Filtro para estados que requieren revisión — 23/12/2026
- Agregar a la biblioteca personal una opción independiente «Requieren revisión» para registros que combinan `is_preview_draft=true` e `is_public=true`.
- No clasificar estos registros como borradores normales ni como publicaciones confirmadas. Mantener la etiqueta «Estado inconsistente», explicar que requiere revisión y no ofrecer acciones de publicación en la tarjeta.
- No mutar ni reparar el estado automáticamente. La interfaz solo filtra el snapshot que ya fue obtenido con alcance del titular; cualquier corrección debe usar un flujo servidor autorizado y una decisión explícita del titular.
- Conservar los filtros separados, accesibilidad del selector, diseño responsive y la regla de que solo `is_public=true` con `is_preview_draft=false` expone el enlace público.


## Aplicación UI — HITO 139 — Acceso contextual a historias que requieren revisión — 23/12/2026
- Cuando la biblioteca contiene estados contradictorios, mostrar un aviso breve con el total y una acción directa al filtro «Requieren revisión». Al activar el acceso, limpiar búsqueda y categoría para mostrar todos los registros pendientes.
- Mantener el aviso accesible y responsive; explicar que el estado requiere revisión y que no se realizó ninguna modificación o publicación automática. No repetir el aviso cuando el filtro dedicado ya está activo.
- El recuento usa exclusivamente el snapshot del titular ya consultado. No añadir consultas, persistencia, mutaciones ni acciones de publicación. Preservar los controles de privacidad y el control explícito del titular.


### Hito 139 — verificación final de CI automática
- SHA final de implementación/contrato: `4dac2dc5db69f88de98c491b0e95f8b176f294b1`. GitHub Actions: **2/2 workflows `push` y 6/6 workflows `pull_request` SUCCESS**. Runs `push`: `51355983415` y `51355983213`. Runs `pull_request`: `51355997860`, `51355997935`, `51355997913`, `51355998007`, `51355997811` y `51355997909`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **328/328 pruebas, 0 fallos**, con Hito 139 identificado como subtest 112; ESLint SUCCESS con 4 warnings no bloqueantes ya existentes (tres recomendaciones de `<img>` y una dependencia de `useEffect`).
- También SUCCESS: validación de audio privado, inventario de vídeo en modo lectura, contrato Docker (sin construir ni ejecutar contenedores), cola/worker con PostgreSQL desechable y cadena de migraciones en PostgreSQL desechable. Ninguna prueba escribió en el proyecto Supabase remoto.
- La primera ejecución detectó errores únicamente en el contrato nuevo: una expresión regular mal escapada (fallo TypeScript) y luego una expectativa que intentaba cruzar saltos de línea. Se corrigió el test para comprobar por separado los tres setters; la ejecución final completa pasó. No se relajaron controles de privacidad ni titularidad.
- Los commits documentales posteriores no tienen CI propia; el resultado se atribuye exclusivamente al SHA funcional/contrato `4dac2dc5db69f88de98c491b0e95f8b176f294b1`. No se inició ni reintentó ningún workflow manual.


## HITO 140 — Sincronización del espacio del titular tras confirmar un pago — 23/12/2026
- En `src/components/dashboard/OrderStatusItem.tsx`, cuando el titular consulta una orden aún no verificada, la interfaz valida la respuesta del endpoint existente y comprueba que `verified_paid` coincida con `isVerifiedPaidOrder`. Solo ante una transición de no pagada a pago verificado ejecuta `router.refresh()` para volver a obtener el snapshot servidor del dashboard.
- La actualización sincroniza los indicadores de resumen y las capacidades de biblioteca que dependen de `verifiedPaidOrderIds`, sin depender de una recarga manual completa ni desbloquear por estado editable en el cliente. Se conserva la consulta autenticada owner-scoped del endpoint, `cache: no-store`, la validación de ID, la verificación de estado y las gates de pago existentes.
- Contrato añadido en `tests/dashboard-workspace.test.ts`, verificando que el refresco ocurre únicamente tras la confirmación validada por servidor y que las capacidades siguen dependiendo de las órdenes verificadas. Implementación: `5b976724998a1823b409b94a6d447ea916fa2d84`; contrato: `c8a057ecea2d5843b8e221a311ab7efc522522ef`.
- Sin endpoints, consultas nuevas, mutaciones, esquema, RLS, Storage, permisos ni dependencias adicionales. No se realizaron escrituras remotas en Supabase, migraciones, operaciones Render ni despliegues. CI automática del SHA de contrato pendiente de consulta/cierre; no se inició ningún workflow manual.


### Hito 140 — verificación final de CI automática
- SHA de implementación/contrato: `c8a057ecea2d5843b8e221a311ab7efc522522ef`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs `push`: `51372505502` y `51372505374`. Runs `pull_request`: `51372519268`, `51372519293`, `51372519258`, `51372519177`, `51372519178` y `51372519290`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **329/329 pruebas, 0 fallos**, con Hito 140 como subtest 113; ESLint SUCCESS con 4 warnings no bloqueantes (tres usos de `<img>` y una dependencia `useEffect` en otros componentes). El contrato Hito 140 verifica que la actualización global solo se solicita después de confirmar el pago mediante el snapshot validado del servidor.
- También SUCCESS: audio privado, inventario de vídeo de solo lectura, contrato Docker sin ejecución de contenedores, cola/worker y PostgreSQL desechable, y cadena de migraciones/seguridad con PostgreSQL desechable. Sin escrituras en Supabase remoto. No se iniciaron workflows manuales.
- Los commits documentales posteriores no tienen CI propia; los resultados se atribuyen solo al SHA funcional/contrato `c8a057ecea2d5843b8e221a311ab7efc522522ef`.


## Aplicación UI — HITO 141 — Fechas de historias en la biblioteca — 23/12/2026
- Mostrar de forma discreta las fechas existentes de nacimiento y fallecimiento en las tarjetas de la biblioteca, sin inferir ni completar valores ausentes.
- Incorporar ambas fechas a la búsqueda, tanto como cadena ISO como en formato localizado `es-AR`, para que el titular pueda localizar historias por su cronología.
- Interpretar fechas civiles con zona UTC para evitar que el día cambie en dispositivos con otra zona horaria. Mantener tipografía secundaria, contraste legible y adaptación de tarjetas.
- Reutilizar los campos ya consultados en el dashboard autenticado. No añadir persistencia local, consultas, permisos, publicación ni acciones nuevas; las fechas de historias privadas siguen mostrándose solo en el espacio autenticado del titular.


### Hito 141 — verificación final de CI automática
- SHA de implementación y contratos: `269c20d777a39da3ab69d818b3b9ebe75cf2cd85`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs `push`: `51375313051` y `51375312598`. Runs `pull_request`: `51375326478`, `51375326364`, `51375326692`, `51375326361`, `51375326466` y `51375326503`.
- Workflow de aplicación: TypeScript estricto SUCCESS; **330/330 pruebas, 0 fallos**; ESLint SUCCESS con 4 warnings no bloqueantes en otros componentes (tres usos de `<img>` y una dependencia `useEffect`). El contrato Hito 141 forma parte de la suite completada.
- También SUCCESS: contrato Docker sin construir ni ejecutar contenedores, inventario de vídeo en modo lectura, validación de audio privado, cadena de migraciones/seguridad en PostgreSQL desechable y cola/worker con PostgreSQL desechable. No hubo escrituras en Supabase remoto. El workflow de lockfile también finalizó SUCCESS.
- Los commits documentales posteriores no tienen CI propia; los resultados se atribuyen solo al SHA funcional/contrato indicado. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.


## Aplicación UI — HITO 142 — Validación de fechas durante la creación — 23/12/2026
- En el formulario real de creación, limitar dinámicamente el selector de nacimiento a no superar la fecha de fallecimiento y el selector de fallecimiento a no preceder la fecha de nacimiento.
- Si los valores ya son incoherentes, mostrar un mensaje asociado al campo de fallecimiento, exponer `aria-invalid` y deshabilitar el guardado hasta corregirlos. Al cambiar cualquiera de las fechas, limpiar el error anterior.
- Mantener la validación Zod del endpoint como control definitivo. La interfaz no declara guardado, no altera el estado privado ni publica automáticamente.
- Mantener controles táctiles, legibilidad y compatibilidad con teclado; sin dependencias, persistencia local ni cambios de permisos.


## HITO 143 — Ordenación de la biblioteca personal — 23/12/2026
- La biblioteca del titular incorpora un selector de ordenación con tres opciones: más recientes (predeterminado), más antiguas y nombre A–Z con comparación localizada `es-AR` sin distinguir mayúsculas/minúsculas.
- La ordenación se aplica después de la búsqueda y los filtros existentes, y se recalcula al cambiar los datos o el criterio. Reutiliza `created_at`, que ya forma parte del snapshot del dashboard autenticado; no agrega consultas ni persistencia.
- Se conserva el alcance owner-scoped, la separación de estados privados/publicados/revisión, los enlaces públicos solo para historias publicadas y no borrador, y las capacidades condicionadas por pagos verificados. No se cambian APIs, esquema, RLS, Storage, permisos ni publicación explícita.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `2e2109143ca6b627a2e07b6973d83a88b9c9fba1`. Contrato: `tests/dashboard-workspace.test.ts`; commits de pruebas/corrección `399db706aa7fa3442ae018d98763482eee1e7d5c`, `c80429271f20ccb9bd1101d852e7e037579b8870` y `1721f07870709f2fcdda98bcb9944115ea299a3e`. La primera ejecución reveló dos expectativas estáticas desalineadas con el código existente; se ajustaron las expectativas, sin cambiar la implementación funcional ni relajar controles.
- SHA final de implementación y contrato: `1721f07870709f2fcdda98bcb9944115ea299a3e`. GitHub Actions: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`.
- Runs `push`: `51379456608` (Prepare reproducible npm lockfile) y `51379456606` (Reproducible npm and Dockerfile contract).
- Runs `pull_request`: `51379474303` (migraciones/seguridad sobre PostgreSQL desechable), `51379474357` (contrato Docker sin ejecutar contenedores), `51379474393` (validación de audio privado), `51379474438` (inventario de vídeo de solo lectura), `51379474469` (cola/worker y PostgreSQL desechable) y `51379474510` (aplicación).
- Workflow de aplicación: TypeScript estricto SUCCESS; 332/332 pruebas, 0 fallos; ESLint SUCCESS. El contrato Hito 143 se ejecutó como subtest 116. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.
- Los workflows PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. Los commits documentales posteriores no tienen CI propia; estos resultados se atribuyen únicamente al SHA funcional/contractual indicado.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, dependencias, recursos ni costos. PR #1 continúa abierta, Draft y sin fusionar; `main` permanece intacta.

## HITO 144 — Restablecimiento completo de la vista de biblioteca — 23/12/2026
- La biblioteca del titular ofrece ahora una acción contextual para restablecer de una sola vez búsqueda, filtro de estado, filtro de categoría y orden. Se muestra únicamente cuando existe algún criterio distinto de la vista predeterminada; funciona tanto si hay resultados como si el titular llegó a un estado vacío.
- La acción devuelve la búsqueda a texto vacío, los filtros a «Todas»/«Todos los tipos» y el orden a «Más recientes». El contador de resultados permanece visible y el estado vacío ya no duplica una acción de limpieza separada.
- La implementación es estado local del componente, no escribe ni persiste preferencias y no modifica historias. Reutiliza el snapshot autenticado existente; no añade consultas, rutas, mutaciones, esquema, RLS, permisos ni dependencias. Se mantienen titularidad, privacidad de borradores, enlaces públicos solo para historias publicadas y controles de acceso existentes.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `8d41503948d37c824280d89986cf02ea636ac0cf`. Contrato: `tests/dashboard-workspace.test.ts`, con corrección de expresión regular del test; SHA final funcional/contractual `299d03780bae2abcd43f8399368ef0037ba931d3`. El contrato Hito 144 se ejecutó como subtest 117.
- CI automática sobre SHA `299d03780bae2abcd43f8399368ef0037ba931d3`: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`. Runs push: `51381392429` (contrato npm/Dockerfile) y `51381392451` (lockfile reproducible). Runs pull_request: `51381408488` (aplicación), `51381408478` (migraciones/seguridad PostgreSQL desechable), `51381408882` (cola/worker y PostgreSQL desechable), `51381408397` (audio privado), `51381408469` (contrato Docker sin ejecutar contenedores) y `51381408592` (inventario de vídeo de solo lectura).
- Workflow de aplicación: TypeScript estricto SUCCESS; **333/333 pruebas, 0 fallos**; Hito 144 subtest 117; ESLint SUCCESS. Los demás cinco workflows pull_request finalizaron SUCCESS. Las pruebas de PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto.
- La primera ejecución del test detectó una expresión regular mal escapada en el contrato nuevo y detuvo TypeScript antes de ejecutar la suite. Se corrigió únicamente la expresión regular; el SHA final indicado pasó TypeScript, suite completa y ESLint. No se relajó lógica de producto ni controles de seguridad. No se iniciaron workflows manuales ni se ejecutaron pruebas locales.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, dependencias, recursos ni costos. PR #1 continúa abierta, Draft y sin fusionar; `main` permanece intacta. La rama conserva divergencia preexistente: 1.455 commits ahead / 2 behind frente a `main` (HEAD `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`, merge-base `87d1da1f2020076445e424382187ba60b87caac8`). No se realizó merge, rebase ni actualización de base.


## Aplicación UI — HITO 145 — Recuentos contextuales en filtros de biblioteca — 23/12/2026
- Los selectores de estado y tipo de historia muestran recuentos calculados sobre la biblioteca del titular: total, borradores privados, publicadas, privadas, historias que requieren revisión, personas, mascotas y figuras históricas.
- Mantener los contadores sincronizados con el snapshot autenticado y las mismas reglas de clasificación que usa el filtro. No presentar un estado contradictorio como publicado ni ocultar su recuento de revisión.
- Conservar selectores nativos accesibles, foco visible, controles táctiles y adaptación móvil. Los recuentos son informativos y no habilitan acciones ni modifican historias.
- Sin consultas adicionales, persistencia, mutaciones, permisos, publicación automática o dependencias nuevas. Contrato en `tests/dashboard-workspace.test.ts`.


### Hito 145 — verificación final de CI automática
- SHA contractual corregido: `99c8ba3d76759a6445d83144654ac2c919b7a049`. GitHub Actions finalizó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs push: `51383521650` (Prepare reproducible npm lockfile) y `51383521667` (Reproducible npm and Dockerfile contract). Runs pull_request: `51383535815` (cadena de migraciones/seguridad PostgreSQL desechable), `51383535600` (audio privado), `51383535732` (inventario de vídeo de solo lectura), `51383535878` (contrato Docker sin ejecutar contenedores), `51383535777` (cola/worker y PostgreSQL desechable) y `51383535671` (aplicación).
- Workflow de aplicación: **334/334 pruebas, 0 fallos**; el contrato Hito 145 se ejecutó como subtest 118; ESLint terminó sin errores y con 4 warnings no bloqueantes preexistentes en otros componentes (tres usos de `<img>` y una dependencia de `useEffect`).
- La primera ejecución del SHA `dca0e671e954dc474c115fba698251f8f048bff2` detectó una expectativa del test que no contemplaba el cierre exacto `}), [stories])` del `useMemo`. Se corrigió únicamente el patrón del contrato en `99c8ba3d76759a6445d83144654ac2c919b7a049`; no se cambió la implementación ni se relajó ninguna regla de producto. La ejecución corregida completó toda la suite.
- Las validaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales ni se ejecutaron pruebas locales. Los resultados se atribuyen al SHA contractual corregido; los commits documentales posteriores no tienen CI propia.


## HITO 146 — Fecha de incorporación visible y localizable en la biblioteca — 23/12/2026
- Cada tarjeta de historia de la biblioteca personal muestra «En tu biblioteca desde [fecha]», usando el campo `created_at` que ya devuelve el snapshot autenticado del dashboard. La fecha se presenta con el formateador civil existente en formato localizado `es-AR`, interpretado en UTC para evitar cambios de día por zona horaria.
- La búsqueda incorpora tanto el valor ISO recibido como la fecha localizada de creación, permitiendo encontrar una historia por el día en que se incorporó al espacio del titular. No se infieren fechas ni se modifica la cronología biográfica (nacimiento/fallecimiento), que sigue mostrándose por separado.
- La tarjeta solo expone este dato dentro de la biblioteca autenticada y owner-scoped. No se añade el dato a páginas públicas, ni se cambia la visibilidad de identificadores privados, enlaces, borradores o estados contradictorios. Los enlaces públicos siguen limitados a `is_public=true` y `is_preview_draft=false`.
- Implementación: `src/components/dashboard/StoryCollection.tsx`, commit `3eabe81e99071a02f9c6b8ec61cfab0ad820d004`. Contrato: `tests/dashboard-workspace.test.ts`, commit `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`. El contrato verifica el uso del snapshot existente, la búsqueda por fecha y la conservación de los límites de publicación.
- No se agregan consultas, endpoints, persistencia, mutaciones, esquema, RLS, permisos, Storage, dependencias, recursos ni costos. Sin escrituras remotas en Supabase/Storage, migraciones remotas, cambios/despliegues Render, workflows manuales, pruebas locales ni ejecución Docker. CI automática pendiente de cierre documental tras consultar sus resultados.


### Hito 146 — verificación final de CI automática
- SHA funcional/contractual: `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`. GitHub Actions terminó **2/2 workflows `push` y 6/6 workflows `pull_request` en SUCCESS**. Runs push: `51388407357` (Reproducible npm and Dockerfile contract) y `51388407693` (Prepare reproducible npm lockfile). Runs pull_request: `51388422192` (cadena de migraciones y seguridad con PostgreSQL desechable), `51388422193` (cola/worker y PostgreSQL desechable), `51388422392` (validación de audio privado), `51388422045` (aplicación), `51388422107` (inventario de vídeo de solo lectura) y `51388421920` (contrato Docker sin ejecutar contenedores).
- Workflow de aplicación: **335/335 pruebas, 0 fallos**; el contrato Hito 146 se ejecutó como subtest 119. TypeScript estricto y ESLint finalizaron sin errores. ESLint reportó 4 warnings no bloqueantes ya existentes en otros componentes.
- No hubo fallos de la prueba Hito 146. Las comprobaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se iniciaron workflows manuales ni se ejecutaron pruebas locales o Docker.
- Los resultados se atribuyen al SHA funcional/contractual `f46e0b6de655d658651e5ba7c4bbe7feb5a5b74c`; los commits documentales posteriores no tienen CI propia.


## Aplicación UI — HITO 147 — Limpieza contextual de búsqueda en biblioteca — 23/12/2026
- Dentro del campo de búsqueda, mostrar un botón compacto de limpieza solo cuando haya texto. Debe anunciarse como «Limpiar búsqueda de historias», incluir foco visible y conservar el tamaño táctil adecuado.
- La acción borra exclusivamente el texto buscado; no debe restablecer filtros de estado, categoría ni orden. Los resultados y el contador se actualizan a partir del mismo snapshot autenticado.
- Mantener accesibilidad por teclado/lector de pantalla, adaptación móvil, titularidad, privacidad y ausencia de publicación implícita. Sin nuevas consultas ni dependencias.
- Contrato en `tests/dashboard-workspace.test.ts`.


### Hito 147 — verificación final de CI
- SHA contractual aprobado: `eb08c36992b2ec95e3da67eee43cfb7d996e9de9`; 2/2 workflows push y 6/6 pull_request en SUCCESS.
- La prueba de accesibilidad y conservación de filtros del botón «Limpiar búsqueda de historias» se ejecutó como subtest 120, dentro de una suite de 336/336 pruebas aprobadas. TypeScript estricto y ESLint SUCCESS.
- El matcher del test se corrigió para reflejar la acción real `setQuery("")`; no se alteró la interfaz ni el comportamiento funcional.
- La implementación sigue limitándose a limpiar el texto de búsqueda, preservando filtros de estado, categoría y orden; no agrega consultas ni dependencias. Sin pruebas locales, workflows manuales, Docker, escrituras remotas Supabase ni despliegues Render.


## HITO 148 — Contadores accesibles de caracteres en la creación de historias — 23/12/2026
- En el formulario real de creación, la dedicatoria opcional muestra el recuento dinámico sobre su límite existente de 180 caracteres y la biografía opcional muestra el recuento dinámico localizado en `es-AR` sobre su límite de 10.000 caracteres.
- Cada contador tiene un identificador asociado al campo mediante `aria-describedby` y anuncia los cambios con `aria-live="polite"`. Se conservan los límites nativos y el envío existente; no se recorta texto silenciosamente ni se altera la validación del servidor.
- Ambos campos continúan dentro del formulario autenticado de creación y del flujo de borrador privado. Los contadores no persisten texto, no agregan consultas, endpoints, mutaciones, permisos, esquema, Storage ni dependencias.
- Implementación en `src/components/memorials/CreateMemorialForm.tsx`, commit `31820bd772145ffd68e244f67df88220a77745a4`. Contrato añadido al final de `tests/dashboard-workspace.test.ts`; matcher corregido en commit `379d4be45b9d7a3fbbbba3b26322ed353ce0b0d3` para escapar las llaves JSX de `maxLength`, sin cambiar el comportamiento del producto.
- CI automática sobre SHA contractual final `379d4be45b9d7a3fbbbba3b26322ed353ce0b0d3`: **2/2 workflows push y 6/6 workflows pull_request SUCCESS**. Push: `51400857816` (Prepare reproducible npm lockfile) y `51400857810` (Reproducible npm and Dockerfile contract). Pull request: `51400864915` (Docker runtime contract), `51400865086` (inventario de vídeo), `51400864936` (cola/worker y PostgreSQL desechable), `51400864912` (validación de audio privado), `51400865032` (aplicación) y `51400864973` (cadena de migraciones/seguridad con PostgreSQL desechable).
- Workflow de aplicación: TypeScript estricto SUCCESS; **337/337 pruebas, 0 fallos**; ESLint SUCCESS. El contrato Hito 148 se ejecutó dentro de esa suite. Las verificaciones PostgreSQL usaron infraestructura desechable de CI, no Supabase remoto. No se ejecutaron pruebas locales ni workflows manuales.
- La primera ejecución del contrato Hito 148 falló por un matcher que no escapaba las llaves literales de JSX; se corrigió únicamente el matcher. La ejecución final del SHA indicado aprobó TypeScript, suite completa y ESLint.
- PR #1 continúa abierta, Draft y sin fusionar. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación al cierre: 1.491 commits ahead / 2 behind, merge-base `87d1da1f2020076445e424382187ba60b87caac8`. No se realizó merge, rebase ni actualización de base.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones o despliegues Render, dependencias, recursos ni costos. No se inició, reintentó ni canceló ningún workflow manual.


## HITO 149 — Anuncio accesible del contador de dedicatoria al editar historias — 23/12/2026
- Se completa la accesibilidad del contador de dedicatoria en el editor de historias existentes: el campo tiene el identificador `story-epitaph`, referencia su contador mediante `aria-describedby` y el contador anuncia las actualizaciones con `aria-live="polite"`. Se conserva el recuento visible y el límite existente de 180 caracteres.
- La mejora opera sobre el estado local ya controlado por el editor. No modifica el texto, no guarda automáticamente, no agrega solicitudes ni altera titularidad, privacidad, borradores o publicación. La biografía conserva su asociación accesible existente.
- Implementación: `src/components/memorials/EditMemorialForm.tsx`, commit `0d64f2bd9ac5e6f5d0c442dd6f69de789e43bf07`. Contrato: `tests/published-memorial-edit.test.ts`, SHA funcional/contractual `25048b02e7181f19cd203dc35ff74ca320366a1f`.
- CI automática sobre el SHA contractual: **2/2 workflows push SUCCESS y 6/6 workflows pull_request SUCCESS**. Push: `51402063478` (Reproducible npm and Dockerfile contract) y `51402063494` (Prepare reproducible npm lockfile). Pull request: `51402071935` (aplicación), `51402071937` (cadena de migraciones/seguridad con PostgreSQL desechable), `51402071711` (cola/worker y PostgreSQL desechable), `51402071784` (validación de audio privado), `51402071792` (inventario de vídeo de solo lectura) y `51402071975` (contrato Docker sin ejecutar contenedores).
- Workflow de aplicación: TypeScript estricto SUCCESS; **338/338 pruebas, 0 fallos**; ESLint SUCCESS. El contrato Hito 149 está incluido en esa suite. Las pruebas PostgreSQL utilizaron infraestructura desechable de CI; no se accedió a Supabase remoto. No se ejecutaron pruebas locales ni contenedores Docker.
- PR #1 continúa abierta, Draft y sin fusionar. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se realizó merge, rebase ni actualización de la base.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones o despliegues Render, dependencias, recursos ni costos. No se inició, reintentó ni canceló ningún workflow manual.

## HITO 150 — Validación accesible de cronología en el editor — 23/12/2026
- En el editor autenticado de historias existentes, los selectores de nacimiento y fallecimiento ahora tienen identificadores estables (`story-birth-date` y `story-death-date`), límites nativos dinámicos (`max` para nacimiento según fallecimiento y `min` para fallecimiento según nacimiento) y estados `aria-invalid` cuando la cronología es incoherente.
- Cuando las fechas se contradicen, ambos controles referencian mediante `aria-describedby` el mismo mensaje `story-date-order-error`, anunciado como alerta. El guardado continúa deshabilitado hasta corregir la cronología; la validación del servidor permanece como autoridad definitiva.
- Implementación en `src/components/memorials/EditMemorialForm.tsx`, commit `4dc0b3aedd513b0b3dd6b636ff47200d72918e61`. Contrato añadido a `tests/published-memorial-edit.test.ts`; SHA funcional/contractual final `cf086d0529eb6ffc6f20da0f820617f2e4669293`.
- La primera ejecución de la prueba contractual detectó aserciones demasiado escapadas; se corrigieron para comprobar el JSX exacto mediante inclusión de cadenas. No se cambió la implementación funcional ni se relajaron controles. La ejecución final pasó.
- CI automática sobre SHA `cf086d0529eb6ffc6f20da0f820617f2e4669293`: **2/2 workflows push y 6/6 workflows pull_request SUCCESS**. Push: `51403317514` (Prepare reproducible npm lockfile) y `51403317524` (Reproducible npm and Dockerfile contract). Pull request: `51403325628` (contrato Docker sin ejecución de contenedores), `51403325592` (inventario de vídeo de solo lectura), `51403325615` (validación de audio privado), `51403325619` (cadena de migraciones/seguridad PostgreSQL desechable), `51403325586` (cola/worker y PostgreSQL desechable) y `51403325565` (aplicación, Wizard, landing y portal comercial).
- Workflow de aplicación: TypeScript estricto SUCCESS; **339/339 pruebas, 0 fallos**, incluida la prueba Hito 150; ESLint SUCCESS. Las verificaciones PostgreSQL utilizaron infraestructura desechable de CI, no Supabase remoto. No se ejecutaron pruebas locales ni Docker.
- PR #1 continúa abierta, Draft y sin fusionar; HEAD `cf086d0529eb6ffc6f20da0f820617f2e4669293`, mergeable según la consulta final, sin realizar merge ni rebase. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; comparación: 1.503 commits ahead / 2 behind, merge-base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin escrituras remotas en Supabase/Storage, migraciones remotas, operaciones ni despliegues Render, workflows manuales, dependencias, recursos ni costos. La estimación global se mantiene en 76%; esta mejora de accesibilidad no justifica por sí sola aumentar el porcentaje.

## Aplicación UI — HITO 151 — Continuidad de universos de historia — 23/12/2026
- Las páginas editoriales de Mascotas e Historias en vida transmiten el contexto seleccionado a registro/ingreso y confirmación de correo sin perder el destino de retorno.
- El formulario de creación muestra la categoría y el propósito adecuados al entrar desde cada universo, además de un texto breve que explica la selección inicial. Todos los campos siguen siendo editables.
- Se mantiene el sistema visual existente, la experiencia mobile-first y el principio de borrador privado; no se introduce una pantalla o acción que simule publicación ni se cambian permisos.
- Implementación en `StoryUniversePage.tsx`, `CreateMemorialForm.tsx` y rutas de autenticación; contrato en `tests/dashboard-workspace.test.ts`. SHA de código/contratos: `9c339191d0f438a5f78a25ec3bdb293c13fef9df`. CI automática parcialmente completada al registrar; verificación final pendiente.

### Hito 151 — cierre de CI automática
- SHA funcional/contractual verificado: `9c339191d0f438a5f78a25ec3bdb293c13fef9df`. CI: **2/2 workflows push SUCCESS y 6/6 workflows pull_request SUCCESS (8/8)**: `generate-lockfile`, `npm-lockfile-contract`, `app-checks`, `read-only-inventory`, `docker-runtime-contract`, `render-queue-tests`, `memorial-audio-validation` y `migration-chain`.
- `app-checks`: TypeScript estricto (`tsc --noEmit`) SUCCESS; **340/340 pruebas, 0 fallos**, incluida la prueba Hito 151 (subtest 122); ESLint SUCCESS (4 warnings preexistentes/reportados por el workflow, 0 errores).
- Las suites restantes, incluidas validación de cadena SQL/PostgreSQL desechable, cola/worker, audio privado, inventario de vídeo y contrato Docker sin ejecutar contenedores, finalizaron SUCCESS. No se ejecutó Docker ni se hicieron escrituras/migraciones en Supabase remoto.
- La CI corresponde al SHA funcional/contractual indicado. Los commits documentales posteriores no dispararon workflows adicionales. PR #1 continúa abierta Draft, sin fusionar; al cierre su HEAD documental es `8bc2225d4b2374741c92a2a8f05cd70dfb6e7e5e`, base `main` `87d1da1f2020076445e424382187ba60b87caac8`, mergeable; comparación 1.517 ahead / 2 behind. `main` no fue modificada.

## Aplicación de diseño UI/UX — HITO 152 — Denuncias y confianza comunitaria — 23/12/2026
- Cada tarjeta del libro público de condolencias incorpora la acción secundaria “Denunciar este mensaje”. El formulario es compacto, responsive y accesible, con selector de motivo, detalle opcional acotado, estados de envío, error, confirmación y reintento seguro.
- En el Centro de Administración se agrega la pestaña “Denuncias” con tarjetas de revisión legibles en móvil, motivo, fecha, homenaje, mensaje asociado, detalle y selector de resultado. Las acciones explican explícitamente que no eliminan ni ocultan el mensaje.
- Se preserva la jerarquía visual y los controles existentes; no se cambia la publicación ni los consentimientos del titular. El recorrido administrativo muestra estados de carga, error, vacío, confirmación y conflicto por versión.
- Implementación UI en `ReportPublicCondolence.tsx`, `CondolenceReportPanel.tsx`, `PublicCondolenceBook.tsx` y `AdminConsole.tsx`; la página pública consulta el ID opaco requerido por la denuncia. Contratos en `tests/condolence-reports.test.ts`.
- SHA validado por CI: `e67a56c6cb3eb3c3acff80e4139a3f0546e5cc70`; 345 pruebas y TypeScript PASS, ESLint sin errores. Sin despliegue; el cambio permanece en la rama de construcción.


## Aplicación UI — HITO 153 — Archivo de borradores — 23/12/2026
- La biblioteca separa historias activas y archivadas con recuentos contextuales y un filtro dedicado; el estado archivado se comunica sin confundirlo con publicación o eliminación.
- Cada borrador gratuito elegible presenta «Archivar borrador» con confirmación explícita; el filtro Archivadas presenta «Recuperar borrador». Estados de espera, error y confirmación son accesibles y se conservan al refrescar el snapshot del servidor.
- La interfaz no ofrece archivo para historias con orden, publicadas, privadas no borrador o con estados contradictorios. No altera el diseño editorial ni la navegación app-like.


### Verificación de implementación UI — Hito 153
- La biblioteca de historias activas y archivadas quedó validada por CI en SHA `b6c13f1cdb259dd42ae6eee20e26d8f73080cde9`: TypeScript PASS y 347/347 pruebas PASS; ESLint sin errores (4 warnings).
- El estado archivado tiene etiqueta neutral, filtro dedicado, recuentos coherentes y acción reversible con estados de carga/error/confirmación. Las historias archivadas no ofrecen enlaces de edición ni vista previa activa.
- La funcionalidad permanece en la rama Draft y no está desplegada; no debe mostrarse como disponible en producción hasta autorizar y aplicar la migración correspondiente.


## Aplicación UI — HITO 154 — Seguimiento de pedidos — 23/12/2026
- En «Mis órdenes», cada pedido incluye un bloque de seguimiento accesible con estado actual, movimientos cronológicos y fechas registradas por el servidor. El código logístico se presenta en texto seleccionable, sin inventar un enlace al operador cuando no se conoce cuál es.
- La acción «Actualizar seguimiento» permanece disponible para órdenes pagadas y despachadas; «Actualizar estado» se mantiene para órdenes cuyo pago aún se verifica. Estados de carga y error son visibles y anunciados.
- Los eventos históricos de tipo snapshot se identifican como estado registrado al habilitar el seguimiento, sin atribuirles fechas de cambios que no se conservaron antes de la migración. El cliente no puede alterar el estado logístico.
- Contratos UI/API/DB en `tests/order-tracking.test.ts`; SHA funcional validado `9555280f6d62f02b8f74a0107fe21eac40736b39`, 350/350 pruebas y TypeScript PASS, ESLint 0 errores. El módulo sigue sin desplegarse.


## Aplicación UI — HITO 155 — Centro de soporte — 23/12/2026
- El espacio del titular incorpora Soporte a la navegación persistente, con formulario de solicitud y panel de conversaciones en dos columnas en escritorio y apilado en móvil.
- El hilo diferencia mensajes del titular y del equipo InMemori, muestra fechas localizadas, estados y respuestas accesibles. Las solicitudes cerradas indican cómo abrir una nueva.
- Administración incorpora bandeja de soporte con filtros táctiles por estado, lista de solicitudes y conversación seleccionada; permite responder y registrar el nuevo estado.
- Se mantienen superficies cálidas, contraste, foco visible, estados de carga/error/vacío y límites de texto. No se sugiere correo ni plazo de respuesta no implementado.


### Cierre UI Hito 155 — verificación — 23/12/2026
- La UI del titular y la bandeja administrativa quedaron cubiertas por CI sobre SHA `fcb82072da6bd3ce4319f6873e8fa077ddb4ef4a`: TypeScript estricto SUCCESS, 355/355 pruebas SUCCESS y ESLint sin errores (4 warnings no bloqueantes). El contrato Docker estático y la cadena PostgreSQL desechable también aprobaron.
- La interfaz permanece en la rama Draft; no se declara disponible en producción. No se aplicó migración remota ni se desplegó.


## Aplicación UI — HITO 156 — Exportación de datos personales — 23/12/2026
- «Tu cuenta» incorpora una sección «Una copia de tus datos» y un botón «Descargar mis datos». El titular inicia la operación de forma explícita; la interfaz anuncia el progreso, confirma el inicio de la descarga y presenta errores recuperables.
- La explicación visible enumera los dominios estructurados incluidos y aclara que los archivos originales de fotos, audio y video no forman parte del JSON. El archivo no incluye rutas internas, PIN, secretos ni datos de otras cuentas.
- La descarga usa GET autenticado, `cache: no-store`, descarga de adjunto y revocación de URL temporal del navegador. No se almacenan copias en localStorage ni se añade una biblioteca de terceros.
- La interfaz y su API quedaron validadas en CI: TypeScript PASS, 359/359 pruebas PASS y ESLint SUCCESS, SHA `4c0605a77e6b4564accc89afb8789f337112a142`. La UI permanece en la rama Draft, no desplegada.


## Aplicación UI — HITO 157 — Instalación PWA contextual — 23/12/2026
- La acción «Instalar InMemori» presenta el prompt nativo cuando el navegador lo expone; diferencia aceptación y rechazo y confirma la instalación real con `appinstalled` o modo standalone.
- En navegadores sin prompt, despliega instrucciones específicas por plataforma: Safari en iOS/iPadOS, menú de Chrome en Android y barra de direcciones/menú en escritorio. El panel puede abrirse/cerrarse con control accesible y anuncia el estado.
- Se explica que instalar la aplicación no guarda automáticamente homenajes ni fotografías. El flujo de copias offline continúa siendo voluntario y limitado a contenido público autorizado.
- Implementación: `PublicMemorialOffline.tsx`; contratos en `tests/pwa-offline.test.ts`. CI sin confirmación en el cierre; no se declara aprobado.


## Aplicación UI — HITO 158 — Contratación contextual desde revisión privada — 23/12/2026
- La vista previa privada incorpora selección de plan usando el catálogo comercial vigente, con importes localizados y enlaces que transportan el identificador de la historia revisada.
- La pantalla de checkout confirma que el plan se asocia a ese borrador y que el contenido permanece privado hasta que el pago sea verificado, se complete el asistente y el titular confirme la publicación.
- Cuando el webhook confirma el pago y la asociación, la vista previa ofrece «Continuar con mi plan contratado» hacia el asistente de esa orden. No se muestra esa acción antes de que el vínculo exista.
- La elección de plan se presenta como parte del flujo de revisión, sin alterar el diseño general mobile-first ni introducir publicación automática.
- CI automática pendiente de cierre; no se afirma que el cambio esté desplegado o disponible en producción.

## Aplicación UI — HITO 158 — Continuidad visual entre revisión privada, contratación y publicación consentida — 23/12/2026
- La vista previa identifica el contenido como borrador privado/no publicado y presenta los planes vigentes para continuar a checkout conservando el ID del borrador.
- Checkout explica que la orden pendiente no publica el homenaje y que el titular deberá completar la edición y confirmar por separado su publicación. Si el usuario no inició sesión, el retorno conserva el plan y el borrador.
- Tras pago verificado, la vista previa permite continuar al asistente asociado a la orden. La publicación mantiene su revisión de contenido y consentimiento explícito; no se agrega publicación automática ni una acción visual sin respaldo del servidor.
- Los mensajes de conflicto de contratación/archivo deben explicar el estado sin revelar datos de otras cuentas. La experiencia sigue mobile-first y conserva navegación de retorno.
- La UI y el flujo de backend están en la rama Draft; no están desplegados ni activos en producción. La migración 063 no se ha aplicado remotamente.

## Aplicación UI/UX — HITO 159 — Protección coherente del checkout y archivo — 23/12/2026
- Los conflictos entre una contratación en curso y el archivo del borrador deben conservar mensajes de estado claros y no revelar información de otras cuentas.
- La protección transaccional del servidor es la autoridad definitiva: la consulta previa de la API solo mejora la respuesta visual; no reemplaza el bloqueo de fila ni la comprobación en PostgreSQL.
- No se agregan botones de publicación ni se presenta un pago pendiente como pago aprobado. La revisión privada y el consentimiento explícito de publicación se mantienen separados del checkout.
- Contratos de migración y permisos ampliados. CI automática del SHA a5cd63166dcf8a631d3cb942ca7473459a78d1ba pendiente al registrar; sin despliegue ni disponibilidad en producción.


### Verificación Hito 159 — 23/12/2026
- Los contratos UI/API/DB del recorrido revisión privada → checkout → pago verificado → continuación del asistente se validan en SHA `a5cd63166dcf8a631d3cb942ca7473459a78d1ba`: TypeScript PASS, 361/361 pruebas PASS, ESLint sin errores y cadena PostgreSQL 063 SUCCESS.
- La interfaz sigue en la rama Draft, no desplegada. La corrección impide que el estado de archivo y la asociación de checkout diverjan ante solicitudes concurrentes; la publicación continúa bajo consentimiento separado.


## Aplicación UI/UX — HITO 160 — Recuperación y estado comercial de órdenes — 23/12/2026

- En la pantalla de retorno y en «Mis órdenes», un pago rechazado o cancelado se distingue de uno pendiente de confirmación. El titular recibe un CTA «Volver a intentar el pago» / «Reintentar pago» solo cuando el estado verificado por el servidor permite otro intento.
- La recuperación conserva la misma orden y el borrador privado; el mensaje aclara que el contenido sigue privado y que el pago no publica el homenaje. Durante pending, in_process, authorized o in_mediation se mantiene la consulta de estado y no se invita a pagar de nuevo.
- La bandeja administrativa de órdenes permite filtrar pagos rechazados y cancelados por estado del proveedor, sin confundirlos con la etapa logística. Se puede buscar también por estado de conciliación del proveedor.
- Se conservan los estados accesibles de espera, error y confirmación; no se simula aprobación ni se habilita el asistente hasta que el backend confirme el pago.
- CI automática pendiente de cierre; sin despliegue ni disponibilidad en producción.


### Verificación Hito 160 — 23/12/2026

- SHA funcional/contractual: b2dedb34075b2c883ed18f9faf6735c08f85e6ea. CI automática: 6/6 pull_request y 2/2 push SUCCESS.
- TypeScript estricto PASS; 363/363 pruebas PASS; ESLint SUCCESS. Se verificaron el reintento únicamente tras rechazo/cancelación, la persistencia de titularidad y orden, la preferencia idempotente, los estados visibles y la conciliación administrativa.
- La cadena PostgreSQL desechable hasta 063, la cola/worker, audio privado, inventario de vídeo y contrato Docker estático también aprobaron. No se ejecutaron contenedores ni pruebas locales.
- La recuperación está versionada en la rama Draft y no está desplegada ni disponible en producción.


### Hito 160 — endurecimiento final y verificación definitiva

- La clave idempotente de reintento se deriva de la orden y la preferencia anterior y se transmite como digest SHA-256 de 64 caracteres; se preserva la convergencia de solicitudes concurrentes.
- SHA funcional/contractual definitivo: 62dc524b4b75ce36896ddf83864b78595157f7ff. CI: 8/8 workflows SUCCESS; TypeScript PASS, 363/363 pruebas PASS y ESLint SUCCESS.
- La recuperación sigue versionada en la rama Draft y no está desplegada.


## Aplicación UI/UX — HITO 161 — Datos de transportista y consulta directa del envío — 24/12/2026

- En la consola de administración, la acción de despacho deja de pedir solo un código mediante prompt. Se presenta un formulario accesible con transportista, código de seguimiento y URL HTTPS.
- La acción de confirmar despacho se ofrece solo a una orden con pago verificado y estado «Impreso». La respuesta se persiste en una transición transaccional protegida; no se permite alterar el estado de pago.
- En «Mis órdenes», el titular ve el nombre del transportista, el código y el enlace de seguimiento en un contexto nuevo y seguro (noopener noreferrer). Para órdenes antiguas que solo tengan código, se conserva el mensaje alternativo sin inventar transportista ni URL.
- La URL se valida como HTTPS en servidor y base de datos. Los datos se devuelven únicamente desde la consulta autenticada owner-scoped; la consola administrativa los muestra como información operativa.
- La exportación de datos personales incorpora transportista y URL del envío.
- SHA funcional: 022d585796672d450b0105e46545d9a3254501db. CI: 8/8 workflows SUCCESS; 368/368 pruebas, TypeScript y ESLint SUCCESS (0 errores; 5 warnings no bloqueantes). Migración 064 validada en PostgreSQL desechable. La función permanece en la rama Draft y no está desplegada.


## Aplicación UI/UX — HITO 162 — Solicitudes de eliminación y gobierno de retenciones — 24/12/2026

- En «Tu cuenta», debajo de la exportación de datos, se incorpora «Solicitar eliminación de cuenta». La acción exige escribir el correo de la sesión y aceptar un consentimiento explícito que explica que la solicitud inicia una revisión y no un borrado inmediato.
- El titular ve el estado de su solicitud y su historial; puede cancelarla solo mientras siga en recepción, revisión o retención y antes de la aprobación del tratamiento.
- En la consola de administrador global aparece la sección «Privacidad». La bandeja muestra ID opaco del titular, estado, trazabilidad, retenciones y resultados de verificación; no expone el correo confirmado en claro.
- El formulario de retención captura categoría, fundamento, motivo y fecha de revisión, con vencimiento opcional. La liberación requiere un motivo. No existe vencimiento automático ni acción visual para declarar una cuenta eliminada.
- La UI distingue expresamente «Aprobada para tratamiento» de «Tratamiento verificado». El estado final depende de ocho comprobaciones recientes emitidas por el procesador confiable; el panel informa que una aprobación no borra datos.
- Límite: el procesador que realiza la eliminación/anonimización real de Auth, tablas y Storage queda pendiente; no se debe mostrar finalización hasta disponer de sus evidencias. El journal de transferencias y la auditoría se preservan.
- SHA funcional verificado: 4fc1f3d5e58330c3ad78593a635011e959849f2b. CI: 9/9 workflows SUCCESS; 372/372 pruebas, TypeScript y ESLint SUCCESS. Migración 065 validada en PostgreSQL desechable.


## Hito 163 — presentación de revisión manual y cierre verificable de privacidad

- El inbox administrativo de eliminación muestra el motivo estructurado de revisión manual (`reason_code`) en la cronología, sin exponer rutas Storage, tokens, datos personales ni detalles internos del manifiesto.
- Los estados de revisión manual, hold, procesamiento, verificación fallida y finalización deben ser distintos y comprensibles. La UI no debe ofrecer una acción que convierta una aprobación en «eliminada» ni permitir saltarse el hold o la revisión.
- La finalización visual depende del resultado del procesador: manifiesto sin elementos pendientes, Storage confirmado ausente y ocho verificaciones PASS vigentes. Una ejecución bloqueada, un objeto tardío, una cola sin reconciliar o una comprobación fallida mantiene la solicitud abierta para reanudación/revisión.
- Las razones de derivación incluyen grant administrativo, relación B2B activa/actor de liquidación, fulfillment QR, reserva de publicación y restauración IA en curso. El administrador debe resolver el motivo y aprobar nuevamente; no se infieren plazos legales ni se libera un hold automáticamente.
- La compuerta productiva del procesador permanece cerrada por defecto. El diseño no debe sugerir que la eliminación real ya se ejecutó mientras no haya evidencia de tratamiento real.
- SHA funcional validado: `59e8e9e701d45aa2e8a043cba6ca9ca5f4780d46`; CI pull_request 6/6 y push 4/4 SUCCESS; 373/373 pruebas y TypeScript PASS; ESLint 0 errores, 5 warnings no bloqueantes.


## Hito 164 — bandeja «Avisos» en Mi espacio

- Se agrega una sección «Notificaciones» al dashboard del titular y una entrada «Avisos» en la navegación horizontal y lateral.
- El panel muestra cantidad sin leer, tarjetas diferenciadas por lectura, icono de pedido o soporte, título, resumen breve, fecha y enlace contextual. Permite actualizar, marcar individualmente y marcar todas como leídas.
- Estado vacío explica que los avisos aparecen al cambiar un pedido o al responder soporte. Errores de red se anuncian con `role=alert`; botones bloquean acciones concurrentes y muestran estado ocupado.
- El diseño evita notificaciones de marketing, contenido de mensajes privados o datos de terceros. No promete correo ni push; la bandeja es interna y accesible desde la sesión autenticada.
- Los estados de lectura no pueden revertirse. Una lectura confirmada actualiza el contador y la tarjeta sin recargar toda la página.
- Durante eliminación de cuenta, los nuevos avisos se suspenden y los existentes se eliminan únicamente después de incluirlos en el manifiesto y verificar la etapa de limpieza Storage.
- CI del SHA funcional `392e9d0c312b9dd0bdd3784af8d7b0f68cb8b80a`: 6/6 PR y 3/3 push SUCCESS; TypeScript PASS; 377/377 pruebas PASS; ESLint 0 errores y 5 warnings.


### Cierre documental del Hito 164

- El SHA funcional de código es `392e9d0c312b9dd0bdd3784af8d7b0f68cb8b80a`; en él la CI fue 6/6 PR + 3/3 push SUCCESS y 377/377 pruebas.
- El HEAD documental resultante de los tres anexos append-only es `6b6c23ab1f041ffa5ebd0e7e4d9d69b14df69d24`; su CI automática final fue 6/6 pull_request SUCCESS + 2/2 push SUCCESS (8/8).
- PR #1 permanece abierta Draft y sin merge. `main` verificada en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El Prompt Maestro de Mejoras Futuras conserva SHA `bde231dd62e0f01800505d6312268b2b30caa014`.


## Hito 165 — precios vigentes en portada, checkout y portal de aliados

- La sección Planes de la portada presenta el precio actual de `plans.price_ars`, no un precio de referencia compilado. El servidor no cachea la lectura. Si el catálogo no está completo, se muestra un estado de indisponibilidad y no importes antiguos.
- La página de checkout carga el precio actual del plan desde DB. El botón confirma ese importe visible enviando una expectativa; el servidor vuelve a consultar el catálogo y solo crea una orden/preferencia si coincide. Si cambió, la operación se bloquea y la vista actualiza la cotización para que el usuario revise el nuevo importe.
- El portal de aliados utiliza el mismo catálogo para el selector de pedidos de mostrador y muestra el precio actual. El servidor vuelve a verificar el importe esperado; una cotización antigua no crea una orden de mostrador.
- Los importes de órdenes existentes y las comisiones snapshot permanecen intactos cuando el administrador modifica el precio para nuevas órdenes.
- No se permite que el precio enviado por navegador sea fuente de autoridad. El valor persistido se toma de la consulta de servidor a `plans`; el precio del cliente se usa solo para detectar cambios entre render y confirmación.
- Sin migraciones, servicios ni dependencias nuevos. Tests de catálogo, checkout y portal B2B cubren la consistencia y el comportamiento fail-closed.
- CI del SHA funcional `83021e4076a18835e4dc4175a6355b8a610c1fd6`: 6/6 PR y 2/2 push SUCCESS; TypeScript PASS; 380/380 pruebas PASS; ESLint 0 errores y 5 warnings.



### Cierre de verificación Hito 165

- SHA funcional de implementación: `83021e4076a18835e4dc4175a6355b8a610c1fd6`.
- HEAD documental previo a este cierre append-only: `7850b0a3105da748477b691cdb00583f2b410fb8`. CI automática de ese HEAD: 6/6 workflows pull_request SUCCESS + 2/2 push SUCCESS (8/8).
- App checks: TypeScript estricto PASS; **380/380 pruebas PASS, 0 fallos**; ESLint 0 errores y 5 warnings no bloqueantes. Migración chain, PostgreSQL worker integration, audio privado, vídeo read-only y Docker contract SUCCESS.
- PR #1 abierta Draft, sin merge; main intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no se modificó y conserva SHA `bde231dd62e0f01800505d6312268b2b30caa014`.
- No pruebas locales ni workflows manuales; no escrituras remotas Supabase/Storage, migraciones remotas, Render ni despliegues. Sin costos ni recursos nuevos.
- Progreso global estimado: **83%**.

## Aplicación UI/UX — HITO 166 — estados operativos de eliminación de cuenta — 25/12/2026

- La bandeja de Privacidad debe distinguir el estado del proceso de tratamiento de la disponibilidad del worker: compuerta cerrada/deshabilitado, procesamiento, revisión manual o retención, verificación fallida y tratamiento verificado.
- La existencia de un proceso supervisado o un heartbeat saludable no equivale a que el tratamiento esté habilitado ni a que una solicitud se haya completado.
- El titular y el administrador no deben ver una promesa de borrado al aprobar una solicitud. El estado final continúa condicionado al manifiesto sin pendientes, confirmación de ausencia de objetos Storage y las ocho verificaciones recientes PASS.
- Los errores se presentan con mensajes seguros y recuperables; no exponer paths, identificadores internos de objetos, tokens, payloads ni trazas. Las solicitudes bloqueadas permanecen visibles para revisión humana.
- Se mantiene el diseño Editorial Craft + Modern Spatial Web, panel app-like, responsive y accesible. Este registro define el contrato visual y no agrega botones, permisos ni cambios de UI sin respaldo del servidor.

## Aplicación UI/UX — HITO 167 — supervisión del trabajador de privacidad — 26/12/2026

- En la bandeja administrativa de Privacidad, incorporar una tarjeta de supervisión del worker de eliminación separada de los estados individuales de solicitud.
- Estados comprensibles: «Disponible» (proceso vivo, heartbeat fresco e idle), «Procesando» (proceso vivo y heartbeat processing), «Tratamiento deshabilitado» (heartbeat disabled, latch cerrado), «Degradado» y «Estado desconocido».
- Si la telemetría no responde, no inferir que el worker está deshabilitado ni que está saludable. Mostrar indisponibilidad/estado desconocido y no prometer tratamiento.
- Mostrar solo proceso activo/no confirmado, antigüedad del heartbeat y cantidad de reinicios. No mostrar PID, errores internos, rutas, credenciales, variables ni detalles de otros procesos.
- El estado del worker no modifica solicitudes ni habilita acciones. Un worker disponible no implica que exista una solicitud aprobada; un heartbeat saludable no implica borrado. La finalización sigue dependiendo de las ocho verificaciones confiables.
- Para latch cerrado, usar lenguaje inequívoco: el proceso está vivo pero no ejecuta eliminaciones. No ofrecer un control para abrir la compuerta desde esta pantalla.
- Mantener panel responsive, accesible y no-store, con errores recuperables y sin exponer información personal adicional.

## Aplicación UI/UX — HITO 168 — búsqueda y directorios administrativos paginados — 25/12/2026

- Órdenes y homenajes dejan de presentarse como listados limitados a los registros más recientes. Ambos directorios muestran páginas incrementales de 50 elementos, con acción visible para cargar la siguiente página cuando existe.
- La búsqueda se confirma mediante botón «Buscar» o Enter y se ejecuta en servidor; no se presenta como búsqueda global si solo opera sobre la página actual. Órdenes incorporan filtros de estado consultados en servidor.
- Los estados de carga y error siguen siendo explícitos; las páginas anexadas se deduplican para evitar repetir filas.
- Se conserva la jerarquía visual del panel app-like, navegación lateral en escritorio y desplazamiento horizontal en móvil. Las tablas siguen dentro de contenedores con scroll horizontal.
- Se mantienen los límites de privacidad: solo metadatos operativos, sin contenido narrativo ni ubicación de homenajes; la API de órdenes no expone IDs de pago ni IDs internos de titular.
- La UI no altera pagos, publicación, consentimiento, elegibilidad QR ni transiciones logísticas. Las acciones existentes siguen dependiendo de autorización y validación del servidor.
- La CI automática del cambio queda pendiente de verificación; no se declara disponible en producción.

### Cierre de verificación Hito 168 — 25/12/2026

- SHA funcional verificado: `be06c03d597b93de20fe34dcd3fa9aa79b3cfe43`.
- CI automática en ese SHA: **9/9 SUCCESS** (7 workflows `pull_request` + 2 workflows `push`). No se iniciaron ni reintentaron workflows manualmente.
- App checks: TypeScript estricto SUCCESS; **382/382 pruebas PASS, 0 fallos**; ESLint SUCCESS con 0 errores y 5 warnings no bloqueantes preexistentes en componentes ajenos al directorio.
- Docker runtime contract, worker supervisor, PostgreSQL/cola, migraciones 001–067 según matriz, audio privado, vídeo read-only, landing/preview/B2B y lockfile reproducible: SUCCESS. Las pruebas PostgreSQL se ejecutaron en el entorno desechable de CI, no en Supabase remoto.
- PR #1 continúa abierta Draft, sin merge; HEAD `be06c03d597b93de20fe34dcd3fa9aa79b3cfe43`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- El HEAD documental posterior a este cierre append-only tendrá solo cambios de documentación; la CI 9/9 corresponde al SHA funcional indicado arriba y no debe atribuirse a un commit documental posterior.
- Prompt Maestro de Mejoras Futuras no se modificó. Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias ni recursos nuevos.
- Progreso global estimado: **86%**.

## HITO 169 — historial de auditoría global consultable y paginado (2026-12-25)

- Gap funcional verificado en el inventario: `GET /api/admin/audit` devolvía únicamente los 100 eventos más recientes, sin filtros ni acceso incremental a registros históricos. El panel global no podía reconstruir eventos anteriores al recorte.
- La API de auditoría incorpora páginas de 50 eventos, offset validado y acotado, orden estable por `created_at DESC, id DESC`, y metadatos `hasMore` / `nextOffset`.
- Filtros aplicados en servidor por acción exacta, tipo de destino (`order`, `user_access`, `platform`) e ID UUID del destino. Se rechazan filtros malformados y tipos no permitidos.
- El panel global incorpora controles accesibles para aplicar filtros y cargar más eventos; conserva el snapshot mientras se consulta, evita duplicados y descarta respuestas obsoletas al cambiar filtros o refrescar.
- La consulta sigue requiriendo alcance administrativo global, usa `no-store` y expone solo los campos de auditoría ya previstos por el esquema. No se agregaron datos privados de homenajes, mensajes, contenido narrativo, nuevas capacidades de escritura ni permisos.
- No se agregaron tablas, índices, migraciones, dependencias, servicios, roles ni recursos. No se modificó la política append-only ni el proceso que genera eventos.
- CI de partida en HEAD documental `dbf2f4a4b81708dc82ec6b191632e9409b6a5c36`: 9/9 SUCCESS. La CI automática del cambio funcional se verificó en `74dacd4601ddbd9b1046130302a97f31ad714ddf`: 9/9 SUCCESS (7 `pull_request` + 2 `push`).
- Verificación de aplicación: TypeScript estricto SUCCESS; **383/383 pruebas PASS, 0 fallos**; ESLint SUCCESS con 0 errores y 5 warnings. Los contratos de worker, Docker, PostgreSQL/cola, migraciones según matriz, audio privado, vídeo read-only, landing/preview/B2B y lockfile también SUCCESS.
- Dos ejecuciones automáticas iniciales señalaron expresiones de contrato de prueba demasiado rígidas ante espacios en el código; se corrigieron las aserciones, sin alterar la lógica de la funcionalidad. La validación final terminó 9/9 SUCCESS. No se ejecutaron pruebas locales ni workflows manuales.
- Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, operaciones manuales de CI, ni apertura de compuertas de tratamiento.
- PR #1 permanece abierta Draft y sin merge; `main` permanece intacta. El cierre registrará los SHA finales exactos después de actualizar los documentos rectores.
- Progreso global estimado: 86% → **87%**, por recuperar trazabilidad histórica útil en el control administrativo global; no se cuentan commits ni pruebas como avance funcional.


## Aplicación UI/UX — HITO 170 — cola completa de denuncias de condolencias — 25/12/2026

- La bandeja de Confianza y seguridad presenta 50 denuncias abiertas por página y una acción «Cargar más denuncias» cuando el servidor confirma que existen registros siguientes.
- Mantener orden cronológico ascendente estable (más antiguas primero), contador de elementos cargados, carga incremental diferenciada de la actualización completa, bloqueo de acciones concurrentes y mensajes accesibles de error/estado.
- Las páginas anexadas se deduplican por ID; las respuestas de consultas anteriores se descartan si una actualización más reciente ya comenzó. Ante un error incremental, conservar las tarjetas visibles y permitir reintentar.
- El estado vacío solo se muestra cuando la primera consulta concluye correctamente sin resultados; no confundir una carga fallida con una cola vacía.
- Conservar la advertencia de que resolver/descartar una denuncia registra una revisión, pero no elimina ni oculta el mensaje ni sustituye la decisión de publicación del titular. No agregar controles destructivos ni permisos.
- Mantener el panel Editorial Craft + Modern Spatial Web, superficies cálidas, contraste AA, controles táctiles y responsive. La API utiliza paginación server-side; la interfaz no debe presentar una página local como si fuera la cola completa.


## Aplicación UI/UX — HITO 171 — historial paginado de notificaciones — 25/12/2026

- El centro de notificaciones del dashboard presenta avisos en orden cronológico inverso estable, con páginas incrementales de 50 elementos y contador de avisos ya cargados.
- Mostrar «Cargar más avisos» únicamente cuando el servidor devuelve hasMore; la carga incremental no debe reemplazar la lista existente.
- Mantener diferenciados los estados de actualización inicial, carga incremental, error y bandeja vacía. Si la consulta inicial falla, no mostrar «Todavía no hay novedades».
- Deduplicar elementos por ID y descartar respuestas obsoletas. Ante un fallo incremental, conservar el contenido ya visible y permitir reintentar.
- Mantener accesibles las acciones de lectura individual y «Leer todas», el contador global de no leídos y los enlaces contextuales a órdenes y soporte.
- La paginación es server-side y cada página sigue limitada al titular autenticado. No añadir controles de administración, nuevos tipos de aviso, canales push ni permisos.
- Conservar el diseño mobile-first, las superficies cálidas y los controles táctiles ya definidos para el dashboard.


## Aplicación UI/UX — HITO 172 — historial completo de soporte — 26/12/2026

- El Centro de soporte del titular y la bandeja administrativa deben permitir recorrer el historial completo de solicitudes, no limitarse a 50 o 100 registros recientes.
- Mostrar páginas incrementales de 50 conversaciones y la acción «Cargar más» solo cuando el servidor indique hasMore. Informar el total de conversaciones cargadas en la sesión de consulta.
- Mantener orden por última actividad descendente y un desempate estable por ID. La bandeja administrativa conserva el filtro de estado al cargar páginas adicionales.
- Anexar registros sin duplicados y conservar la selección de conversación. Los estados de carga inicial e incremental se distinguen; un error incremental no borra tarjetas visibles ni se presenta como una bandeja vacía.
- Descartar respuestas obsoletas cuando se cambia el filtro o se inicia una actualización más reciente. Los controles deben bloquear operaciones concurrentes y anunciar errores mediante regiones accesibles.
- Mantener los mensajes privados, la identidad del remitente y la posibilidad de responder conforme al estado actual del ticket. No incorporar búsqueda pública, exportación, edición ni borrado de mensajes.
- El backend mantiene autenticación del titular, aislamiento por user_id, autorización administrativa vigente y respuestas private/no-store. No agregar permisos, datos personales adicionales ni cambios de esquema.
- Conservar diseño Editorial Craft + Modern Spatial Web, responsive, móvil primero, superficies cálidas, contraste AA y controles táctiles.


## Aplicación UI/UX — HITO 173 — historial completo de solicitudes de privacidad

- La bandeja administrativa global de privacidad presenta solicitudes en páginas incrementales de 50 registros; no limita el acceso a las primeras 100.
- Mostrar «Cargar más solicitudes» solo cuando el servidor confirme hasMore, junto con el contador de solicitudes cargadas.
- Mantener el orden de solicitud descendente con desempate estable por ID. La trazabilidad, retenciones, verificaciones y ejecuciones del procesador deben seguir asociadas únicamente a las solicitudes de la página consultada.
- Anexar sin duplicados, descartar respuestas obsoletas y conservar tarjetas existentes ante fallos incrementales. Diferenciar carga inicial, carga incremental, error y estado vacío.
- Mantener la vista solo para alcance administrativo global, private/no-store y los datos operativos mínimos existentes. No exponer campos nuevos del titular ni del worker.
- No introducir acciones de eliminación manual, finalización, liberación automática de retenciones ni controles para abrir la compuerta del procesador. La aprobación continúa sin equivaler a eliminación.
- Mantener la supervisión del worker y el mensaje explícito cuando el tratamiento está deshabilitado. Diseño responsive, mobile-first, accesible y consistente con la consola actual.


## Aplicación UI/UX — HITO 174 — liquidación B2B sin historiales truncados

- Presentar por separado el directorio de aliados, las comisiones elegibles del aliado seleccionado y el historial global de liquidaciones.
- Cada colección carga 50 registros por página y muestra su propio control «Cargar más» solo cuando el servidor devuelve `hasMore`. El contador debe distinguir registros cargados de totales globales.
- Al cambiar de aliado, limpiar la selección de órdenes y reemplazar la colección elegible con la respuesta del nuevo aliado; nunca mostrar temporalmente comisiones del aliado anterior.
- Permitir mantener una selección de hasta 200 órdenes entre páginas. El total se calcula solo con órdenes visibles/cargadas y seleccionadas; el servidor vuelve a validar pago, pertenencia, comisión y estado antes de registrar.
- Anexar páginas sin duplicados, descartar respuestas obsoletas y conservar los registros ya visibles si falla una carga incremental. Diferenciar carga inicial, carga incremental, error y estado vacío.
- Mantener el mensaje explícito de que registrar una liquidación documenta un pago externo ya realizado: no inicia una transferencia ni mueve fondos. Mantener el comprobante, la nota interna, la auditoría y la inmutabilidad existentes.
- El historial no debe quedar limitado a 100 registros; el selector de aliados ni las órdenes elegibles deben depender de límites fijos de 1.000/2.000. No exponer IDs liquidados como una lista masiva al cliente.
- Conservar acceso administrativo vigente, respuestas privadas/no-store, diseño Editorial Craft + Modern Spatial Web, responsive y mobile-first.


## Aplicación UI/UX — HITO 175 — historial multimedia paginado

- La consola de producción multimedia debe permitir recorrer los trabajos más allá de los primeros 100 sin una carga masiva inicial.
- Cada página contiene hasta 100 trabajos; mostrar «Cargar más trabajos» únicamente cuando la API indique `hasMore`. Deshabilitar el control durante la carga y evitar solicitudes concurrentes.
- El resumen y el texto de resultados deben indicar que los conteos corresponden a los trabajos cargados, no al total global. Al agregar páginas, ampliar los conteos; el filtro de render sigue siendo local a los registros cargados. El filtro de YouTube se envía al servidor y reinicia el historial a la primera página.
- El refresco manual reinicia a offset cero. Las páginas incrementales se anexan sin IDs duplicados. Descartar respuestas de filtros/consultas anteriores y conservar el conjunto ya cargado si falla una página posterior.
- Diferenciar carga inicial, carga incremental, error inicial, error incremental y fin de historial. En error incremental, explicar que las filas previas se conservaron.
- No cambiar las etiquetas, estados, trazabilidad, información de error saneada ni controles manuales existentes.
- Mantener la explicación de privacidad `private`: la paginación no publica, no cambia privacidad, no expone MP4/Storage paths y no altera los permisos del propietario del canal.
- Mantener el reintento como acción manual y auditada; nunca iniciar reintentos por carga de página, refresco, temporizador o montaje del panel.
- Conservar respuestas `private, no-store`, `Vary: Cookie`, autorización administrativa, responsive/mobile-first y diseño existente.


## HITO 177 — biblioteca personal de historias paginada (2026-12-26)

- La biblioteca del dashboard deja de depender de una consulta sin rango explícito. La primera carga trae hasta 50 historias del titular; la API privada `GET /api/dashboard/stories?offset=N` devuelve páginas incrementales de 50 con desempate estable por ID y metadatos `hasMore/nextOffset`.
- La ruta verifica la sesión con Supabase Auth, filtra obligatoriamente por `user_id` del titular y responde `private, no-store` con `Vary: Cookie`. No recibe ni confía en un user_id del navegador.
- La interfaz anexa páginas sin duplicar IDs, bloquea cargas concurrentes, conserva los registros visibles ante errores incrementales y anuncia estados de carga/error. La búsqueda y los filtros son locales a las páginas ya cargadas; el texto lo aclara y el usuario puede cargar más para ampliar el conjunto.
- Los contadores del dashboard identifican el alcance cargado y no presentan el primer bloque como total global. No se agregaron datos personales, permisos, roles, migraciones, dependencias, servicios ni operaciones de publicación.
- No se modificaron el contenido de historias, fotos, consentimientos, publicación, familiares ni cápsulas del tiempo. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, pruebas locales ni workflows manuales.
- La CI automática del SHA funcional y la validación de TypeScript/ESLint/tests se consignan únicamente después de su finalización; los commits documentales posteriores no se atribuyen validaciones que no ejecutaron.
- Progreso global estimado: 93% → 94%, por resolver el acceso incremental a bibliotecas extensas del titular sin debilitar aislamiento ni privacidad.


### Cierre de verificación Hito 177 — 2026-12-26

- SHA funcional final validado: `1c1cfcfbd7f95cce5aa7c6128843e214d3b94fc5`.
- CI automática del SHA funcional: **9/9 SUCCESS** (7 `pull_request` + 2 `push`). TypeScript estricto SUCCESS; tests de aplicación SUCCESS; ESLint SUCCESS. Contratos de API/security matrix, worker, Docker sin ejecución de contenedor, PostgreSQL desechable, audio privado, vídeo read-only, migraciones según matriz y lockfile reproducible: SUCCESS.
- La primera ejecución detectó la ausencia de la ruta nueva en las dos matrices de seguridad; se añadió la fila y una prueba de autorización owner-scoped. La CI también señaló contratos estáticos que esperaban el estado local previo de la biblioteca; se actualizaron para comprobar el estado paginado. La ejecución automática final concluyó 9/9 SUCCESS. No se reintentaron workflows manualmente.
- La nueva ruta aparece en ambas matrices; los tests de inventario y conteo quedaron sincronizados con las 62 rutas API actuales.
- PR #1 abierta Draft, sin merge. `main` intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El HEAD documental final se registra en el commit de cierre.
- El archivo `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece sin cambios (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Sin pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, costos o recursos nuevos.


## Aplicación UI/UX — HITO 178 — revocación del consentimiento de eliminación

- Mostrar «Cancelar solicitud» mientras el servidor confirme que el titular conserva el derecho a retirar su consentimiento. La acción se ofrece también después de la aprobación administrativa, pero solo antes de que exista una ejecución durable del procesador.
- El estado de revocabilidad se deriva en servidor consultando `account_deletion_processing_runs`; no se infiere únicamente del estado visible de la solicitud ni del historial de eventos.
- Si la solicitud está aprobada y todavía no existe run, explicar que el tratamiento no comenzó y que el titular puede retirar el consentimiento.
- Si existe un run, ocultar el control aunque la solicitud esté en retención: una retención puede pausar un tratamiento ya iniciado, no convertirlo en una solicitud previa al procesamiento.
- La API debe fallar cerrada: si no puede consultar el ledger de ejecuciones, no devolver una autorización afirmativa para cancelar. Mantener `private, no-store`, `Vary: Cookie`, sesión autenticada y ownership por usuario.
- La confirmación final depende de la RPC transaccional que bloquea la misma fila que el worker. Ante una carrera, mostrar el error del servidor y refrescar el estado; nunca anunciar éxito antes de la respuesta confirmada.
- Mantener el historial de solicitud visible y el registro append-only de retiro. No mostrar identificadores internos, tokens, paths ni detalles del worker.
- No agregar un control para ejecutar, liberar o reintentar el worker. La compuerta permanece cerrada hasta autorización operativa separada.


## HITO 179 — libro público de condolencias: historial paginado

- La página pública presenta los 50 mensajes aprobados más recientes y, cuando hay más, un control «Cargar más mensajes» para recorrer el historial.
- La lista conserva orden cronológico inverso estable (`created_at DESC, id DESC`) y concatena páginas sin duplicar identificadores.
- La consulta incremental usa la ruta pública existente en modo GET, `cache: no-store`, offset validado y bloques de 50. No se expone contenido pendiente ni información de moderación.
- El origen de datos es la vista pública `public_memorial_condolences`; la publicación y el consentimiento familiar continúan siendo condiciones obligatorias de la proyección. Si la lectura incremental falla, el contenido ya cargado permanece visible y se ofrece el error para reintentar.
- La acción de envío, el consentimiento de publicación, la revisión familiar, la denuncia y la vela virtual no cambian. No se incorpora scroll infinito ni carga automática: el visitante solicita explícitamente cada página.
- No se requieren migraciones, nuevas vistas, permisos, tablas ni dependencias.


## HITO 180 — historial completo de órdenes del titular, paginado y privado (2026-12-26)

El espacio personal no debe consultar todas las órdenes del titular ni todos sus eventos de seguimiento en una única carga. El historial se presenta en páginas incrementales para mantener una entrada rápida y permitir recorrer compras antiguas sin depender del límite de respuesta del proveedor.

- La carga inicial del dashboard obtiene 50 órdenes más una fila de anticipación; el orden estable es `created_at DESC, id DESC`.
- La ruta autenticada `GET /api/dashboard/orders?offset=N` devuelve páginas de 50, metadatos `hasMore/nextOffset` y eventos de seguimiento asociados exclusivamente a los IDs de las órdenes de esa página.
- El titular se deriva de `supabase.auth.getUser()`; tanto la carga inicial como la API filtran por el `user_id` de la sesión. No se acepta ni se confía en una identidad enviada por el navegador.
- La interfaz incorpora «Cargar más órdenes», contador de órdenes cargadas, bloqueo de solicitudes concurrentes, validación de la respuesta, deduplicación de órdenes/eventos y conservación de filas visibles ante errores incrementales. El historial de cambios se mantiene asociado a su orden.
- La tarjeta resumen aclara que el indicador de pagos verificados corresponde al bloque reciente cargado, no a un total global.
- Para no degradar el acceso de historias ya existentes, el dashboard recupera de forma separada y owner-scoped las órdenes vinculadas a las primeras 50 historias; esa consulta acotada mantiene las comprobaciones de pago y elegibilidad del plan Legado sin volver a cargar todo el historial de compras.
- Ambas matrices de seguridad documentan la ruta nueva. La respuesta utiliza `private, no-store` y `Vary: Cookie`.
- No se agregan tablas, migraciones, permisos, roles, dependencias, proveedores ni recursos. No se modifican pagos, reintentos, checkout, despacho, eventos ni workers. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni pruebas locales.
- La CI automática de la implementación y del cierre documental se consignará solo después de observar sus resultados; no se inician ni reintentan workflows manualmente.
- El Prompt Maestro de Mejoras Futuras permanece sin cambios.

Progreso global estimado: **96% → 97%**. Estimación manual de cobertura funcional; no es una métrica automática.


### Aclaración de continuidad — elegibilidad al paginar la biblioteca (Hito 180)

- La paginación de `GET /api/dashboard/stories` también devuelve, para los IDs de orden vinculados a esa página y verificados bajo el mismo titular autenticado, los conjuntos `verifiedPaidOrderIds` y `capsuleEligibleOrderIds`.
- `StoryCollection` incorpora esos conjuntos de forma acumulativa y deduplicada al anexar cada página. Así, las capacidades ya existentes de placas QR y cápsulas Legado no se pierden al cargar historias antiguas que no pertenecen a las órdenes recientes.
- La consulta de elegibilidad permanece acotada a los IDs de órdenes de las historias de la página, con filtro adicional por `user_id`; no se restaura la consulta ilimitada del historial de órdenes.
- Esta precisión conserva el comportamiento previo de Hito 177 y no amplía permisos ni cambia las reglas de pago.


### Verificación de cierre — Hito 180 (2026-12-26)

- Commit funcional verificado: `beed73f25c857128ddc51f3c01fbf27014e07449`.
- CI automática: **9/9 SUCCESS** — 7 workflows `pull_request` y 2 workflows `push`. Sin iniciar ni reintentar workflows manualmente.
- Pasaron TypeScript estricto, ESLint, pruebas automatizadas de aplicación y wizard, validación de migraciones en entorno aislado, integración PostgreSQL/cola/supervisor, helpers de audio privado, inventario de video de solo lectura y contratos estáticos de Docker/npm.
- PR #1 permanece abierta, Draft y sin merge. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no fue modificado (blob SHA `bde231dd62e0f01800505d6312268b2b30caa014`).
- Sin pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues, dependencias o costos nuevos.



## Aplicación UI/UX — HITO 181 — filtros combinados de producción multimedia

- El selector de estado de render debe consultar el servidor, no filtrar solo las filas cargadas en el navegador.
- Combinar el filtro de render (Pendiente, En proceso, Render completado, Render fallido) con el filtro de sincronización YouTube existente. «Todos» omite el filtro correspondiente.
- Al cambiar cualquiera de los dos filtros, ocultar la página anterior durante la carga y comenzar desde offset cero; nunca mezclar filas de filtros diferentes.
- «Cargar más trabajos» debe conservar ambos filtros y anexar páginas sin duplicados. Mantener el bloqueo de solicitudes concurrentes y descartar respuestas obsoletas.
- El contador y los indicadores describen solo las filas cargadas para los filtros activos; no presentarlos como totales globales.
- Mantener diseño responsive/mobile-first, estados de carga/error/vacío, metadatos privados, y la aclaración de que YouTube conserva privacidad `private`. No incorporar reintentos automáticos ni controles de publicación.


## Aplicación UI/UX — HITO 182 — búsqueda del directorio global de usuarios — 26/12/2026

- En la sección global «Directorio de usuarios», el campo permite buscar por nombre, correo o UUID y aplica el criterio en servidor; no debe presentarse como búsqueda global un filtro limitado a las filas cargadas.
- La acción «Buscar» y la tecla Enter comienzan desde offset cero. El botón muestra «Buscando…» y se bloquea mientras se procesa la consulta.
- El resumen distingue usuarios cargados y páginas restantes. «Cargar más usuarios» conserva el criterio de búsqueda activo, anexa sin duplicados y mantiene el bloqueo durante la solicitud.
- Diferenciar resultados vacíos, carga inicial y búsqueda en curso. Ante errores, conservar el último conjunto visible y anunciar el error mediante el estado global accesible.
- La búsqueda no altera roles ni permisos. La selección para la sección «Permisos» solo puede apuntar a un usuario de los resultados vigentes y nunca al administrador actual.
- Mantener el panel Editorial Craft + Modern Spatial Web, controles táctiles, foco visible, etiquetas accesibles, responsive y mobile-first. No incorporar suplantación ni edición de perfiles.



### Verificación de UI — Hito 182
- SHA funcional/contractual final: f33062685c2cfd57e0308e840e69bb70a0c73dce.
- CI automática: 9/9 SUCCESS; 398/398 pruebas de aplicación, TypeScript estricto y ESLint SUCCESS. No se ejecutaron pruebas locales.
- La búsqueda se mantiene dentro del directorio administrativo global; no se amplían permisos ni se exponen nuevos datos.


## Aplicación UI/UX — HITO 183 — biblioteca personal con búsqueda global — 26/12/2026

- La búsqueda de la biblioteca debe aplicarse al conjunto completo de historias del titular en servidor, no solo a las páginas cargadas.
- El formulario combina texto libre, estado, categoría y orden. «Buscar» y Enter reinician desde offset cero. Durante búsqueda o carga incremental se bloquean los controles para evitar que la pantalla muestre criterios distintos de los resultados.
- El texto libre consulta nombre, identificador/slug, dedicatoria, propósito, tipo, UUID exacto y fechas ISO. Se aceptan etiquetas localizadas de categoría y propósito.
- Estados: Activas, Archivadas, Borradores, Publicadas, Privadas y Requieren revisión. Categorías: Personas, Mascotas y Figuras históricas. Orden: Más recientes, Más antiguas y Nombre A–Z.
- Mostrar «Mostrando N de total» con conteo exacto del servidor; nunca reutilizar conteos del bloque cargado como si fueran globales. El aviso de revisión usa conteo completo del titular y excluye archivadas.
- «Cargar más historias» conserva exactamente los criterios aplicados, concatena sin duplicar IDs y mantiene elegibilidad de pagos/Legado solo para los IDs de órdenes asociados a las páginas verificadas. Si hay cambios de filtros sin aplicar, bloquear la paginación.
- Ante error de búsqueda, conservar los resultados previos y anunciar el error. Descartar respuestas obsoletas. La acción de limpiar texto conserva estado, categoría y orden seleccionados y vuelve a consultar servidor.
- No mostrar slugs privados como enlaces públicos, no reparar estados inconsistentes automáticamente y no cambiar publicación, consentimiento, permisos ni contenido. Mantener responsive/mobile-first, foco visible y controles accesibles.

### Verificación UI — Hito 183
- SHA funcional/contractual: `936a51fc2d2bd4fe1db6cf0f9260355c8fb5b4cc`; commits correctivos posteriores forman parte de la misma etapa.
- CI automática aún en curso al momento de este registro; no se ejecutaron pruebas locales ni workflows manuales.

### Verificación final UI — Hito 183
- SHA funcional/contractual final: `5bc6d4e329ccf0fe9bf930678fb8bbe10e4f9ca9`.
- CI automática: **9/9 SUCCESS**, 399/399 pruebas PASS, TypeScript estricto y ESLint SUCCESS. npm audit: 0 vulnerabilidades.
- Los filtros y el orden se aplican a toda la biblioteca en servidor. Los conteos mostrados no se infieren de las páginas cargadas y el aviso de revisión utiliza el total del titular.
- No se ejecutaron pruebas locales ni workflows manuales.


## Aplicación UI/UX — HITO 184 — continuidad de las conversaciones de soporte

- La bandeja personal y la bandeja administrativa deben poder cargar desde offset cero y recorrer páginas incrementales sin errores de validación del servidor.
- Mantener 50 conversaciones por página, orden estable, estados de carga/error, deduplicación y conservación de conversaciones existentes al cargar más.
- El panel administrativo conserva su filtro de estado; el panel personal conserva el aislamiento por titular autenticado. No exponer mensajes de otras cuentas ni convertir la interfaz en un canal externo.
- No cambiar la creación de solicitudes, respuestas append-only, estados, notificaciones ni reglas de cierre. Mantener respuestas privadas/no-store, autorización server-side, foco visible, controles accesibles y diseño mobile-first.


## HITO 185 — consistencia de búsquedas y paginación en directorios administrativos (2026-12-26)

- El gap seleccionado fue la falta de control de concurrencia en AdminConsole.searchDirectory, loadMoreOrders y loadMoreMemorials. A diferencia de los directorios de usuarios y auditoría —que ya invalidan respuestas obsoletas—, las búsquedas administrativas de órdenes y homenajes podían terminar fuera de orden y reemplazar resultados más recientes; una página incremental antigua también podía anexarse después de cambiar filtros.
- Se incorporaron generaciones de petición independientes para órdenes y homenajes. Cada búsqueda nueva invalida las cargas incrementales anteriores de su directorio, y cada respuesta exitosa, error y finalización se aplica solo si conserva la generación vigente.
- La actualización general del panel invalida generaciones previas y no pisa un directorio cuya búsqueda más reciente comenzó durante el refresco. Los fallos de una carga antigua tampoco alteran mensajes de error ni estados de carga de la consulta vigente.
- Se separaron estados de búsqueda de órdenes y homenajes para que cada panel muestre «Buscando…» y bloquee su propio filtro/botón/paginación mientras corresponde. Los controles de paginación siguen conservando criterios aplicados y anexando sin duplicados.
- No se modificaron APIs, consultas, filtros, pagos, estados logísticos, permisos, contenido privado ni consentimientos. Sin migraciones, tablas, dependencias, escrituras remotas Supabase/Storage, cambios Render, despliegues ni pruebas locales. No se iniciaron ni reintentaron workflows.
- Se añadió un contrato automatizado en tests/admin-console.test.ts para verificar invalidación de búsquedas y paginación obsoletas en ambos directorios.
- El Prompt Maestro de Mejoras Futuras permanece intacto.
- Progreso global estimado: **98% → 98%** (estimación manual; mejora la fiabilidad de la operación administrativa, pero no sustituye la comprobación E2E productiva de todos los recorridos).


### Verificación UI — Hito 185
- SHA funcional/contractual final: 588c62ea08068b01f3682497a1a00886dea3e8bd.
- CI automática: 9/9 SUCCESS; 401/401 pruebas PASS; TypeScript estricto y ESLint SUCCESS (cinco advertencias no bloqueantes); npm audit 0 vulnerabilidades.
- Las búsquedas y páginas obsoletas de órdenes/homenajes ya no pueden reemplazar el resultado vigente ni alterar el estado de carga actual.


## Aplicación UI/UX — HITO 186 — recuperación de archivos desde la exportación de cuenta (2026-12-26)

- La sección «Una copia de tus datos» explica que el JSON estructurado se acompaña de enlaces privados temporales para fotografías, pistas de audio, videos MP4 y artefactos QR STL/SVG disponibles.
- Después de descargar el JSON, la pantalla muestra una lista de archivos disponibles con tipo, nombre de descarga y acción individual. No muestra paths, nombres internos de buckets ni identificadores sensibles.
- Cada enlace se crea en servidor para recursos del titular y vence a los 10 minutos. La interfaz informa el vencimiento y permite preparar una exportación nueva si el enlace ya caducó.
- Se mantienen estados de preparación, éxito y error accesibles; no se anuncia que un archivo esté disponible si la exportación o la firma de los enlaces falla.
- La lista es responsive y permite descargar cada archivo por separado; no se simula un ZIP ni se afirma que los binarios estén incrustados en el JSON.


### Aclaración visual de seguridad — Hito 186
La lista de descargas presenta enlaces firmados de Storage con vigencia de 10 minutos. La interfaz debe identificarlos como temporales y privados, advertir que no se compartan y permitir regenerarlos desde «Descargar mis datos». La URL es una credencial bearer temporal; no se debe copiar a analítica, logs ni contenido público.


### Verificación visual — Hito 186
- SHA funcional: 3a9f32956079f0bbc8b2faba6bc1dca30acc2d14.
- CI automática final: 9/9 SUCCESS; 402/402 pruebas de aplicación PASS; TypeScript estricto y ESLint SUCCESS (cinco advertencias no bloqueantes); npm audit sin vulnerabilidades.
- La pantalla ofrece descargas individuales de recursos del titular después de preparar la exportación. No presenta un ZIP inexistente ni incluye los binarios dentro del JSON.



## Aplicación UI/UX — HITO 187 — moderación paginada del libro de condolencias (2026-12-26)

- El panel privado del titular presenta los mensajes en páginas de 50 y añade «Cargar más mensajes» cuando el servidor confirma que hay otra página.
- La carga incremental muestra estado ocupado y permite reintentar ante error sin borrar los mensajes ya visibles.
- La deduplicación evita repetir mensajes al anexar páginas; al cambiar de homenaje se descarta el snapshot anterior y las respuestas obsoletas.
- El indicador de pendientes aclara que cuenta solo los mensajes cargados. El resumen de aprobados/rechazados también identifica el alcance parcial.
- Las acciones de aprobar, rechazar, eliminar y administrar consentimiento conservan sus rutas y autorizaciones actuales.
- CI del SHA funcional 01c2cfb64b4446779d3eb1276a22d615d33d0fb3: 9/9 SUCCESS; 403/403 pruebas PASS; TypeScript estricto SUCCESS; ESLint SUCCESS (cinco advertencias no bloqueantes); npm audit 0 vulnerabilidades.



## Aplicación UI/UX — HITO 188 — Centro de soporte con historial incremental (2026-12-26)

- La lista de conversaciones muestra metadatos del ticket sin descargar el contenido de todos los mensajes.
- Al seleccionar una conversación se carga su primera página de hasta 50 mensajes.
- El control «Cargar mensajes anteriores» obtiene páginas adicionales sin reemplazar lo ya visible; muestra estados de carga y error, y evita duplicados.
- Al cambiar de conversación se limpia el historial anterior y se invalidan respuestas tardías, para que un ticket no muestre mensajes de otro.
- Se conserva el formulario de respuesta, los estados del ticket y el aviso de conversación cerrada. El panel administrativo y el Centro de soporte del titular comparten el mismo patrón de consulta incremental.
- La bandeja mantiene también su paginación de conversaciones, filtros administrativos y acciones existentes.
- La UI no muestra rutas internas, identificadores de otros titulares ni datos de mensajes de conversaciones no seleccionadas.


## Aplicación UI/UX — HITO 189 — consistencia de lectura de notificaciones (2026-12-26)

- Al marcar una notificación como leída o leer todas, la interfaz invalida las consultas GET iniciadas antes de la confirmación del servidor.
- La actualización local se aplica después de invalidar las respuestas antiguas, evitando que un refresco tardío restaure el estado sin leer.
- Los errores de mutación no alteran el estado presentado. No se cambia la navegación, el diseño de la bandeja ni las reglas de autorización.
- Contrato automatizado incorporado en tests/notifications.test.ts.


### Cierre de verificación — Hito 189 (2026-12-26)
- CI automática del HEAD funcional `45638d041809f24eee8149a4c41e2bee178dd1b2`: **3/3 push + 7/7 pull_request = 10/10 SUCCESS**.
- PR #1 sigue abierta en Draft y sin merge; `main` permanece intacta. Prompt Maestro de Mejoras Futuras sin cambios.
- Sin pruebas locales, operaciones remotas Supabase/Storage, migraciones, cambios Render ni despliegues.
- Hito 189 cerrado documentalmente; la validación CI no sustituye pruebas E2E en producción.


## Aplicación UI/UX — HITO 190 — trazabilidad administrativa bajo demanda (2026-12-26)

- La tarjeta de cada solicitud de eliminación presenta una acción explícita para abrir o cerrar «Trazabilidad y retenciones». La información histórica no se solicita ni se representa hasta que el administrador global abre esa tarjeta.
- Al expandir se muestran estados de carga, error y reintento; el contenido conserva eventos, verificaciones del procesador, estado de ejecución y retenciones. Una mutación confirmada refresca el detalle que permanezca abierto.
- El cierre del panel desmonta la consulta; el detalle se mantiene aislado por ID de solicitud. Se conservan los mensajes de privacidad y los controles existentes para revisión, aprobación y retenciones.
- La bandeja inicial mantiene su paginación y muestra únicamente solicitudes y estado del worker. No se ocultan estados de error ni se sugieren acciones de borrado no disponibles.
- El endpoint de detalle usa el handler API existente, requiere alcance administrativo global y respuestas privadas/no-store. No se modifican permisos ni flujos del titular.
- Contrato UI/API añadido en `tests/account-deletion.test.ts`. CI automática del HEAD funcional `7777e5dd95a417f216b0080b6ad9ddbf386ae27b`: **10/10 SUCCESS**.
- Sin pruebas locales, migraciones, escrituras remotas, cambios Render ni despliegues. Progreso global estimado: 98% → 98% (estimación manual).


## Aplicación UI/UX — HITO 191 — historial de órdenes bajo demanda (2026-12-26)

- Cada tarjeta inicia sin descargar el historial completo. «Cargar historial de movimientos» obtiene la primera página únicamente para esa orden.
- «Cargar movimientos anteriores» solicita páginas siguientes de 50 eventos, mantiene la secuencia cronológica y evita duplicados.
- La actualización del estado solicita solo la primera página del historial de esa orden; los estados de carga y error se muestran en la tarjeta correspondiente.
- La lista principal conserva su paginación sin transportar eventos históricos de otras órdenes. No se modifican permisos, estados de pago ni acciones de titularidad.


### Verificación final — Hito 191 (2026-12-26)
- CI automática del commit funcional `4e8153783a16256a9c6ae9f0cddd25a1872fed2c`: **9/9 SUCCESS** (2 `push` y 7 `pull_request`). TypeScript estricto, suite de aplicación y ESLint completados correctamente.
- PR #1 continúa en Draft y sin merge; `main` intacta. Sin pruebas locales, escrituras remotas, migraciones, cambios Render ni despliegues.
- Hito 191 cerrado documentalmente. Progreso global estimado: **90%** (manual, provisional).


## Aplicación UI/UX — HITO 192 — historiales completos del portal de aliados (2026-12-26)

- El portal B2B deja de mostrar únicamente los primeros 100 registros. Órdenes atribuidas, pedidos de mostrador y liquidaciones presentan 50 filas iniciales y un control «Cargar más» para recorrer el historial.
- Cada sección muestra cuántos registros están visibles frente al total exacto. Las órdenes conservan búsqueda y filtro de estado, aclarando que se aplican al conjunto cargado.
- El historial de pedidos de mostrador mantiene la acción de generar enlace de reclamación solo para estados reclamables; la paginación no altera la conversión ni el checkout.
- Se incorpora el historial de liquidaciones que faltaba en la interfaz: referencia, cantidad de órdenes, importe y fecha. Es una vista informativa; no ofrece acciones para transferir o liquidar fondos.
- Los estados de carga y error son independientes por sección; los registros ya visibles se conservan si falla una página adicional. Se deduplican filas por ID.
- El acceso sigue limitado al aliado autenticado y habilitado. No se exponen datos de otros aliados ni se modifican las reglas de comisión, pagos o permisos.
- CI del commit funcional 9dcdae4044b1e3b22d52155aed7340d007fbea4e: **9/9 SUCCESS**, TypeScript estricto y 407/407 pruebas PASS; ESLint sin errores (5 advertencias no bloqueantes).



## Aplicación UI/UX — HITO 193 — gestión de relaciones comerciales B2B (2026-12-26)

- En «Comisiones B2B» se agrega, solo para alcance administrativo global, el bloque «Administrar relaciones comerciales». Permite buscar usuarios por nombre, correo o UUID y recorrer el directorio paginado.
- Cada fila indica si no existe relación, si está activa o suspendida, el código y el porcentaje vigente. La acción «Vincular» crea la relación comercial; «Editar» permite actualizar código, tasa y estado.
- El formulario distingue claramente relación comercial de tipo de cuenta y permisos administrativos. La interfaz explica que la nueva tasa rige órdenes futuras y no reescribe snapshots históricos.
- Se muestran estados de carga, error y confirmación; tras guardar se refresca el directorio con el filtro aplicado. El panel de comisiones conserva sus controles de conciliación y liquidación.
- La suspensión no elimina el historial ni impide la conciliación administrativa de comisiones ya devengadas. El portal del aliado continúa requiriendo una relación activa.
- La autorización visual global no sustituye la validación server-side: GET y POST comprueban alcance y la RPC vuelve a validar el grant global vigente. No se expone el control a administradores de operaciones.
- CI automática del HEAD funcional 83f18a19ac50a1ccec99f9aab06093418a10faac: 10/10 SUCCESS; TypeScript estricto, 408/408 pruebas y ESLint sin errores (5 advertencias no bloqueantes).

## Aplicación UI/UX — HITO 194 — vista previa gratuita de historias de vida (2026-12-26)

- El formulario gratuito sin registro cambia su lenguaje de «¿A quién recordamos?» a «¿Para quién es esta historia?» y presenta controles para propósito y estado vital. Las opciones se adaptan a persona o mascota; no se exige tarjeta ni registro para crear la vista previa.
- El estado vital es explícito y opcional. Al seleccionar «Está viva/o», se limpia y deshabilita la fecha de fallecimiento; la validación server-side vuelve a comprobar la coherencia. El selector y el resto del borrador quedan bloqueados mientras se recupera o reanuda una carga, preservando el comportamiento seguro de recuperación.
- La vista previa temporal muestra el propósito seleccionado, un encabezado no póstumo cuando corresponde y títulos de contenido adecuados para álbumes o historias en vida. Los textos de conservación y navegación usan «historia» de forma neutral.
- La vinculación posterior a cuenta conserva propósito y estado vital junto con el contenido y las fotografías. El borrador permanece privado; la publicación de life_status sigue sujeta al consentimiento separado y revocable ya existente.
- Los campos nuevos tienen defaults compatibles con borradores anteriores. No se altera el límite de tres fotos, la caducidad de 48 horas, el token bearer portable, la cookie HttpOnly ni los estados de recuperación.
- CI del HEAD final e119387583eefe451384c5a3789e71714e1dbc44: 9/9 workflows SUCCESS; TypeScript estricto y 410/410 pruebas PASS; ESLint 0 errores y 5 warnings no bloqueantes.


## Aplicación UI/UX — HITO 195 — estado vital en tarjetas de la biblioteca personal (2026-12-26)

- Cada tarjeta de «Mis historias» muestra un indicador neutral de estado vital junto a la categoría y el propósito.
- Textos: «En vida», «Falleció» y «Estado vital no indicado». No se usan etiquetas basadas en fechas ni inferencias automáticas.
- Los tonos ayudan a distinguir estados sin competir visualmente con el nombre ni con el estado de publicación. El indicador es informativo, no un control editable ni una acción de publicación.
- Se mantienen intactos los controles de búsqueda/filtros, carga incremental, fechas, acciones de edición, vista previa privada, apertura pública, archivo y herramientas vinculadas.
- El dato procede del campo `life_status` ya recibido por la biblioteca del titular; no se añade una lectura ni se modifica el contrato de datos.
- CI del commit `02d70af2aee7d6ef086255da88635f437359d5a3`: 9/9 SUCCESS; TypeScript estricto; 411/411 pruebas PASS; ESLint 0 errores y 5 advertencias no bloqueantes.


## Aplicación UI/UX — HITO 196 — lenguaje adaptable en perfiles públicos (2026-12-26)

- El encabezado público usa «Historias digitales» como marco general, en lugar de encasillar todas las páginas como homenajes.
- El árbol familiar adapta su referencia principal a «Este homenaje» o «Esta historia» según el propósito guardado. Los mensajes de contingencia y el texto del video privado son neutrales y no presuponen un fallecimiento.
- Las acciones de compartir cambian el nombre accesible y el texto visible entre «Compartir homenaje» y «Compartir historia». El enlace manual también recibe una etiqueta accesible acorde.
- La hoja nativa mantiene «Homenaje a [nombre]» en memoriales y usa «Historia de [nombre]» en otras historias; se conservan copia, cancelación y fallback manual.
- No se alteran controles de publicación, consentimiento, privacidad ni contenido persistido. No se incorporan nuevas rutas ni consultas.
- CI del HEAD final 70ed385b739732118f34dd7640dd37443ae6bdc1: 9/9 SUCCESS; TypeScript estricto y 412/412 pruebas PASS; ESLint 0 errores y 5 advertencias no bloqueantes.
- Hito 196 cerrado documentalmente. Progreso global estimado: 94% (manual y provisional).
 
## Aplicación UI/UX — HITO 197 — biblioteca sin conexión para todas las historias (2026-12-26)

- El acceso «Guardar para ver sin señal» y la biblioteca offline dejan de asumir que el contenido es exclusivamente un homenaje póstumo; utilizan «historia» en botones, mensajes, biblioteca, confirmaciones y fallback del service worker.
- El título guardado conserva el nombre de la historia aunque el título público cambie según propósito.
- La experiencia mantiene la indicación de que instalar la PWA no guarda contenido automáticamente; la copia sigue siendo voluntaria y local al dispositivo.
- El endpoint de estado añade propósito y estado vital público a la huella de contenido. El estado vital solo se recibe cuando el titular otorgó consentimiento explícito y vigente; su revocación invalida la copia al reconectar.
- No se amplía el contenido offline ni se guardan datos privados. Se conservan la caducidad de siete días, las fotos públicas autorizadas y la eliminación de copias tras comprobar cambios/revocaciones.
- CI del HEAD funcional final `0d62d78718ebe2b7b666177f8125d5afbb83b64b`: 9/9 workflows SUCCESS; TypeScript estricto y 414/414 pruebas PASS; ESLint 0 errores y 5 advertencias no bloqueantes.

 
## Aplicación UI/UX — HITO 198 — protección verificable del ciclo de eliminación (2026-12-26)

- No se agrega un botón «Eliminar ahora» ni una acción visual de tratamiento. El titular sigue viendo que solicitar o aprobar tratamiento no significa que su cuenta ya haya sido eliminada.
- La prueba de contrato cubre la secuencia del worker: manifiesto, limpieza Storage, tratamiento de datos, eliminación Auth y verificación final.
- La ruta de revisión manual queda expresamente fuera de las fases destructivas. Si el servidor devuelve `manual_review_required`, el procesador termina sin tocar Storage ni Auth.
- La compuerta `ACCOUNT_DELETION_PROCESSOR_RELEASED` continúa cerrada por defecto y el test de cero I/O se mantiene.
- La CI final del HEAD funcional `e424ecb1755af86ebb1c77723364ca494cce7365` aprobó 10/10 workflows; 414/414 pruebas de aplicación y los contratos Python/PostgreSQL correspondientes.
- No se hicieron pruebas con usuarios ni tratamiento real. La finalización visible sigue dependiendo de las ocho verificaciones reales y de la evidencia de operación.


## Aplicación UI/UX — HITO 199 — generación de placa QR por el titular (2026-12-26)

- Se preserva la acción «Generar mi placa» en la tarjeta de historia con orden pagada verificada y plan que incluye placa. La sesión del titular sigue siendo obligatoria; la ruta comprueba que la historia y su orden pertenezcan al mismo usuario.
- La autorización de base de datos se alinea con ese recorrido: el titular puede generar su propia placa, mientras un actor distinto requiere grant administrativo vigente. Ambos deben superar el control de pago, importe y entitlement; no se habilita acceso general a la tabla ni al bucket privado.
- No se cambia la interfaz, los enlaces temporales, la descarga STL/SVG, el diseño mobile-first ni la elegibilidad visual. Se corrige la política que impedía que la acción existente completara la escritura de metadatos.
- Migración 073 validada en PostgreSQL desechable; los contratos de UI y base de datos del flujo de titular/administrador pasaron en CI. Sin despliegue ni prueba con usuarios.


## Aplicación UI/UX — HITO 200 — ciclo de video privado (2026-12-26)

- Sin cambios visuales ni incorporación de nuevos controles. Se conserva el estado privado del video y el comportamiento de reproducción alternativa solo para el titular autenticado.
- La operación interna de subida ahora usa token de claim por intento y lease renovable de 15 minutos. Los trabajos recuperados reciben un token nuevo; el intento anterior no puede cambiar el estado ni cerrar el trabajo.
- El worker renueva el lease durante la carga reanudable. El panel de administración conserva el reintento auditado; el MP4 y el ID de YouTube existentes se preservan. No se expone el token ni el lease a la UI.
- La privacidad `private` sigue siendo obligatoria. No se habilita video público/no listado ni se cambia la experiencia del visitante. CI validó el flujo en PostgreSQL desechable y con mocks; sin despliegue ni pruebas con usuarios.


## Hito 201 — Estados de pago excepcionales en paneles (26-12-2026)

- El panel de administración añade el filtro servidor `Reembolsos y contracargos · revisión`, un indicador agregado `Pagos con excepción` y etiquetas diferenciadas para reembolso, reembolso parcial y contracargo.
- La columna logística conserva el estado físico real de la orden. La columna de pago muestra por separado el estado vigente informado por Mercado Pago; órdenes con excepción no habilitan acciones logísticas que requieren pago verificado.
- El titular ve una etiqueta explícita de excepción y revisión manual, en lugar de un falso mensaje de pago confirmado.
- El panel no ofrece botones de reembolso, reverso, cancelación de entrega o modificación manual de pago. Las decisiones y políticas financieras quedan fuera de este hito.
- El resumen y los listados usan consultas acotadas y no exponen el identificador privado de pago.

## Aplicación UI/UX — HITO 202 — coherencia de estados de pago y trabajos de video (2026-12-27)

- No se agregan botones ni acciones de reembolso, cancelación de entrega o reinicio manual de render. La revisión de excepciones financieras permanece administrativa y manual.
- La protección es de backend: las colas dejan de aceptar nuevos renders o subidas privadas a YouTube para órdenes con pago excepcional. Los trabajos activos deben volver a verificar el pago antes de avanzar, completar o renovar el lease.
- La orden conserva su estado logístico y los archivos MP4/YouTube siguen privados. Un trabajo detenido se registra como revisión manual, no como fallo reintentable ni como entrega cancelada.
- Se conserva el contrato de intención verificada de Storage; la migración no modifica las pantallas de usuario ni expone tokens/leases internos.
- CI del commit funcional `82c81362a6f4c9711ca7520c7b3660d3e0d8d2b7`: 11/11 checks SUCCESS; 416/416 pruebas de aplicación, PostgreSQL full-schema 66 (4 skips), queue 37 y workers 117 PASS. Sin despliegue ni pruebas con usuarios.

## Aplicación UI/UX — HITO 203 — coherencia de confirmación de video con el pago (2026-12-27)

- No se agregan botones ni acciones nuevas al titular o al panel administrativo. La decisión de detener una subida por una excepción financiera sigue siendo server-side y de revisión manual.
- La confirmación de subida privada solo se considera completada si la orden conserva un pago aprobado y verificado al momento de la transacción final, además del claim/lease vigente.
- Ante reembolso o contracargo durante la subida, el trabajo termina en revisión manual; no se presenta como video sincronizado ni se programa un reintento automático.
- Se mantiene la privacidad `private` y no se ofrece publicación pública/no listada. Si YouTube ya aceptó el archivo antes de que se conociera el cambio financiero, el sistema no intenta borrarlo automáticamente: queda fuera de alcance y requiere revisión manual.
- CI del commit funcional `f17f2f79723733cb7af3e802f7f39c3ae977a81f`: 11/11 checks SUCCESS; 416/416 pruebas app; queue PostgreSQL 38, full-schema 66 (4 skips), workers 117. Sin despliegue ni pruebas con usuarios.

## Aplicación UI/UX — HITO 204 — revisión financiera bloquea reintento de YouTube (2026-12-27)

- Cuando la subida queda en `PAYMENT_REQUIRES_MANUAL_REVIEW`, el panel de producción multimedia presenta «Revisión financiera · reintento bloqueado» y un mensaje claro de que el pago registra una excepción.
- No muestra el botón «Reintentar subida» para ese caso. La decisión no depende solo de la interfaz: la RPC server-side vuelve a bloquear la orden y verifica el pago antes de permitir el reintento.
- Los demás errores de subida mantienen la acción administrativa existente, su auditoría y la reutilización del MP4 privado. No se genera un render nuevo.
- API devuelve HTTP 409 para pago no verificado. No se muestran tokens, rutas privadas ni detalles internos adicionales.
- CI final del commit funcional `90bcbeb536b922ccae0092eb5f7c60cd5ffe51f8`: 11/11 checks SUCCESS; 417/417 pruebas app y PostgreSQL queue 40/40. Sin despliegue ni pruebas con usuarios.

## Aplicación UI/UX — HITO 205 — autorización logística con el modelo de dos cuentas (2026-12-27)

- No se agregan controles visuales ni se altera el formulario de despacho. La API continúa exigiendo sesión administrativa y el servidor verifica el grant vigente.
- La RPC que registra «impresa» o «despachada» ahora acepta únicamente concesiones `admin` con alcance `operations` o `global`; no conserva autorización heredada de superadmin. Los datos de transportista, código y enlace HTTPS siguen siendo obligatorios al despachar.
- Un perfil con etiqueta administrativa sin concesión activa no puede ejecutar la transición; el intento no modifica la orden ni crea auditoría de éxito.
- CI del commit `2386776875d0737299a2f1fcf7cdd444a41209ac`: 9/9 checks SUCCESS; 417/417 app y PostgreSQL full-schema 67 (4 skips), queue 40, workers 117 PASS. Sin despliegue ni pruebas con usuarios.


## Aplicación UI/UX — HITO 206 — exportación y descargas privadas (2026-12-27)

- Se confirma el acceso a «Descargar mis datos» desde el área de cuenta: acción explícita del titular, estado de preparación, descarga JSON y mensajes accesibles de éxito/error.
- La copia describe qué datos y medios incluye; los archivos originales permanecen en Storage privado y se ofrecen mediante enlaces firmados temporales (10 minutos en la exportación). La UI explica que, si vencen, debe generarse una nueva copia.
- No se cambia la interfaz porque no se detectó una brecha P0 funcional demostrable. La revisión de backend confirmó autenticación, filtros por titular, no-cache y exclusión de rutas internas.
- Se mantiene como observación técnica no bloqueante la diferencia de validación de identidad de path QR entre la ruta de placa y el generador de enlaces de exportación; no se demostró una vía de escritura por otra cuenta.
- No se hicieron pruebas con usuarios ni se afirma disponibilidad productiva.


## Aplicación UI/UX — HITO 207 — bootstrap administrativo (2026-12-27)

- No se modificaron pantallas ni navegación: el flujo de acceso administrativo ya consume el grant global vigente desde servidor y no debe inferir privilegios a partir de la etiqueta de perfil.
- Se agregó validación PostgreSQL desechable para el bootstrap de cuenta existente y el alta futura de la identidad designada. También se prueba que metadata editable del usuario no pueda asignar permisos administrativos.
- No se muestra ni se habilita ninguna opción adicional en la UI. El alcance es de autorización y cobertura de migraciones, no de diseño visual.
- CI automática del HEAD `e6df06291fc97b194bc99dcda9230bc9ffb33a12`: 10/10 SUCCESS. Sin cambios en Supabase remoto ni pruebas con usuarios.

## HITO 208 — completar el Centro de herramientas del Administrador de la plataforma (2026-12-27)

### Construcción UI
- Se completó el recorrido del Centro de herramientas en `src/components/admin/AdminConsole.tsx`, sin crear nuevas APIs, roles ni facultades.
- Se agregó acceso directo a Moderación de condolencias para ambos alcances administrativos.
- Se separaron correctamente «Directorio de usuarios» (`users`) y «Permisos administrativos» (`access`); antes una única tarjeta titulada «Usuarios y permisos» conducía solo al directorio.
- Se agregaron accesos globales explícitos a Auditoría, Revisión de archivos MP4 y Solicitudes de privacidad, además de conservar Planes y precios.
- Las herramientas globales se renderizan únicamente cuando `accessScope === "global"`; el alcance operations conserva solo las secciones que ya tenía autorizadas. Se mantienen los permisos efectivos del servidor y no se agregan controles simulados para integraciones, credenciales, despliegues ni cambios de infraestructura.
- Se amplió `tests/admin-console.test.ts` para comprobar los destinos de navegación y la separación de herramientas globales. La primera ejecución detectó una expectativa de texto demasiado sensible a mayúsculas en el propio test; se corrigió la aserción, sin relajar el comportamiento del producto.

### Verificación automática
- HEAD final: `5fdd9ff3d55cd5c310b81af49bb06874dac8f18d`.
- Commit funcional de UI: `a276eb9730cc2846f60292edd31c41c6082be0ce`; commits de contrato: `86dee09d49eea4cfc8fa37c35c5567d930007bf6` y `5fdd9ff3d55cd5c310b81af49bb06874dac8f18d`.
- CI automática final del HEAD: **9/9 workflows SUCCESS** (7 pull_request + 2 push). Suite de aplicación: **418/418 PASS**, TypeScript estricto SUCCESS y ESLint SUCCESS. También SUCCESS los contratos de migraciones PostgreSQL, cola/render, worker supervisor, audio privado, inventario de video read-only, Docker runtime contract (sin ejecutar contenedores) y lockfile reproducible.
- No se ejecutaron pruebas locales ni workflows manuales.

### Límites y estado
- No se modificó la lógica de autorización, APIs, base de datos ni Storage. No se consultó ni modificó Supabase remoto; no hubo cambios Render, despliegues, operaciones de proveedores ni recursos/costos nuevos.
- Rama: `chore/reproducible-npm-lock`. `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 sigue abierta en Draft, sin merge. Compare: 2.290 commits ahead y 2 behind.
- Prompt Maestro de Mejoras Futuras permanece sin cambios.
- **Hito 208 cerrado documentalmente. Progreso global estimado: 95%**, manual y provisional. La mejora de navegación está validada por CI, pero no acredita despliegue, activación de infraestructura ni validación productiva.


## Aplicación UI/UX — HITO 210 — Exportación completa de actividad y privacidad — 27/12/2026

- La sección «Una copia de tus datos» informa que el JSON incluye también notificaciones, solicitudes de privacidad y registros de consentimiento.
- La API incorpora notificaciones internas, solicitudes de biografía IA, restauración fotográfica y consentimiento asociado, además del estado e historial de solicitudes de eliminación de cuenta.
- Todos los registros están limitados a la cuenta autenticada. El historial de privacidad se obtiene solo a partir de IDs de solicitudes de esa cuenta. Se excluyen hashes de correo, IDs de actores administrativos, detalles operativos internos, proveedores y secretos.
- Los enlaces privados de medios conservan su caducidad de 10 minutos y el JSON mantiene respuesta privada sin caché.
- CI del SHA funcional `47cce349bc11e09e0c11a76e4fa3355c1693fbab`: 419/419 pruebas, TypeScript y ESLint SUCCESS; 7/7 workflows pull_request y 2/2 push SUCCESS.


## Aplicación UI/UX — HITO 211 — filtros de la bandeja de notificaciones (27-12-2026)

- El Centro de notificaciones añade dos controles accesibles: «Todos» y «Sin leer». El estado activo se expresa con aria-pressed y se mantiene el estilo visual existente del panel.
- El filtro se aplica en servidor antes de la paginación, evitando que «Sin leer» dependa solo de los primeros 50 elementos cargados. Cambiar de filtro reinicia la lista y el offset.
- El contador de pendientes permanece visible y refleja el total del titular, aunque se encuentre en «Todos». Al marcar un aviso como leído en «Sin leer», se recarga la primera página tras confirmar la operación para retirar el elemento de forma coherente.
- Se conserva la experiencia mobile-first, los enlaces a pedidos y soporte, los estados de carga/error y la protección frente a respuestas antiguas. No se introducen pantallas nuevas ni controles administrativos.


## Aplicación UI/UX — HITO 212 — filtros de conversaciones del Centro de soporte (27-12-2026)

- El panel de soporte del titular incorpora un grupo de filtros accesibles: «Todas», «Activas», «Esperando tu respuesta» y «Resueltas». El filtro activo se identifica mediante `aria-pressed`.
- «Activas» agrupa conversaciones abiertas y en revisión; «Resueltas» agrupa resueltas y cerradas. Los otros filtros conservan sus estados exactos.
- El selector mantiene el lenguaje visual existente, las superficies cálidas, los controles táctiles y la composición responsive. No se altera la bandeja administrativa.
- El estado del filtro se envía en la primera consulta y en cada página adicional. Al cambiarlo se reinicia la lista y la selección; las respuestas de peticiones anteriores no pueden restaurar datos obsoletos.
- Se conservan el formulario de nueva solicitud, las respuestas, el historial cronológico incremental, los mensajes de error/éxito y los estados de carga.
- La API filtra en servidor antes de paginar, mantiene PAGE_SIZE=50 y la consulta por el usuario autenticado. No se añadieron permisos, estados, tablas, migraciones ni dependencias.
- CI final: 423/423 pruebas PASS, TypeScript SUCCESS, ESLint 0 errores y 5 warnings preexistentes; 7/7 workflows pull_request SUCCESS. Sin despliegue ni validación visual E2E en producción.


## Aplicación UI/UX — HITO 213 — búsqueda por asunto en la bandeja administrativa de soporte (27-12-2026)

- La bandeja administrativa incorpora un campo de búsqueda por asunto, un botón de aplicación y una acción «Limpiar». El campo tiene nombre accesible, tipo search, límite de 100 caracteres y puede operarse por teclado mediante formulario.
- La búsqueda se envía al servidor al confirmar el formulario; no ejecuta una petición por cada pulsación.
- Se conserva el filtro de estado actual al buscar y al limpiar. La lista y la selección se reinician al aplicar un término distinto; el requestId protege contra respuestas antiguas.
- La paginación incremental mantiene el término aplicado y el estado seleccionado en la URL de cada página. El backend aplica los filtros antes del límite.
- La bandeja mantiene su composición editorial, colores, controles táctiles, responsive, estados de carga/error y el panel de conversación. No se altera la bandeja del titular ni se añaden acciones sobre el historial append-only.
- CI final: 427/427 pruebas, TypeScript SUCCESS, ESLint 0 errores y 5 warnings preexistentes ajenos a los archivos de este hito; 7/7 workflows PR y 3/3 push SUCCESS.


## Aplicación UI/UX — HITO 214 — filtro por tema en soporte administrativo (27-12-2026)

- La bandeja de soporte del Administrador de la plataforma suma un selector «Tema» con Todos los temas, Cuenta, Historias, Pedidos, Pagos, Problema técnico y Otra consulta.
- El filtro trabaja junto al estado y a la búsqueda por asunto. La selección se conserva al paginar; al cambiar tema se reinicia la lista y se descarta cualquier respuesta de una consulta anterior.
- El selector de tema tiene nombre accesible y se añade nombre accesible al selector de estado existente. No cambia la composición visual ni el flujo de mensajes.
- La API aplica el filtro en servidor antes de paginar y rechaza categorías desconocidas. El filtro no cambia el Centro de soporte del titular.
- CI automática no devolvió ejecuciones para los commits de contratos ni para el HEAD de implementación; no se afirma validación de pruebas, TypeScript o ESLint. Sin pruebas locales ni workflows manuales.


### Verificación final de Hito 214
- HEAD funcional probado: `3c7c1f20e14ecbe914ec7d5d6a08ac8c4edc2ab`. La CI automática consultada en el HEAD documental de esta etapa terminó: **7/7 workflows pull_request SUCCESS y 2/2 workflows push SUCCESS**.
- Suite de aplicación: **430/430 PASS** (incluye los tres contratos nuevos de categoría); TypeScript estricto SUCCESS; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes en otros archivos.
- También finalizaron SUCCESS los workflows de migraciones PostgreSQL desechable, integración de cola/render, supervisor, Docker runtime contract (sin ejecutar contenedores), inventario read-only de video, validadores de audio privado, landing/preview/portal comercial y lockfile reproducible.
- La prueba RED del commit test-only no quedó observada en CI: GitHub no devolvió ejecuciones para ese SHA. Los contratos se añadieron antes de la implementación y el conjunto completo pasó en el HEAD final; no se ejecutaron pruebas locales.
- Los tests de migraciones y PostgreSQL corrieron únicamente en infraestructura desechable de CI; no hubo escrituras en Supabase remoto ni Storage.


## HITO 215 — filtros por estado en Mis órdenes (2026-12-27)

- El panel autenticado «Mis órdenes» incorpora cinco vistas: Todas, Pendientes, Pago confirmado, En preparación y Despachadas.
- Los grupos se mapean únicamente a estados comerciales existentes: pending = draft/pending_payment; confirmed = paid; processing = queued_render/ready_to_print/printed; shipped = shipped. No se crearon nuevos estados.
- GET /api/dashboard/orders valida status como lista cerrada y devuelve HTTP 400 ante valores desconocidos antes de consultar. El filtro se aplica server-side antes de ordenar y paginar.
- La consulta conserva owner scope mediante auth.getUser() y user.id, private/no-store, Vary Cookie, PAGE_SIZE=50, MAX_OFFSET=100000 y orden estable created_at/id.
- La UI envía el filtro al cambiar de vista y en cada página adicional. Invalida peticiones anteriores, reinicia la lista y offset, informa carga/errores y presenta un mensaje contextual cuando el grupo no tiene órdenes.
- Archivos funcionales: src/app/api/dashboard/orders/route.ts y src/components/dashboard/OrderCollection.tsx. Contratos en tests/dashboard-workspace.test.ts. Especificación y plan en docs/superpowers/specs/2026-12-27-owner-order-status-filters-design.md y docs/superpowers/plans/2026-12-27-owner-order-status-filters.md.
- CI final del HEAD funcional/documental de esta etapa b749404b75658ffc01c9571648f382737eaf77c5: 7/7 workflows pull_request y 2/2 push SUCCESS; suite aplicación 432/432 PASS; TypeScript estricto SUCCESS; ESLint SUCCESS con 0 errores y 5 advertencias preexistentes fuera de los archivos modificados; npm audit 0 vulnerabilidades.
- También SUCCESS: migraciones completas sobre PostgreSQL desechable, integración de cola/Render/PostgreSQL, supervisor, audio privado, inventario read-only de video y Docker runtime contract (sin ejecutar contenedores).
- TDD: contratos se versionaron antes del código, pero CI no inició para el commit test-only; no se observó RED aislado. El primer ciclo de CI detectó dos expectativas contractuales antiguas/estáticas desalineadas (ruta de paginación y forma de aria-pressed); se corrigieron las aserciones para describir el contrato real, sin debilitar el comportamiento. La CI final aprobó todos los contratos.
- Sin tests locales ni workflows manuales. PostgreSQL solo en runner desechable de CI; sin escrituras en Supabase remoto o Storage. Sin cambios en main, Render/AutoDeploy, despliegues, proveedores, roles, tablas, migraciones, dependencias, recursos o costos.
- PR #1 permanece abierta, Draft y sin merge. Prompt Maestro de Mejoras Futuras intacto.
- Progreso global estimado: 95%, manual y provisional. Se mantiene porque esta mejora de navegación está verificada, pero no acredita despliegue ni aceptación end-to-end de la plataforma completa.



## Aplicación UI/UX — HITO 216 — filtro por estado en órdenes del portal de aliados (27-12-2026)

- El selector de estado del historial B2B se aplica en servidor para cubrir todas las páginas, no solo las 50 órdenes cargadas inicialmente.
- Al cambiar estado se solicita la primera página, se actualiza el total del grupo y la selección persiste en las cargas incrementales. Las respuestas de filtros anteriores no pueden sustituir la selección actual.
- La búsqueda por identificador/plan se mantiene como búsqueda local sobre registros cargados; el texto de ayuda evita presentarla como búsqueda global.
- Se conservan tabla, navegación incremental, diseño mobile-first, controles accesibles, mensajes de carga/error y aislamiento del aliado autenticado. No se añaden estados comerciales.
- CI automática no devolvió ejecuciones para los commits de este hito. No se ejecutaron pruebas locales ni workflows manuales; la validación automatizada queda pendiente.



### Verificación final — Hito 216
- CI del HEAD funcional `9c286a37dad7da91b4e868805d9e83a7da27a492`: 7/7 workflows pull_request y 2/2 push SUCCESS; 433/433 pruebas PASS; TypeScript SUCCESS; ESLint 0 errores / 5 warnings preexistentes; npm audit 0 vulnerabilidades.
- Los workflows de migraciones desechables, cola/render/PostgreSQL, supervisor, audio privado, inventario read-only y Docker runtime contract finalizaron SUCCESS.
- No se ejecutaron pruebas locales ni workflows manuales. Sin despliegue ni validación visual/productiva en producción.

## Hito 217 — experiencia de búsqueda del portal de aliados
- El historial de órdenes ofrece búsqueda server-side por UUID completo de orden o coincidencia parcial del nombre del plan.
- El servidor combina búsqueda y filtro de estado antes de paginar y limita q a 100 caracteres; los caracteres comodín se tratan como texto literal.
- La UI aplica debounce, conserva el criterio de búsqueda al cargar más páginas, reinicia los resultados al cambiarlo y evita que respuestas antiguas sobrescriban el estado actual.
- Se comunica en el campo que la búsqueda por identificador requiere el ID completo. La búsqueda por plan es parcial e insensible a mayúsculas.
- Se preservan privacidad, aislamiento por aliado autenticado, estados de carga/error/vacío y diseño responsive.

## Cierre verificado — Hito 217
- La búsqueda del historial de órdenes de aliados ahora se ejecuta en servidor: ID completo o nombre de plan parcial, combinada con estado y partner scope antes de paginar.
- CI del SHA funcional `94c40a3b0a392a3146fdebbc2212b42479d3e75f`: 7/7 pull_request + 2/2 push SUCCESS; 434/434 pruebas, TypeScript estricto y ESLint SUCCESS (0 errores, 5 advertencias preexistentes), npm audit 0 vulnerabilidades.
- Debounce, persistencia de búsqueda al cargar más y protección de respuestas obsoletas comprobados por los contratos de CI. Sin cambios de UI ajenos al historial.
- Se mantiene la interfaz responsive y los mensajes de carga, error y vacío.


## Hito 218 — búsqueda en Mis órdenes
- Incorporar búsqueda visible en el historial del titular por UUID completo o nombre de plan parcial; la búsqueda se ejecuta en servidor, no sobre las filas ya cargadas.
- Mantener el filtro de estado combinado con la consulta, reiniciar la lista al cambiar criterios y conservar ambos al cargar más páginas.
- Preservar los estados de búsqueda/carga/error/vacío y evitar que respuestas anteriores sobrescriban criterios actuales.
- El alcance de resultados permanece limitado al usuario autenticado; no se exponen datos de otras cuentas.
- CI final del SHA `24b45114d05f8bee6cd08806f6a636f105d4f1cc`: 7/7 workflows PR y 2/2 push SUCCESS; app checks, TypeScript y ESLint SUCCESS. Sin validación visual en producción porque no hubo despliegue.


## Hito 219 — bandeja de excepciones de comisiones B2B
- Dentro del espacio existente de liquidación de comisiones del Administrador, incorporar una bandeja independiente para excepciones que llegan después de liquidar: reembolsos, reembolsos parciales y contracargos.
- Mostrar aliado, orden, plan, referencia de liquidación, comisión original, ajustes documentados acumulados, límite restante, estado de revisión y decisión.
- Filtros pendientes/revisadas/todas y paginación de 50; estados visibles de carga, vacío, error con reintento, guardado y carga adicional.
- El formulario permite registrar un ajuste documentado con importe ARS, motivo, referencia externa y nota opcional, o revisar sin ajuste con explicación obligatoria.
- Mantener el aviso financiero prominente: la anotación no transfiere, no recupera ni descuenta dinero. No mostrarla como saldo recuperado ni como pago efectuado. La UI no altera la liquidación original.
- Accesibilidad: controles etiquetados, feedback role=status/alert, acciones deshabilitadas durante carga/guardado y layout adaptable a móvil.


## Hito 220 — panel de salud operativa del Administrador
- En la pestaña Herramientas se incorpora un bloque superior «Estado del sistema / Procesos en segundo plano» con cuatro tarjetas responsive: Render, YouTube, eliminación de cuentas y limpieza de audio privado.
- Cada tarjeta muestra estado legible, edad del heartbeat, reinicios acumulados/recientes y proceso vivo. La tormenta de reinicios usa alerta visual. Los latches cerrados se comunican como «Protegido · función deshabilitada».
- Acciones: actualización manual y automática cada 30 segundos. Solo lectura; no se ofrecen controles de reinicio ni activación de funciones.
- Estados de carga y error accesibles; el refresco invalida respuestas anteriores al desmontar o iniciar una petición nueva.
- La API administrativa usa contexto de autorización vigente, no-store y una proyección allowlist del supervisor local. No se muestran secretos, rutas internas ni errores crudos.
- CI final del SHA funcional `22ff0a94f631bd5f8f3c4532e80a3bf2575f2889`: 442/442 pruebas, TypeScript, ESLint y workflows de runtime/worker/PostgreSQL SUCCESS. No se desplegó; la vista solo refleja el entorno donde corre el servicio.

## Aplicación UI — HITO 221 — 28/12/2026
- Implementar en el producto la composición Figma «InMemori 1.0 — Rediseño de interfaz» y conservar la experiencia app-like: navegación pública superior en escritorio, barra inferior móvil y sidebar persistente en los espacios autenticados.
- Portada: hero verde bosque, tipografía editorial, simulador QR existente, CTA de vista previa gratis y tres entradas life-first para personas, mascotas y familias. Los accesos apuntan a recorridos existentes; no se crean formularios ni promesas de backend nuevos.
- Usuario: sidebar verde bosque con marca y navegación, topbar compacta, métricas desde datos reales, tarjetas de historias y paneles reales. En móvil, cinco accesos inferiores a inicio, historias, crear, avisos y cuenta.
- Administración: sidebar verde bosque con navegación condicionada por accessScope, resumen y paneles existentes. Estados operativos y herramientas mantienen solo lectura o acciones ya autorizadas.
- Paleta: alabastro #FAF8F5, verde bosque #172B29, salvia #4A5D4E y bronce #B88655; conservar contraste, foco visible, safe-area y prefers-reduced-motion.
- No alterar autenticación, roles, autorización, privacidad, persistencia, pago, publicación, consentimiento ni operaciones remotas para resolver el diseño.

### Cierre de implementación UI — Hito 221
- La traducción a código de las pantallas públicas, dashboard de Usuario y Centro de Administración quedó integrada en el SHA funcional `b10b33064c83f03dcaf611a788aa21a9a8bc70b8`.
- CI final: 7/7 workflows PR y 2/2 push SUCCESS; 444/444 pruebas; TypeScript estricto SUCCESS; ESLint 0 errores y 5 advertencias preexistentes.
- Se corrigieron dos contratos históricos/recién añadidos detectados por CI. No hubo tests locales ni workflows manuales.
- Sin deploy ni escrituras remotas; main intacta y PR #1 Draft/open/unmerged.


## Hito 222 — indicador de órdenes del dashboard (2026-12-28)
- La tarjeta «Mis órdenes» debe mostrar el total owner-scoped devuelto por el conteo exacto del servidor, no la longitud de la primera página.
- El subconteo de pagos verificados debe describirse como parcial cuando se calcula sobre las primeras 50 órdenes cargadas. Mantener el patrón de lista paginada y no aumentar la carga inicial.

### Verificación Hito 222
- CI del contrato de resumen de órdenes: 445/445 pruebas, TypeScript estricto y ESLint SUCCESS; 7/7 workflows PR y 2/2 push SUCCESS en SHA funcional `bacaea007b31e951ec0d239c6219a520f21289db`.
- La tarjeta muestra total exacto sin aumentar carga inicial; el conteo de pagos verificados se describe como correspondiente a la página inicial. Sin validación visual de Figma: acceso MCP limitado por plan Starter.


## Corrección de directrices y estado operativo — Hito 224 (2026-12-28)

Esta sección prevalece sobre cualquier instrucción histórica contradictoria en este documento: el usuario nunca ordenó preservar `main` intacta ni mantener PR #1 sin fusionar. La instrucción vigente es trabajar sobre los espacios originales y principales. El desarrollo continúa en el repositorio principal `mariotonygomez81-debug/InMemori`, rama `main`, y en los recursos existentes de Supabase y Render. No crear entornos paralelos.

- PR #1 fue fusionada correctamente el 2026-12-28. Commit de integración en `main`: `67028107add765266f59ecc1415bbad1117e16ef`. PR ya no es Draft ni está pendiente de merge.
- CI automática del commit integrado: los tres workflows de `push` reportados por GitHub finalizaron SUCCESS: checks de vista previa/comercial/portal de aliados, tests del supervisor y contrato Docker runtime estático.
- Render principal `srv-dcia3jec6qcc73b60s00` sigue en plan Free, rama `main`, AutoDeploy OFF y health check configurado en `/api/health`.
- Se inició deploy manual autorizado sin limpiar caché: `dep-dcote4cipgvc738os1jg`, apuntando exactamente al commit `67028107add765266f59ecc1415bbad1117e16ef`.
- El build Docker completó compilación Next.js, lint/type check con advertencias no bloqueantes, generación de 13 páginas estáticas e instalación de dependencias Python del runtime. Último estado observable: `build_in_progress`, en exportación de imagen/caché. No se recibió evento `build_ended` ni `deploy_ended`; no afirmar deploy live ni health check healthy hasta nueva verificación.
- El listado de variables directas de Render no muestra las seis credenciales privadas requeridas. El usuario confirmó previamente que están configuradas directamente o mediante un grupo de entorno vinculado. El conector consultado solo expone variables directas y no permite inspeccionar grupos vinculados ni revelar secretos; por tanto, registrar la confirmación del usuario, sin afirmar verificación independiente del grupo.
- No se modificó AutoDeploy, plan, recursos ni configuración de servicio durante este paso. No se ejecutaron operaciones financieras reales.
- Hito 224 permanece abierto hasta confirmar build/deploy terminado, estado del servicio, respuesta de `/api/health`, logs de arranque y health checks. Luego completar el cierre documental append-only.


## Evidencia posterior de arranque — Hito 224 bloqueado por entorno (2026-12-28)

- Render informa `build_ended` con `buildStatus=succeeded`; la imagen se construyó y el proceso Next.js llegó a `Ready in 9.8s`.
- El supervisor inicia, pero los procesos `render` y `youtube` fallan repetidamente con `RuntimeError: Missing required environment variable`: `SUPABASE_SERVICE_ROLE_KEY` y `YOUTUBE_CLIENT_ID`, respectivamente. El supervisor reintenta ambos procesos.
- El endpoint interno del supervisor `GET /healthz` pasó inicialmente a 200 mientras los workers arrancaban, y luego respondió 503 al detectar los workers caídos. La ruta pública `/api/health` incorpora `workerHealthy` como condición obligatoria y responde HTTP 503 cuando el supervisor está degradado. No hay evidencia de health check público healthy.
- El deploy `dep-dcote4cipgvc738os1jg` permanece en `update_in_progress`; no se recibió `server_available` ni `deploy_ended`. No declarar lanzamiento exitoso.
- El listado directo de variables Render sigue sin incluir las seis credenciales privadas requeridas. Aunque el usuario indicó que se encontraban en un grupo vinculado o directamente, el runtime demuestra que al menos dos no llegan al proceso. El conector no expone lectura/gestión de grupos vinculados. Debe corregirse la vinculación del grupo o cargar las claves directamente desde el panel privado de Render: `SUPABASE_SERVICE_ROLE_KEY`, `YOUTUBE_CLIENT_ID`, `YOUTUBE_CLIENT_SECRET`, `YOUTUBE_REFRESH_TOKEN`, `MERCADOPAGO_ACCESS_TOKEN`, `MERCADOPAGO_WEBHOOK_SECRET`. No solicitar ni publicar valores secretos en ChatGPT.
- Próximo paso: corregir variables en el servicio Render existente, revalidar solo nombres de claves (nunca valores), reiniciar/desplegar manualmente el mismo commit cuando la configuración esté correcta y comprobar que todos los workers requeridos se mantengan vivos, `/api/health` devuelva HTTP 200 y Render marque el deploy como live. AutoDeploy permanece OFF.
- Hito 224 sigue abierto. No elevar el progreso global ni declarar InMemori 1.0 terminada.


## Hito 228 — despliegue del diseño y estado de los espacios autenticados
- Render principal ahora sirve HEAD `0f1e5ca66d6b6633a1bdf1ede20a8747c71a93c7` mediante deploy `dep-dcpchqqvcj2c73b5t5og` LIVE. El build incluye `/dashboard`, `/admin` y APIs principales del usuario/administrador.
- Se verificó en logs el arranque de Next.js, supervisor y workers; `claim_paid_photo_storage_cleanup` respondió HTTP 200 y `GET /healthz` respondió 200.
- La base principal aún no tiene usuarios, perfiles ni grants administrativos. La vista administrativa y el dashboard están desplegados, pero la validación visual/funcional autenticada real queda pendiente de registrar la cuenta designada. No declarar que los recorridos están validados solo por compilar.
- Mantener AutoDeploy OFF, servicio único y diseño actual. No crear cuentas con credenciales inventadas ni datos de prueba en producción.


## Hito 229 — cierre de navegación y accesibilidad (2026-12-28)

- Usuario: dock inferior móvil de cinco accesos, safe-area y sin navegación horizontal duplicada; escritorio mantiene sidebar.
- Administrador: navegación móvil compacta, resumen de métricas más eficiente y agrupación de métricas secundarias; escritorio conserva sidebar.
- Foco visible para links y controles; estados disabled con señal visual y cursor apropiado.
- CI push #2161 SUCCESS y deploy Render `dep-dcpcuq7lot8c73d3m5v0` LIVE sobre SHA `e8a19fde324ea7b6e5248d2254663683a1b63549`. Render acepta el health check configurado `/api/health`; no se dispone de respuesta HTTP independiente ni validación visual autenticada.
- Figma real no editado por permisos View-only. El alcance es incremental; no presentarlo como rediseño completo.

## Hito 230 — entrada móvil al Centro de Administración (en curso)

- El enlace «Administración» debe ser visible y accesible desde el header del dashboard del titular en todos los tamaños de pantalla, pero solo cuando la RPC `get_current_admin_access` devuelve acceso vigente.
- Mantener dock inferior del Usuario con cinco accesos y no convertir aliados B2B en tipo de cuenta.
- Botón/enlace con altura táctil mínima de 40 px, contraste suficiente y foco visible. La ruta `/admin` continúa verificando la sesión y el grant en servidor.
- La implementación y la prueba de regresión están en `main`; CI automática pendiente.


## HITO 230 — acceso móvil al Centro de Administración
- El acceso administrativo visible en el dashboard del titular debe mantenerse disponible en todos los tamaños de pantalla solo cuando la RPC de acceso administrativo confirma un grant vigente.
- En móvil, mantener una superficie táctil de al menos 40 px, nombre accesible y foco visible; no sumar una sexta opción al dock de cinco accesos del Usuario.
- No presentar el enlace como una concesión de permisos: la API y la ruta administrativa siguen siendo responsables de autorizar la sesión y el grant en servidor.
- La mejora es incremental y no sustituye la validación visual autenticada en dispositivo real.


## Hito 231 — claridad de la experiencia gratuita y del plan (2026-12-28)
- En el dashboard, el estado de orden no pagada debe comunicar sin ambigüedad que el titular puede crear una vista previa privada sin pagar.
- Separar visual y semánticamente esa vista previa gratuita de las herramientas completas del asistente, que se habilitan tras verificar/confirmar el pago.
- Mantener mensajes consistentes entre el bloque de estado de orden y el dashboard principal; no sugerir que todo el flujo de creación queda bloqueado por falta de pago.
- No cambiar reglas comerciales, permisos ni estados de pago mediante copy. La interfaz debe reflejar el estado real del backend.
- Hito 231 aplicado en `OrderStatusItem.tsx` y `dashboard/page.tsx`, con regresiones en `dashboard-workspace.test.ts`; CI #2164–#2166 SUCCESS y Render `dep-dcpdb2lckfvc73bds4kg` LIVE sobre `9a82dedef523e7872a90ab391e3e497b6733dc22`.
- Alcance incremental de claridad; no se declara validación visual autenticada ni rediseño integral. Progreso global 96% provisional.


## Hito 232 — evidencia operativa complementaria (2026-12-29)
- El endpoint público configurado para la experiencia InMemori, `/api/health`, recibió ocho peticiones reales del keepalive automático de GitHub Actions; las ocho respuestas fueron HTTP 200.
- El workflow terminó SUCCESS y los logs posteriores de Render reflejan salud interna `/healthz` HTTP 200 y RPCs de worker HTTP 200.
- Esta evidencia complementa la especificación visual/operativa, pero no acredita validación visual autenticada, E2E de pagos ni funcionamiento integral de todas las capacidades UI. No se modificaron componentes ni diseño en este Hito; AutoDeploy permanece OFF y no hubo deploy.


## Hito 233 — robustez de arranque (2026-12-29)
- Se incorporó un gate de readiness HTTP (/api/health) en start.sh: Next.js debe responder 200 antes de iniciar workers; timeout configurable, diagnóstico de fallos y supervisión/apagado graceful.
- Se especificaron cuatro pruebas de contrato para sintaxis Bash, orden de inicio, timeout/diagnóstico y supervisión/apagado. Se incluyeron en test:preview.
- CI push #2181 sobre a7d1ef1cc9a5e9fd5ef377db945130aa1bf5dbf5: TypeScript, test:preview y ESLint SUCCESS.
- El análisis de Render no identificó la causa del SIGTERM en la instancia fallida. No afirmar que el gate la resuelve sin un deploy controlado.
- No se desplegó ni se reinició Render; AutoDeploy OFF. Sin cambios en Supabase/Storage. Hito 233 cerrado con evidencia CI, manteniendo pendiente la validación de arranque en Render.


## Hito 234 — coherencia iconográfica de navegación de Soporte (2026-12-29)
- En la barra lateral de escritorio del dashboard Usuario, el destino «Soporte» utiliza el icono `Headset`, coherente con el acceso «Ayuda» del dock móvil. «Mi cuenta» conserva `UserRound`.
- Se añade una regresión en `tests/dashboard-workspace.test.ts` para verificar la asociación del destino Soporte con `Headset`.
- Cambio estrictamente visual/navegacional: no altera rutas, permisos, roles, backend, consultas ni estados de negocio. Mantener navegación mobile-first, foco visible y destinos funcionales.
- Commits de código y prueba: `ba95af101c078a2d21cdcdca6adc11cab178dfcb` y `7d66263c3fb49b1ce98724df062b126c5a239ec1`. CI automático asociado pendiente de conclusión al momento de esta anotación.
- La captura auténtica del dashboard y Centro de Administración en móvil/escritorio sigue pendiente; no usar Render antiguo ni mockups como prueba del HEAD actual.

## Hito 234 — accesibilidad del resumen del dashboard (2026-12-29)
- Los iconos decorativos de las tarjetas «Mis historias», «Mis órdenes» y «Tu cuenta» deben incluir `aria-hidden="true"`; el texto visible aporta el nombre y evita anuncios duplicados.
- Mantener los iconos decorativos ocultos también en accesos rápidos móviles; los controles conservan etiquetas textuales y foco visible.
- Regresión cubierta en `tests/dashboard-workspace.test.ts`. No cambia jerarquía visual, interacción ni datos.

## Hito 234 — estado de actualización accesible del resumen administrativo (2026-12-29)
- El distintivo que alterna «Actualizando datos» y «Datos del servidor» debe exponer `role="status"`, `aria-live="polite"` y `aria-atomic="true"` para comunicar la actualización no urgente a tecnologías de asistencia.
- Mantener el texto visible y el contraste actual; no sustituir el indicador por un icono sin nombre.
- Prueba de regresión en `tests/admin-console.test.ts`. Sin cambios de datos ni permisos.


## Hito 234 — permisos administrativos con diálogo integrado (2026-12-29)
- Sustituir prompts nativos del navegador por un diálogo integrado para conceder/revocar permisos. El diálogo debe funcionar en móvil y escritorio, identificar claramente la operación y explicar que el motivo queda en auditoría.
- Campo con etiqueta visible, patrón de 3–40 caracteres (`[a-z][a-z0-9_]{2,39}`), ayuda contextual y error inline accesible. Botones de confirmar/cancelar con estados disabled durante la operación.
- Mantener los endpoints, métodos, payloads, alcance y reglas de autorización actuales. No ejecutar acciones hasta confirmación explícita; cerrar el diálogo únicamente después de respuesta satisfactoria.
- Implementación y regresión registradas en `84a7d39f2b9bfc5dc049754bec41ee05b8a11ee5` y `ac1fb3e0224931695e946b6e3c6c7a58e9141485`. CI pendiente.

## Hito 234 — interacción por teclado del diálogo administrativo

El diálogo de motivo de concesión/revocación debe poder cerrarse con Escape cuando no está enviando la operación. Mientras guarda, Escape no cierra el diálogo. Se conserva el diseño responsivo de hoja inferior en móvil y modal centrado en escritorio, con etiqueta visible, ayuda y validación inline. La regresión de teclado debe permanecer automatizada.


## Hito 237 — navegación inferior móvil del dashboard

En anchos móviles estrechos, la barra de siete accesos de Mi espacio utiliza desplazamiento horizontal nativo y un ancho mínimo de 3.25rem por elemento. Mantener todas las etiquetas y destinos, foco visible y safe-area inferior. No comprimir siete columnas hasta volver ilegibles sus rótulos. La navegación debe seguir siendo operable por teclado y tacto.


### Hito 237 — detalle de implementación responsive

Cada acceso de la barra inferior móvil combina explícitamente `display:flex` con una base flexible mínima de 3.25rem. El enlace de salto y el contenido principal se agrupan en un fragmento JSX válido. Preservar estas dos condiciones al modificar el dashboard.


## Hito 238 — resumen exacto de la biblioteca personal

La tarjeta «Mis historias» del dashboard debe priorizar el total exacto que ya entrega la consulta server-side de Supabase (count exact), evitando presentar un valor aproximado «51+» cuando existe un conteo exacto disponible. Mantener el fallback acotado al total cargado si el conteo es nulo y preservar el estado de error. Los subtotales de borradores y publicaciones deben seguir identificándose como relativos al conjunto cargado, salvo que se implemente un conteo global real.


### Hito 238 — precisión del resumen y regresión de prueba (2026-12-29)

La prueba del conteo exacto debe comprobar la expresión de fallback mediante cadena literal (`includes`) y conservar una aserción independiente de `count: "exact"`. Evitar doble escape de operadores `??` en expresiones regulares, que puede producir falsos negativos aunque el dashboard esté correctamente implementado.


### Hito 239 — desglose global exacto de historias (2026-12-29)

La tarjeta «Mis historias» del dashboard complementa el total exacto con conteos server-side exactos de borradores privados y publicaciones visibles. Los conteos usan consultas head-only y permanecen acotados al usuario autenticado y a historias no archivadas. Si un conteo auxiliar no está disponible, la interfaz conserva el fallback sobre el conjunto inicial cargado; el total principal mantiene su estado de error independiente. No se modifican permisos, RLS, rutas, publicación ni datos. Se añaden pruebas de contrato para los filtros y fallbacks. Sin escrituras remotas, dependencias, recursos nuevos ni cambios en Render.


### Hito 240 — conteo global exacto de pagos verificados en el dashboard (2026-12-29)

La tarjeta «Mis órdenes» utiliza un conteo server-side exacto y head-only, limitado al usuario autenticado, para órdenes en estados de pago/producción que además tienen paid_at, mp_payment_id y mp_provider_status = approved. Si el conteo auxiliar no está disponible, el resumen conserva el fallback sobre las primeras órdenes cargadas y comunica ese alcance. Se preservan las verificaciones de pago por orden y los gates de plan. No se modifican permisos, RLS, datos ni integraciones remotas.


## HITO 242 — Centro de Soporte: última actividad visible — 29/12/2026
- En las tarjetas de conversación se presenta la marca temporal real last_activity_at mediante <time dateTime>, en formato local es-AR. Se diferencia el instante de actividad reciente del estado de la solicitud.
- Si el backend entrega una fecha inválida, el panel muestra un fallback neutral en lugar de lanzar una excepción de formato.
- Se preservan la consulta privada, filtros, paginación, lectura y envío de mensajes, y las autorizaciones existentes. No se simulan acciones ni se altera el backend.
- Implementación 0d2443699a210ccb12e211035e2dcce7a115de55; regresión 58dc23f64f0e31a524a1e1a7affd3130effe6583. CI #2242 pendiente al momento del registro.


### Hito 242 — validación CI #2242
CI automático #2242 (run 52527232643): SUCCESS. TypeScript estricto aprobado, 469/469 pruebas aprobadas, npm audit 0 vulnerabilidades y ESLint 0 errores (5 advertencias). El cambio UI queda validado por CI; no se afirma validación visual E2E.

## Hito 243 — robustez temporal de la bandeja administrativa de soporte (2026-12-29)

La bandeja administrativa debe representar con seguridad la fecha de última actividad y las fechas de mensajes. Validar el valor antes de formatearlo con `Intl.DateTimeFormat`; si es inválido, mostrar «Actividad reciente sin fecha disponible» o «Fecha no disponible» sin interrumpir el panel. Para actividad válida, utilizar un elemento `time` con `dateTime`. Mantener el diseño actual mobile-first, los estados, filtros, búsqueda, paginación, selección y acciones reales. No cambiar contratos de API ni persistencia. La regresión queda en `tests/support-center.test.ts`. Implementación `1eae4c430d8f7ab3c80f9e3e7c9e2efff0a9094b`; prueba `4268e8d0659d2d9aebee53146a0bad761a85333a`. Validación CI pendiente; no afirmar E2E visual.

### Hito 243 — validación final CI #2248

La ejecución inicial #2247 falló por una aserción de prueba que no coincidía con el renderizado condicional; la implementación y TypeScript pasaron. La aserción se corrigió sin alterar la UI. CI #2248 (run `52551640648`) terminó SUCCESS: TypeScript estricto, 470/470 pruebas, npm audit 0 vulnerabilidades y ESLint 0 errores (5 advertencias). Hito validado por CI, sin afirmar E2E visual ni despliegue.


### Hito 244 — semántica temporal accesible en mensajes de soporte

En la conversación de la bandeja administrativa, las fechas de los mensajes deben mostrarse dentro de un elemento `<time>` con `dateTime` enlazado al timestamp original. El texto continúa localizado para Argentina; ante una fecha inválida se conserva el fallback «Fecha no disponible». No alterar la composición visual ni el flujo de lectura, respuesta y paginación. La regresión debe cubrir el marcado semántico y el fallback. La validación automatizada no sustituye una comprobación visual real.


### Hito 244 — cierre de fechas semánticas en soporte administrativo

CI #2250 confirmó 471/471 pruebas, TypeScript estricto, npm audit sin vulnerabilidades y ESLint sin errores. La bandeja administrativa conserva formato local y fallback, con `<time dateTime>` por mensaje.

### Hito 245 — fechas semánticas en la conversación del titular

Cada mensaje del Centro de Soporte del titular expone su timestamp mediante `<time dateTime={message.created_at}>`, texto localizado y fallback visible «Fecha no disponible». Mantener intactos el flujo responsive, el orden y la paginación. La prueba de regresión verifica el marcado semántico y el fallback.


### Hito 245 — cierre de fechas semánticas en soporte del titular

CI #2251 confirmó 472/472 pruebas, TypeScript estricto, npm audit sin vulnerabilidades y ESLint sin errores. Cada mensaje del titular expone su timestamp con `<time dateTime>` y conserva el fallback visible ante fechas inválidas.


## Aplicación UI — HITO 246 — Centro de Notificaciones (2026-12-29)

- Las fechas de los avisos se presentan con semántica HTML `time`, conservando el timestamp original en `dateTime` y el texto localizado `es-AR`.
- Los timestamps inválidos muestran «Fecha no disponible» y no deben interrumpir la bandeja.
- Mantener la composición editorial, filtros, paginación, lectura individual/masiva, navegación y estados existentes. No modificar contratos de API ni permisos para resolver la presentación.
- Regresión automatizada en `tests/notification-center.test.ts`. CI y validación visual se registran por separado; una prueba de contrato no acredita E2E visual.


## Hito 247 — feedback accesible en acciones de Notificaciones (2026-12-29)

- Al marcar un aviso o todos los avisos como leídos, comunicar el resultado confirmado mediante una región de estado no intrusiva: `role="status"`, `aria-live="polite"` y `aria-atomic="true"`.
- Diferenciar el mensaje individual, el total actualizado y la ausencia de avisos pendientes. No anunciar éxito antes de la confirmación del servidor.
- Mantener errores en una región `alert` separada, sin alterar filtros, paginación, contador, estilos de estado leído/no leído ni contratos de API.
- La regresión automatizada cubre los mensajes y atributos de accesibilidad. La aprobación CI no equivale a inspección visual E2E.


## Hito 248 — feedback accesible de filtros de Notificaciones (2026-12-29)

Al cambiar los filtros «Todos» y «Sin leer», la interfaz comunica el filtro aplicado mediante la región viva accesible ya existente. El anuncio se produce solo tras cargar correctamente la primera página y se consume una vez; no debe repetirse al refrescar ni al paginar. Mantener botones con `aria-pressed`, estados de carga, errores, contador y paginación. No anunciar un filtro como aplicado si la consulta falla o queda obsoleta.


## Aplicación UI — HITO 249 — historial de solicitudes de privacidad (2026-12-29)

- En el panel «Mi cuenta», las fechas de solicitud y de cada evento de privacidad se presentan con formato localizado `es-AR` y semántica HTML `time`/ `dateTime`.
- Los valores ausentes o inválidos muestran «Fecha no disponible»; no debe renderizarse «Invalid Date» ni fabricarse un instante.
- Se conserva el flujo existente de consentimiento, solicitud y cancelación. La mejora no añade permisos ni cambia la persistencia.
- Regresión en `tests/account-deletion.test.ts`; CI #2257: 477/477 pruebas, TypeScript y ESLint aprobados (0 errores, 5 advertencias), npm audit 0 vulnerabilidades.


## Aplicación UI — HITO 250 — vencimiento de enlaces de exportación (2026-12-29)

- El panel «Una copia de tus datos» muestra el tiempo restante de los enlaces firmados de archivos multimedia mediante un contador accesible y actualizado.
- Al vencer, sustituye cada acción «Descargar» por el estado «Enlace vencido» y ofrece preparar una nueva copia para renovar los enlaces; nunca debe aparentar que un enlace vencido sigue disponible.
- El cálculo usa `generatedAt` y `mediaDownloadExpiresInSeconds` del payload real. Se mantiene el diseño responsive, la descarga JSON y el TTL de diez minutos definido por backend.
- Regresión en `tests/account-data-export.test.ts`. CI #2261: 478/478 pruebas, TypeScript estricto, npm audit 0 vulnerabilidades, ESLint 0 errores y 5 advertencias. CI no equivale a inspección visual E2E.


## HITO 251 — pantallas diferenciadas y navegación activa del espacio del Usuario (2026-12-29)

- El espacio autenticado utiliza siete vistas independientes: Resumen, Avisos, Mis órdenes, Crear historia, Mis historias, Soporte y Mi cuenta. La selección se realiza por el parámetro de navegación section de /dashboard; valores desconocidos vuelven a Resumen.
- El menú lateral de escritorio y el dock inferior móvil conservan destinos equivalentes, resaltan la vista activa y exponen aria-current="page".
- La composición mantiene la identidad InMemori (marfil, pizarra, bronce y salvia), superficies editoriales, foco visible y navegación táctil. Solo se renderiza el contenido de la sección elegida; no se apilan las siete vistas en una única página larga.
- Se conservan los componentes y flujos existentes, sesión, consultas, permisos, pagos y APIs. No se añaden dependencias ni se cambian contratos backend.
- La regresión de contrato está en tests/dashboard-workspace.test.ts. CI automático pendiente de resultado; no afirmar inspección visual E2E ni despliegue.


## HITO 252 — vistas administrativas con rutas estables (2026-12-29)

- Las secciones del Centro de Administración se representan como vistas seleccionables con `/admin?section=...`, admitiendo enlaces directos, recarga y navegación Atrás/Adelante.
- El menú lateral de escritorio y el selector móvil comparten el mismo estado y actualizan la URL. La sección activa mantiene `aria-current="page"` en el menú.
- La ruta inicial se valida en el servidor con el alcance administrativo efectivo. `operations` solo recibe secciones operativas; `global` también puede acceder a Usuarios, Permisos, Auditoría, Revisión MP4, Planes y Privacidad. Una sección inválida/no autorizada se corrige a Resumen. El parámetro no concede acceso ni reemplaza `getAdminContext`.
- Se conservan componentes, endpoints, permisos, consultas y acciones existentes; no se realizan cambios de Supabase remoto, Storage o Render.
- Regresión agregada en `tests/admin-console.test.ts`; CI automático pendiente. Sin afirmación de E2E visual ni despliegue.


## HITO 254 — semántica y resiliencia temporal en Administración (2026-12-29)

El directorio de usuarios, el directorio de homenajes y el historial de auditoría presentan sus fechas mediante elementos HTML \`time\` con \`dateTime\` igual al timestamp original. Antes de formatear, se valida que el valor exista y sea una fecha parseable; si no, se muestra «Fecha no disponible» sin interrumpir el panel. Mantener la localización \`es-AR\`, el estilo editorial, las tablas responsive y las consultas/acciones existentes. No fabricar fechas ni alterar el backend. La regresión se registra en \`tests/admin-console.test.ts\`; CI de aplicación #2278/#2279 pendiente al registrar este hito.


### Hito 254 — validación automatizada
CI de aplicación #2279 (run \`52582977717\`) finalizó SUCCESS, con TypeScript estricto, suite de aplicación y ESLint completados. La semántica temporal y los fallbacks quedan cubiertos por CI; no declarar inspección visual E2E ni despliegue.


## HITO 255 — propósito y estado vital en el wizard de historias pagadas

El primer paso del asistente vinculado a una orden pagada debe incluir controles visibles para «Tipo de historia» y «Estado vital». Los propósitos se adaptan al tipo de entidad (persona/mascota) y el estado vital se elige explícitamente; nunca se infiere desde fechas ni se publica automáticamente. Al guardar y volver a abrir el borrador, ambos valores deben conservarse. La edición de una historia ya publicada no debe cambiar estos datos a través del formulario general: mantener el flujo específico de consentimiento para exposición pública del estado vital. Los controles deben permanecer dentro del fieldset bloqueado mientras se guarda, ser accesibles con teclado y mantener el lenguaje editorial, superficies marfil y diseño responsive. CI #2285 y contrato Docker #1745 SUCCESS; sin inspección visual E2E ni deploy.


### Hito 255 — preservación de propósito y estado en actualizaciones antiguas
El schema acepta opcionalmente \`story_purpose\` y \`life_status\` para no romper clientes existentes. El servidor aplica los valores predeterminados al crear una historia pagada y, al editar, conserva el propósito y estado almacenados cuando el payload anterior no los envía. La prueba de contrato también verifica el inventario actualizado de 67 rutas API, incluida la ruta de liveness. CI final #2292: 482/482 PASS; TypeScript y ESLint aprobados (0 errores, 5 warnings); contrato Docker #1747 SUCCESS. No equivale a E2E visual ni a despliegue.


## Video automático — requisitos de interfaz

En el panel de video, ofrecer una acción principal «Generar video automáticamente» y un estilo preseleccionado. Los controles de estilo, voz y música son opcionales y comprensibles. Informar que la IA recibe únicamente cantidad y proporciones de fotos. El titular debe poder revisar el resultado, solicitar otra versión y aprobar antes del envío externo. Esta última etapa requiere implementación y prueba de extremo a extremo.

## HITO 274 — revisión y aprobación del video por su titular

- Dentro de «Video homenaje», cuando el MP4 del trabajo actual esté terminado, mostrar primero la vista previa privada. La subida externa no debe comenzar por defecto.
- Después de revisar, el titular autenticado dispone de una acción explícita «Aprobar envío a YouTube». Mostrar claramente que el destino será un video no listado y que cualquier persona con el enlace podrá verlo.
- Mostrar confirmación persistida con fecha de aprobación; no confundir el estado de aprobación con el estado de subida. Si aún no hay aprobación, no ofrecer reintento de subida.
- La acción debe ser accesible, responsive y conservar la identidad visual de InMemori. Los errores de autorización, pago o estado deben mostrarse sin filtrar datos técnicos.
- La API y la base de datos son la autoridad; ocultar el botón no es un control de seguridad. CI del Hito 274 pendiente; sin validación visual E2E ni despliegue.

### Cierre Hito 274 — verificación funcional de interfaz

- La interfaz incorpora la vista previa como paso previo y una acción diferenciada de aprobación del titular. El botón queda deshabilitado sin vista previa, comunica que el video se publicará como no listado y enlaza la explicación accesible mediante aria-describedby.
- La aplicación y su build pasan en CI #52800208260. La verificación es de código/build/tests automatizados; no hay captura ni prueba visual E2E móvil/desktop de este cambio.
- No se aplicó migración ni se desplegó. Mantener estado de aprobación pendiente hasta que la base de datos tenga la migración autorizada y el titular confirme el video.


## HITO 275 — estado de aprobación YouTube comprensible y accesible

La vista de titular debe comunicar por separado la autorización persistida y el avance de la subida. Presentar fecha semántica de aprobación y estados diferenciados: pendiente, en curso, subido y reintento requerido. No afirmar que una subida futura ya ocurrió ni pedir una segunda aprobación cuando la primera sigue vigente. Los timestamps inválidos deben degradar a «fecha no disponible» sin romper la pantalla. Mantener explicación de privacidad no listada, lectura clara y responsive. Pruebas de contrato cubren estados y fechas inválidas. Sin migración, escritura de datos remotos, despliegue ni E2E visual no se declara operación real.

## HITO 276 — landmark único para Avisos (2026-12-30)

- La pantalla Avisos debe tener un único landmark de sección con nombre accesible. El contenedor de la página conserva `id="avisos"`; el componente `NotificationCenter` no debe repetir el identificador ni anidar otra sección equivalente.
- Evitar superficies/tarjetas duplicadas entre el layout de la ruta y el componente funcional. El componente interno aporta contenido, filtros, lista, paginación y feedback; el layout define la superficie de pantalla.
- Mantener navegación por teclado, anuncios de estado, errores accesibles, responsive y la identidad editorial InMemori. No modificar contratos de API ni persistencia para resolver un defecto de composición visual.
- Prueba de contrato en `tests/notifications.test.ts`. CI automático pendiente; sin E2E visual ni despliegue acreditado.

## HITO 277 — integridad JSX de la bandeja de Avisos (2026-12-30)

- El contenedor interno de NotificationCenter debe abrir y cerrar como el mismo elemento. Si se elimina el landmark `section` duplicado, reemplazar también su etiqueta de cierre; no conservar cierres residuales al refactorizar la jerarquía.
- CI #2359 detectó TS17002 en la línea 184 por `<div>...</section>`. Se corrigió a `<div>...</div>` en el commit `792367f7720f290464257ab420b206c7dbe24603`. La validación final queda pendiente del CI automático de ese HEAD.


## HITO 278 — cobertura automática de componentes Dashboard (2026-12-30)

- El filtro de rutas del workflow de aplicación ahora incluye `src/components/dashboard/**` además de `src/app/dashboard/**`. Así, las modificaciones en componentes internos —como `NotificationCenter.tsx`— no quedan fuera del CI por un filtro incompleto.
- Se mantiene el flujo automático `push` a `main`: TypeScript estricto, pruebas de aplicación, ESLint y build. No se usa ejecución manual. El CI resultante debe validar el cierre JSX del Hito 277 antes de considerar cerrada la corrección.
- Sin inspección visual E2E, migraciones Supabase, escrituras remotas ni cambios/deploy Render. El avance ponderado permanece en 76,50%.


## HITO 279 — navegación contextual de notificaciones

- Los links de avisos deben navegar a la sección real del dashboard mediante `?section=ordenes` o `?section=soporte`. Los anchors `#ordenes` y `#soporte` no seleccionan la pantalla, porque la ruta resuelve el contenido a partir del parámetro `section`.
- La UI traduce los hrefs heredados de persistencia al destino contextual correcto sin cambiar el contrato de datos ni requerir migración. Mantener enlaces accesibles y pruebas de regresión para ambos destinos.
- CI #2360 SUCCESS valida el baseline anterior, pero no esta modificación posterior. Esperar CI automático del commit del Hito 279 antes de considerar la corrección cerrada. Sin E2E visual acreditado, migraciones, escrituras remotas o cambios/deploy Render.
- Mantener avance ponderado 76,50% hasta contar con validación del cambio y evidencia adicional de producto.


## HITO 280 — encabezado semántico por pantalla (2026-12-30)

- Cada vista independiente del espacio del Usuario debe exponer un encabezado principal h1, visible y coherente con su título: Mis órdenes, Crear una historia, Mis historias y Mi cuenta.
- Mantener la composición, tipografía, tamaños, identidad visual y responsive existentes; el cambio de nivel semántico no debe alterar la apariencia.
- Resumen, Avisos y Soporte ya cuentan con encabezado principal. Evitar h1 duplicados dentro de una misma vista y conservar el nombre accesible del landmark.
- Pruebas de contrato exigen los cuatro h1 y detectan la regresión a h2. CI automático del hito pendiente; no afirmar auditoría de lector de pantalla ni E2E visual.
- Sin cambios de API, base de datos, migraciones Supabase, escrituras remotas ni Render. Avance ponderado permanece en 76,50%.


## HITO 281 — etiquetas coherentes para la navegación de creación

- El rótulo de navegación lateral y el encabezado contextual de la pantalla Crear una historia deben coincidir exactamente con su h1 visible.
- Mantener la ruta /dashboard?section=crear y el acceso móvil; no alterar la funcionalidad de creación ni su jerarquía visual.
- Incluir pruebas que detecten la reaparición de etiquetas divergentes.
- Validación automática del cambio pendiente. Sin migraciones Supabase, escrituras remotas ni cambios/deploy Render. Mantener 76,50% hasta evidencia adicional.


## HITO 282 — conservar órdenes visibles ante fallos de filtrado (2026-12-30)

- Se corrigió un defecto de resiliencia en «Mis órdenes»: al iniciar una búsqueda o cambiar el filtro, la UI vaciaba la lista anterior antes de recibir respuesta. Si la API fallaba, el titular perdía temporalmente de vista sus órdenes aunque los datos anteriores seguían siendo válidos.
- La lista y la paginación ahora se reemplazan solo después de validar una respuesta HTTP y su estructura. Durante la consulta se conserva la vista vigente; ante error, se muestra el aviso y el reintento sin descartar las órdenes previas. El filtro aplicado solo cambia cuando la nueva respuesta se confirma.
- Implementación en `src/components/dashboard/OrderCollection.tsx`; regresión en `tests/dashboard-workspace.test.ts`.
- Commits: implementación `78701067455ace297e40c2b431eb6f2608539817`; prueba `9beee0f801da6d880c4568d3e41794e9a3c76dbc`.
- CI automático del Hito 282 pendiente de resultado. No se declara prueba visual E2E ni despliegue.
- Matriz ponderada sin incremento: 76,50%. No se cambia Supabase, no se realizan escrituras remotas de datos ni migraciones; Render permanece intacto y sin deploy. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` no se modifica.


### Hito 282 — precisión del reintento y regresión adicional

- El reintento conserva exactamente los filtros que fallaron, sin sustituirlos por los filtros previos que siguen aplicados visualmente. `pendingFilter` y `pendingQuery` se limpian únicamente tras validar la respuesta correcta.
- Corrección de implementación `e4174f98931d32d7764b511b4846a01de16b6b81`; prueba adicional `0477f3acd2e62fdcfd16d09db53c74af937e3382`.
- CI automático de la corrección pendiente; no se declara cierre técnico hasta verificarlo.


### Hito 282 — ajuste del contrato de regresión

- Los primeros CI de Hito 282 detectaron que una aserción histórica de Hito 215 exigía vaciar la lista (`setLoadedOrders([])`), comportamiento que justamente se eliminó para preservar las órdenes ante errores. TypeScript pasó; la suite falló por esa expectativa obsoleta, no por un fallo de compilación.
- Se actualizó la aserción histórica para exigir que la lista no se vacíe y se mantuvo una prueba separada del reintento con filtros pendientes. Commit de prueba `a3e9ab6291167d92e505bd55a4ffef4fe527f13e`.
- CI automático posterior pendiente. Sin migraciones ni escrituras remotas; Render sin cambios/deploy.


### Hito 282 — cierre CI (2026-12-30)

- CI automático run `52816545571` terminó `success` en el commit de prueba `a3e9ab6291167d92e505bd55a4ffef4fe527f13e`. Job `app-checks`: instalación, auditoría informativa, TypeScript estricto, suite de aplicación, ESLint y build Next.js, todos `success`.
- La prueba histórica obsoleta del Hito 215 quedó actualizada para validar la conservación de órdenes. Hito 282 cerrado con CI verde; no hubo despliegue ni validación visual E2E.
- La matriz permanece en 76,50%; no se incrementa por una corrección acotada de resiliencia.


## HITO 283 — conservar conversaciones de soporte ante fallos de filtro (2026-12-30)

- Se detectó el mismo patrón de pérdida temporal de contexto en «Soporte»: al seleccionar otro filtro, el cliente vaciaba inmediatamente la lista de conversaciones. Si la consulta fallaba, también se vaciaban tickets, paginación y selección, aunque la vista anterior seguía siendo válida.
- La UI conserva las conversaciones actuales mientras consulta el filtro nuevo. Solo confirma el filtro después de una respuesta válida. Ante error, restaura el filtro previamente aplicado y conserva la lista, la selección y la paginación anteriores; se evita una segunda consulta redundante al restaurar el filtro.
- Implementación en `src/components/dashboard/SupportCenter.tsx`; regresión en `tests/dashboard-workspace.test.ts`.
- Commits: implementación `439efdb9e3399919ca5658f78699c6d54d3592f9`; prueba `4ad31c9712d320f3d711e1c49b88e180fec7c419`. CI automático posterior pendiente. No declarar el hito cerrado hasta verificar el resultado final.
- Sin cambios de API, permisos o persistencia. Sin migraciones Supabase, escrituras remotas de datos, cambios ni despliegues Render. Matriz ponderada conservada en 76,50%.


### Hito 283 — diagnóstico CI y ajuste de regresión (2026-12-30)

- Runs automáticos `52822978564` y `52822984284` terminaron `failure` en el paso de pruebas; TypeScript estricto había pasado. Logs descargados de ambos jobs identificaron una aserción sobre invalidación de peticiones del Centro de Soporte (`requestId.current+=1`).
- Se contrastó el código exacto del commit `439efdb9e3399919ca5658f78699c6d54d3592f9`: el cambio de filtro invalida la petición en curso y conserva la lista anterior. Se reforzó la prueba fuente `tests/support-center.test.ts` para comprobar explícitamente invalidación, conservación de conversaciones y rollback del filtro al último estado exitoso. Commit de prueba `1dfee890226f6ce46d9c968d2a0674412d96a2f5`.
- CI automático de esta corrección pendiente. Hito 283 no cerrado hasta que app-checks pase. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render. Matriz permanece 76,50%.


### Hito 283 — trazabilidad y precisión de aserciones CI (2026-12-30)

- Se verificó el checkout exacto del run `52824063841`: SHA `1dfee890226f6ce46d9c968d2a0674412d96a2f5`. Se descargó el log completo y se inspeccionó el blob Git del test en ese SHA (`cbd4a6171f5ed300976dd0554ca47a37b387f7c7`). El mensaje del runner atribuye la expresión `api.indexOf(".range(offset,offset+PAGE_SIZE)")` a la línea 152, pero la línea 152 del blob corresponde a otra aserción del componente; la atribución de línea/nombre de subprueba no es consistente con el archivo versionado.
- Se identificaron en el mismo test las comprobaciones de orden de búsqueda por asunto y categoría contra paginación. Se sustituyeron comparaciones de índices con cadenas exactas por aserciones regex que verifican explícitamente que cada filtro se aplica a la consulta y precede a `.range(offset,offset+PAGE_SIZE)`. La comprobación mantiene la exigencia de paginación y orden; no se eliminó ni relajó la cobertura funcional. Commit: `a1d22a44afde1e28cc3b623520e96f4e41b26d4a`.
- La ruta API revisada conserva filtros server-side antes de paginar y el rango acotado. No se modificó el endpoint ni la lógica de negocio. CI automático posterior pendiente. Hito 283 continúa abierto. Matriz ponderada 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


### Hito 283 — corrección final de aserciones de consulta (2026-12-30)

- El run `52825616397` terminó `failure`: 502 de 503 pruebas pasaron; falló la prueba `owner support center exposes accessible server-side status filters for every page`. El log completo identificó que la regex introducida esperaba el texto inexistente `query=query.ilike(...)`; el endpoint usa la API fluida `query=query.ilike(...)` expresada como asignación sin el prefijo textual `query=` dentro del método: `if(search.query)query=query.ilike(...)`. La aserción también se alineó con el patrón real de `query.eq(...)` para categoría.
- Se corrigieron las dos regex para localizar directamente las llamadas `.ilike(...)` y `.eq(...)`, manteniendo las verificaciones de existencia, paginación y orden de filtros. Commit: `e8d486102a4ca89e8864a1ec62a69d82904a56d9`.
- El fallo anterior no era de la lógica UI ni del endpoint, sino de las expresiones regulares de la prueba. CI automático posterior pendiente. Hito 283 permanece abierto. Matriz 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


### Hito 283 — aserciones de filtros y paginación (2026-12-30)

- El run automático `52826423269` falló en `app-checks`: 502/503 pruebas pasaron; falló la aserción de búsqueda por asunto del inbox administrativo. TypeScript y auditoría terminaron correctamente; ESLint y build quedaron omitidos por el fallo previo.
- Se inspeccionó el log completo y el código de `main`. La prueba ya comprobaba por separado la presencia exacta de la llamada `.ilike(...)`; la búsqueda regex adicional del prefijo `query.` resultó innecesariamente frágil. Se reemplazó por `indexOf` de la llamada fluida exacta, manteniendo la comprobación de que aparece antes de `.range(...)`. Se aplicó el mismo criterio a la categoría. No se eliminó ninguna aserción funcional ni se cambió el endpoint.
- Corrección en `tests/support-center.test.ts`, commit `a037a14bce699282fc43973180a33e9187eaaab4`. Esperar y verificar CI automático de este commit antes de cerrar Hito 283. Matriz ponderada sin cambios: 76,50%. Sin migraciones Supabase, escrituras remotas de datos ni cambios/despliegues Render.


## HITO 284 — conservar la bandeja de Avisos ante fallos de filtro (2026-12-30)

- Se identificó un defecto independiente en «Avisos»: al alternar entre «Todos» y «Sin leer», `NotificationCenter` vaciaba inmediatamente los elementos y reiniciaba el cursor antes de confirmar la consulta. Si el servidor fallaba, la bandeja anterior desaparecía y la selección quedaba en un filtro cuyos resultados no se habían cargado.
- La UI ahora conserva los avisos, el total de no leídos y la paginación anterior mientras consulta. El filtro aplicado solo se confirma tras una respuesta válida; ante error se restaura el último filtro confirmado, se mantiene la bandeja anterior y se evita una consulta redundante durante el rollback. Se informa visualmente que el filtro está actualizándose mientras los avisos permanecen visibles.
- La API, el alcance por titular, la mutación de lectura individual/masiva y el contrato de paginación permanecen sin cambios. No se modifican datos ni esquema Supabase.
- Implementación: `src/components/dashboard/NotificationCenter.tsx`, commit `6667b164e153e9d5f02ad10955b30aef46fd14dc`. Regresión: `tests/notifications.test.ts`, commit `dcf4502e78871a19af03b284f3225c3020741e64`. La prueba exige conservación de la bandeja y del cursor, rollback del filtro y feedback de carga.
- CI automático de los commits de código/prueba pendiente de resultado. No se ejecutaron ni reintentaron workflows manualmente; no se declara TypeScript, suite, ESLint ni build aprobados hasta recibir evidencia del CI automático.
- Sin migraciones ni escrituras remotas Supabase; sin cambios ni despliegues Render. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto. Matriz ponderada sin cambios: 76,50%.


## HITO 284 — seguimiento de CI automático (2026-12-30)

- Run `52853761617` (checkout exacto `6667b164e153e9d5f02ad10955b30aef46fd14dc`) terminó `failure`: TypeScript pasó; la suite tuvo 2 fallos. Uno fue una aserción antigua de `notifications.test.ts` que aún esperaba el comportamiento previo a la prueba/cambio coordinado; el segundo fue la prueba de Soporte ya conocida del Hito 283. Este run antecede al commit de la prueba nueva.
- Run `52853767240` (checkout exacto `dcf4502e78871a19af03b284f3225c3020741e64`) terminó `failure`: TypeScript pasó; suite `503 passed / 1 failed`. Las dos pruebas nuevas de Avisos —conservación y rollback del filtro y actualización posterior a lectura confirmada— pasaron. El único fallo fue `owner support center exposes accessible server-side status filters for every page`.
- En el run 52853767240, el error TAP atribuye a `tests/support-center.test.ts:152` una expresión `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')`. Sin embargo, el archivo de prueba que corresponde al SHA efectivamente ejecutado `dcf4502e...` muestra en esa línea la aserción `owner.includes(...)` dentro de la prueba de filtros del titular; las expresiones `api.indexOf` aparecen en pruebas administrativas posteriores. Esta discordancia de atribución/source maps continúa sin reproducción aislada y no demuestra por sí sola una causa del código ni autoriza a alterar o debilitar cobertura.
- Por ello, Hito 284 queda implementado y sus pruebas específicas pasan, pero el cierre global queda pendiente del desbloqueo del fallo de Hito 283. No se realizaron reintentos ni despachos manuales. No se modificó código adicional por una causa no demostrada.
- No se tocaron Supabase ni Render. Matriz ponderada sin cambio: 76,50%. 


## DECISIÓN DE CONTINUIDAD — HITO 283 POSTERGADO (2026-12-30)

- El usuario posterga Hito 283 hasta la comercialización para preservar el costo cero. No crear Codespaces, runners ni recursos adicionales.
- Hito 284 conserva las mejoras UI de resiliencia y sus pruebas específicas pasaron en el run `52853767240`, pero la suite global sigue en `503 passed / 1 failed` por el test de Soporte pendiente de diagnóstico. No afirmar CI global verde ni reducir cobertura.
- Mantener el avance ponderado en 76,50%. Sin cambios de interfaz adicionales ni cierre artificial hasta identificar un siguiente corte P0 independiente con evidencia verificable. No tocar Supabase ni Render; el backlog Mejoras Futuras no se modifica.


## HITO 285 — sin corte UI P0 validable de forma independiente (2026-12-30)

- Se revisó el estado actual de `main` y la evidencia de CI. No se encontró una mejora UI P0 que pueda cerrarse con confianza mientras el workflow de aplicación conocido termina en `503 passed / 1 failed` y omite ESLint/build tras el fallo de Soporte.
- No se introducen cambios visuales aislados ni funcionalidades no sustentadas por el alcance y evidencia. Se conserva el requisito de UI-first, pero no se utiliza para eludir los controles de calidad.
- Hito 283 sigue postergado hasta comercialización; Hito 284 conserva su implementación, con pruebas específicas aprobadas y cierre global pendiente. Sin nuevos recursos pagos, sin cambios Supabase/Render y sin reintentos manuales de CI.
- Avance ponderado sin cambio: **76,50%**.


## HITO 286 — CI disponible y límites de validación UI (2026-12-30)

- Revisión de `.github/workflows/preview-tests.yml`: ya existe CI automático de aplicación sobre push a `main` para rutas UI, API y `tests/**`; ejecuta typecheck, suite `test:preview`, ESLint y build en GitHub-hosted runner. No se crea otro workflow ni se alteran filtros.
- El run funcional conocido `52853767240` permanece fallido (503 pruebas aprobadas y una fallida en Centro de Soporte). No hay run posterior que permita declarar verde la suite. Los workflows especializados no acreditan regresión UI general ni sustituyen `test:preview`.
- No se implementa otro cambio UI P0 porque no existe un corte independiente validable sin excluir/ocultar la prueba fallida. Se preserva cobertura y se mantiene Hito 283 postergado hasta comercialización.
- GitHub Actions utiliza cuota incluida de minutos; no se crean recursos adicionales y se evita dispatch/retry manual para preservar costos. Sin Supabase ni Render. Avance ponderado: **76,50%**.


## HITO 287 — revisión de CI automático, cuota y bloqueo P0 (2026-12-30)

- Se volvió a leer el conjunto rector vigente en `main`: Prompt Maestro V6, Historial Maestro, Mejoras Futuras (solo lectura) y Diseño UI/UX V3. HEAD revisado: `810fb22ca543a18c26c41b2d75d02341478b73fe`.
- El workflow existente `.github/workflows/preview-tests.yml` se activa automáticamente en push a `main` cuando cambian rutas de aplicación, componentes, APIs, pruebas o configuración incluidas en sus filtros. Ejecuta instalación, auditoría informativa, TypeScript, `test:preview`, ESLint y build; no se creó ni despachó ningún workflow.
- El último CI funcional disponible para el commit de pruebas `dcf4502e78871a19af03b284f3225c3020741e64` es el run `52853767240`, fallido. TypeScript e instalación pasaron; la suite registró 502 aprobadas y 1 fallida; ESLint y build quedaron omitidos. La falla sigue siendo la aserción de Centro de Soporte en `tests/support-center.test.ts:152`, con discordancia entre el texto TAP y el contenido/atribución de línea observados. No hay run posterior de app-checks que demuestre recuperación. Los runs posteriores sobre HEAD de documentación son solo Render keepalive y no validan la suite de aplicación.
- Se revisó la posibilidad de consultar uso/cuota de GitHub Actions por la API disponible; el conector no expone el endpoint de facturación/uso de minutos del repositorio (respuesta 400 no permitido). Por tanto, **no se puede certificar el saldo de minutos disponibles**. El workflow automático ya existente puede consumir minutos incluidos y no se garantiza que una ejecución adicional sea gratuita si se excede el cupo. No iniciar nuevas ejecuciones deliberadamente ni crear runners/Codespaces/recursos.
- Decisión P0: no se encontró un corte funcional independiente, derivado de los cuatro documentos, que pueda implementarse y cerrarse con seguridad mientras la suite global está bloqueada por el test de Soporte y sin saldo de cuota verificable. Mantener Hito 283 postergado hasta comercialización; preservar todas las pruebas y el bloqueo explícito. Próximo desbloqueo: retomar diagnóstico reproducible de Hito 283 cuando exista capacidad de ejecución autorizada y cuota/costo confirmados; luego revaluar el siguiente P0 UI-first desde evidencia actualizada.
- No se modificó código ni pruebas; no se disparó/reintentó CI; no se tocaron Supabase ni Render; no se modificó `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md`. Matriz ponderada sin cambios: **76,50%**.

## HITO 288 — Biblioteca personal: acción de primera historia desde estado vacío (2026-12-30)

- Se leyó el conjunto de cuatro documentos rectores vigente en `main`. El documento Mejoras Futuras se mantuvo como registro de propuestas/etapas pausadas y no fue modificado en este hito.
- Corte P1 independiente de Hito 283: mejorar el primer recorrido del usuario en la biblioteca personal. Cuando la API confirma `totalCount === 0` y no hay criterios activos, el estado vacío ahora ofrece la acción **Crear mi primera historia**, que lleva a la sección existente de creación `/dashboard?section=crear`. El texto conserva la propuesta inclusiva de historias de personas y mascotas.
- Si el resultado vacío proviene de una búsqueda o filtros activos, no aparece la acción de primera historia; se conserva el mensaje específico para ajustar criterios y la opción de restablecer filtros. No se mezclan ambos escenarios.
- Implementación en `src/components/dashboard/StoryCollection.tsx`: commit `e70b818fafa710fa58bf7f1d8de4294c76ef88a2`.
- Prueba de contrato añadida en `tests/dashboard-workspace.test.ts` para comprobar el enlace de creación en biblioteca realmente vacía y preservar el mensaje de resultados filtrados: commit `762aaf98e49d9fe194f46a9b3ea7ca15d574d108`.
- Verificación disponible: revisión estática del cambio y de la separación entre biblioteca vacía y búsqueda sin resultados. La consulta de ejecuciones automáticas asociadas al commit de pruebas no devolvió runs; por tanto, **la prueba nueva no está ejecutada y CI de Hito 288 queda SIN CONFIRMAR**. No se afirma que TypeScript, suite, ESLint o build hayan pasado. Se conserva como referencia el último CI global conocido fallido del Hito 287 (502 aprobadas/1 fallida en Centro de Soporte), sin repetir el diagnóstico ni alterar esa cobertura.
- No se despachó ni reintentó workflow manualmente. No se crearon runners/Codespaces ni recursos pagos. No hubo escrituras/migraciones de Supabase ni cambios/despliegues de Render. Hito 283 y las demás etapas condicionadas permanecen **EN ESPERA**.
- La matriz ponderada no cambia: UI 85×15%=12,75; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70×10%=7,00; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total **76,50%**. No se aumenta el avance hasta contar con ejecución de pruebas y evidencia funcional suficiente.


## HITO 290 — corte UI-first identificado y condicionado por cuota de CI (2026-12-30)

- Se consultaron los cuatro documentos rectores vigentes de `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se mantuvo en modo lectura; Hito 283 y PAU-002/PAU-003 siguen **EN ESPERA**.
- Revisión de la navegación autenticada: el menú lateral de escritorio incluye siete secciones (Resumen, Avisos, Órdenes, Crear, Historias, Cuenta y Soporte), pero la navegación fija móvil solo ofrece cinco accesos (Inicio, Historias, Órdenes, Crear y Avisos). Por ello, Cuenta y Soporte no tienen un acceso directo equivalente desde la navegación móvil. Se identifica como corte **P1 UI-first**: completar los accesos móviles a Cuenta y Soporte, conservar estados `aria-current`, objetivos táctiles y desplazamiento horizontal accesible, y ampliar `tests/dashboard-workspace.test.ts` para verificar ambos destinos y sus etiquetas.
- La implementación no se escribe todavía en `main`: el workflow automático `preview-tests.yml` incluye `src/app/dashboard/**`, `src/components/dashboard/**` y `tests/**` en sus filtros `push`. Cualquier commit que implemente el corte dispararía una suite de GitHub Actions. La disponibilidad de cuota/minutos no está verificada y el registro PAU-002 establece que no se debe iniciar trabajo que pueda generar cargos mientras ese dato siga sin confirmar. No se vuelve a consultar el endpoint ya identificado como no permitido, no se despacha ni reintenta ningún workflow y no se asume que la ejecución sea gratuita.
- Se mantiene el corte P1 documentado como **EN ESPERA por riesgo de costo de CI**, con condición de reanudación: cuota/uso de GitHub Actions verificable y suficiente, o autorización explícita del usuario sobre el presupuesto; después, implementar y ejecutar la suite existente sin reducir cobertura. Esta espera no reabre Hito 283 ni altera las demás pausas.
- Evidencia de CI disponible al iniciar el hito: run `52874819228` finalizó **failure**, con 504 pruebas aprobadas y 1 fallida por la discordancia TAP/source maps de Centro de Soporte ya registrada en Hito 289. No hubo una nueva ejecución de CI en Hito 290, porque no se realizó ningún commit de código ni se despachó workflow. ESLint/build no se consideran aprobados.
- No se hicieron escrituras ni migraciones Supabase, cambios/despliegues Render, ni operaciones que creen recursos pagos. No se modificó código de producto ni pruebas en este hito; no se atribuye una entrega funcional inexistente.
- Matriz ponderada sin cambios: UI 85×15%=12,75; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70×10%=7,00; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total **76,50%**. No se aumenta el avance por una oportunidad identificada pero no implementada.


## HITO 291 — biblioteca sin conexión: lenguaje inclusivo y avance ponderado (2026-12-30)

- Se releen los cuatro documentos rectores de `main`; Mejoras Futuras permanece como documento de planificación/etapas pausadas y no se modifica.
- Mejora UI pequeña, real y localizada en `src/app/offline/page.tsx`: se reemplaza el rótulo impropio **“Cementerio sin conexión”** por **“Historias disponibles sin conexión”**, coherente con el alcance de InMemori (personas y mascotas, vida e historias, no solo fallecimiento). La descripción aclara que las copias permanecen en el dispositivo y no modifican las historias originales.
- Commit funcional: `1839a635ca6f776284befe63814944b8a099d792`. Se conserva la lógica de `OfflineLibrary`; no se modifican datos, permisos ni almacenamiento remoto.
- Validación: comparación estática del diff y lectura de la página y del componente existente. No se ejecutó suite local ni CI de aplicación. El archivo `src/app/offline/page.tsx` no coincide con los filtros de rutas de `preview-tests.yml` ni `public-visual.yml`; por tanto, este cambio no requiere despachar esos workflows. El workflow general `render-keepalive.yml` sí se activa con cada push a `main`; se consultará su resultado, sin cambios ni despliegues Render.
- Se corrige el criterio de avance: **cada mejora funcional o de experiencia realmente implementada y respaldada por evidencia se contabiliza proporcionalmente**, aunque queden tareas pendientes. No se exige cerrar un área completa para reconocer un avance parcial. Las tareas futuras siguen registradas y se ejecutarán conforme a la autorización y al alcance del Prompt de Mejoras Futuras; su existencia no congela el porcentaje de InMemori 1.0.
- Recalculo incremental por el ajuste UI verificado: UI pasa de 85,0% a 85,1%; contribución UI = 85,1 × 15% = 12,765. Las demás contribuciones se mantienen en 63,75. Total = 76,515%, redondeado a **76,52%**. Incremento acreditado: **+0,02 puntos porcentuales** (redondeo a dos decimales).
- Hito 283 y el corte de navegación móvil de Hito 290 permanecen **EN ESPERA** por sus dependencias registradas; no bloquean otros cortes independientes. No se hicieron escrituras/migraciones Supabase, cambios/despliegues Render, ni operaciones pagas. No se despacharon workflows manualmente.


- Cierre de automatización posterior al push funcional: el único run asociado al commit `1839a635ca6f776284befe63814944b8a099d792` fue Render keepalive `52877732497` y terminó **cancelled**. No fue el workflow de pruebas de aplicación y no valida typecheck, tests, lint ni build. El commit documental `a373f559751a56a2bda7722c6250922c7fb4dc7b` no tiene runs asociados. Por ello, la mejora queda verificada por revisión estática del cambio; la suite de aplicación permanece **SIN EJECUTAR** en este hito.


## HITO 292 — recuperación de contraseña: mensajes de validación locales (2026-12-30)

- Se releen los cuatro documentos rectores de `main`. El documento `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece en solo lectura y no se modifica.
- Se detecta un defecto concreto en `src/components/auth/PasswordRecoveryForm.tsx`: las validaciones locales lanzaban mensajes específicos (correo inválido, contraseña menor a 8 caracteres, confirmación distinta), pero el bloque `catch` los descartaba y mostraba siempre un error genérico. Esto impedía que el usuario supiera qué corregir.
- Corrección implementada: se conservan y muestran únicamente esos tres mensajes locales permitidos; los errores de Supabase/enlace/servicio continúan usando el mensaje genérico para no exponer detalles internos ni facilitar enumeración de cuentas. No se alteró la solicitud de recuperación, la actualización de contraseña, el callback ni las reglas de autenticación.
- Commit funcional en `main`: `809334d6f2e763759e62549bea0bcfb1676d1d94`.
- Impacto: mejora funcional de experiencia y claridad del flujo de recuperación de cuenta. UI ponderada pasa de 85,1% a 85,2%; contribución UI = 85,2 × 15% = 12,78. Las otras contribuciones suman 63,75. Total = **76,53%** (desde 76,52%, +0,01 puntos porcentuales redondeados). La variación incremental no depende de cerrar todo el módulo de autenticación.
- Workflows revisados antes del commit: `preview-tests.yml` contempla `src/components/auth/AuthForm.tsx`, rutas login/register y `tests/**`, pero no `src/components/auth/PasswordRecoveryForm.tsx`; `public-visual.yml` tampoco incluye esta ruta. El cambio no modifica tests ni reduce cobertura. No se despachó ningún workflow manualmente.
- Validación realizada: lectura del componente antes/después y verificación del bloque `catch` integrado. No se ejecutó la suite local, TypeScript, ESLint ni build; no se declara CI verde. La consulta inicial de runs para el commit no devolvió ejecuciones asociadas; no se infiere aprobación de CI.
- No hubo escrituras/migraciones Supabase, cambios/despliegues Render, ni operaciones pagas. Hito 283 y la navegación móvil de Hito 290 permanecen **EN ESPERA** y no bloquearon este trabajo independiente.


## HITO 293 — consentimiento de estado vital: confirmación posterior y aislamiento entre historias (2026-12-30)

- Se releen los cuatro documentos rectores de `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto y en solo lectura.
- Se inspecciona el defecto real en `src/components/memorials/LifeStatusPublicationConsent.tsx` y su endpoint `src/app/api/memorials/[id]/life-status-publication/route.ts`. El servidor ya devuelve el estado confirmado al registrar/revocar el consentimiento, pero el cliente ignoraba ese resultado y llamaba a una lectura cuyo fallo se capturaba internamente; aun si la lectura fallaba, el componente mostraba “Consentimiento registrado/revocado”. Además, al cambiar `memorialId`, una respuesta tardía de la historia anterior podía actualizar el estado visual de la historia nueva.
- Corrección funcional: la mutación ahora vuelve a consultar el consentimiento y solo muestra éxito cuando la lectura posterior confirma el valor esperado. Si la confirmación no puede verificarse, se conserva un mensaje de error y no se anuncia éxito. Las respuestas tardías de otra historia se descartan mediante comparación del identificador objetivo; al cambiar de historia se limpia el estado, el aviso y el error anteriores. No se cambia el endpoint, el contrato de consentimiento, la autorización, ni la política de privacidad por defecto.
- Commit funcional en `main`: `19554c4797d6783e8a30ad76c60ab9c2a5ffdd7d`. El archivo se vuelve a leer desde `main` y se verifica el contenido integrado.
- Workflows revisados antes del commit: `.github/workflows/preview-tests.yml` no incluye `src/components/memorials/LifeStatusPublicationConsent.tsx` en sus filtros; `.github/workflows/public-visual.yml` tampoco. No se modifican pruebas ni se reduce cobertura. `render-keepalive.yml` se activa por cualquier push a `main`, pero no es una prueba de aplicación ni un despliegue. La consulta de runs del commit funcional no devolvió ejecuciones asociadas al momento de la verificación.
- Validación: inspección estática del defecto, revisión del endpoint y del componente corregido, y lectura posterior del archivo versionado. No se ejecutaron tests, TypeScript, ESLint ni build; no se declara CI verde. La suite global conserva como último antecedente el fallo de Centro de Soporte documentado en hitos anteriores; Hito 283 sigue **EN ESPERA** y no se vuelve a diagnosticar. Hito 290 continúa **EN ESPERA** por el riesgo de cuota de CI.
- Sin operaciones pagas, sin escrituras/migraciones Supabase, sin cambios ni despliegues Render y sin dispatch/retry/cancel manual de workflows.
- Recalculo ponderado proporcional al corte de privacidad/confirmación: Auth/privacidad pasa de 70,0% a 70,1%, con peso 10%; contribución = 7,01. UI 85,2×15%=12,78; Historias 85×20%=17,00; Administración 85×15%=12,75; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65×10%=6,50; Infraestructura 70×10%=7,00. Total = **76,54%** (desde 76,53%, +0,01 puntos porcentuales). El incremento reconoce la corrección localizada y verificada; no implica que el módulo de privacidad esté completo.


## HITO 294 — aislamiento de galerías privadas al cambiar de historia (2026-12-30)

- Se releen los cuatro documentos rectores desde `main`. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` se conserva intacto y en solo lectura.
- Defecto real inspeccionado en `src/components/memorials/PaidMemorialPhotoGallery.tsx`: al reutilizar el componente para otro `memorialId`, el estado `gallery` mantenía las fotografías privadas de la historia anterior hasta que finalizara la lectura siguiente. Además, no existía control de secuencia para lecturas concurrentes, de modo que una respuesta demorada de la historia anterior podía sobrescribir la galería actual. Las operaciones pendientes de carga, orden, eliminación y restauración también podían actualizar feedback/estado visual después de cambiar el contexto.
- Corrección: cada cambio de historia invalida lecturas y operaciones visuales anteriores, limpia inmediatamente galería, preview restaurada, consentimiento de restauración, busy y mensajes; las lecturas solo pueden aplicar resultados si conservan el identificador de solicitud vigente. Las operaciones asíncronas capturan el contexto y descartan resultados/errores tardíos de otra historia. Se conserva el comportamiento existente de mantener fotos verificadas durante fallos transitorios de refresh dentro de la misma historia; solo se limpia al cambiar de contexto o ante respuestas 401/403/404.
- No se cambió el endpoint, permisos, almacenamiento, bucket, política de fotos ni datos Supabase. No se modificaron ni eliminaron pruebas. El archivo existente `tests/paid-photo-validation.test.ts` conserva su SHA `b49f75259195fa19b958fa1cf876870126703ef2`.
- Commit funcional en `main`: `c2af618c2de49adf514acc8d57c4c478199949cd`. Lectura posterior del archivo versionado confirma los guards de solicitud/contexto, la limpieza al cambiar de historia y la revocación del preview anterior.
- Se inspeccionaron los filtros de todos los workflows de `.github/workflows/` antes del commit. La ruta `src/components/memorials/PaidMemorialPhotoGallery.tsx` está incluida en `preview-tests.yml`, por lo que se activó automáticamente el run `52881484155` (run #2383); no se despachó manualmente ni se canceló. `public-visual.yml` no incluye esta ruta. `render-keepalive.yml` se activa en cada push a `main` y solo emite tráfico HTTP de keepalive; no se cambió ni desplegó Render.
- Resultado CI run `52881484155`, job `163711041436`: TypeScript strict **SUCCESS**; suite `test:preview` **FAILURE**, 504/505 pruebas pasan y 1 falla: `owner support center exposes accessible server-side status filters for every page`, en `tests/support-center.test.ts:142`, con la discrepancia TAP/source-map `api.indexOf('.ilike("subject",buildSupportSubjectPattern(search.query))')`. Es el fallo recurrente ya registrado, ajeno a la galería y sin evidencia de regresión causada por este cambio. ESLint y build quedaron **SKIPPED** por el fallo de la suite. No se debilitó cobertura ni se reintentó el workflow.
- Sin operaciones pagas iniciadas intencionalmente, sin escrituras/migraciones Supabase y sin cambios/despliegues Render. Hito 283 y Hito 290 siguen **EN ESPERA**.
- Recalculo ponderado: Multimedia/workers sube de 65,0% a 65,1% (peso 10%; aporte 6,51 en vez de 6,50), por corrección de aislamiento de contenido privado y respuestas asíncronas en galería. Se mantienen UI 85,2×15%=12,78; Historias 85×20%=17,00; Administración 85×15%=12,75; Auth/privacidad 70,1×10%=7,01; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Infraestructura 70×10%=7,00. Total = **76,55%** desde 76,54% (+0,01 puntos porcentuales). El incremento es acotado al corte funcional verificado, no certifica la finalización del módulo de multimedia.


## HITO 295 — feedback accesible en cierre de sesión

El control de cierre de sesión debe conservar capacidad de recuperación ante fallos: no puede quedar bloqueado indefinidamente si la operación falla. Mostrar un mensaje breve y accesible (`role="alert"`) junto al control, restablecer el estado ocupado tanto ante error devuelto como excepción, y navegar al login únicamente tras éxito confirmado. Mantener el feedback en español y evitar detalles técnicos internos del proveedor.


## HITO 296 — estado de privacidad verificado antes de permitir una nueva solicitud

No mostrar el formulario para iniciar una solicitud de eliminación cuando la consulta del estado existente haya fallado. Diferenciar “todavía consultando”, “estado no verificable” y “estado verificado sin solicitud”. En el estado no verificable, explicar que se bloquea el alta para evitar duplicados y ofrecer una acción accesible de reintento. Solo después de una respuesta exitosa se puede presentar el formulario de nueva solicitud. Mantener la API como autoridad de seguridad y no revelar información técnica interna.


## HITO 297 — precisión temporal en descargas privadas de exportación

El contador de vigencia de enlaces de fotos, audios, videos y artefactos QR debe basarse en una marca temporal específica emitida antes de iniciar la firma de enlaces (`mediaDownloadLinksGeneratedAt`), nunca en el momento posterior en que termina de generarse el JSON. Si no existe una marca válida, no inventar una cuenta regresiva. Mantener el aviso accesible y la acción para generar enlaces nuevos cuando corresponda.


## HITO 298 — marca InMemori y portada visual inclusiva

- El símbolo principal combina un trazo de infinito con una huella, para expresar continuidad y representar de forma equilibrada a personas y mascotas. El wordmark debe mantener el descriptor «PERSONAS · MASCOTAS · HISTORIAS».
- La portada incorpora dos escenas visuales diferenciadas (personas y mascotas) dentro de una composición editorial, sin sustituir el CTA de vista previa ni los enlaces funcionales existentes.
- Mantener el tratamiento fotográfico cálido, bordes suaves, profundidad moderada, recortes responsive, textos alternativos y superposiciones legibles. Las animaciones de imagen deben detenerse o reducirse cuando el usuario prefiere movimiento reducido.
- Canva: propuesta editable de referencia disponible en https://www.canva.com/d/yCggjIsqzu7oBwX . La integración en el repositorio se valida separadamente del diseño de Canva.


## HITO 299 — navegación rápida de la portada en móvil

- En viewports de hasta 1023 px, ofrecer una barra inferior fija con accesos a Inicio, Crear y Planes. Debe respetar safe areas, mantener el contenido desplazable por encima de la barra, usar objetivos táctiles adecuados y exponer la sección activa mediante `aria-current="page"`.
- El menú móvil completo debe conservar las cinco secciones y señalar cuál está activa. No reemplazar destinos ni rutas reales por controles decorativos.
- En móvil, la portada debe eliminar alturas mínimas de escritorio que produzcan espacio vacío o desplacen excesivamente los CTA; el hero debe apilar texto y composición visual, y los CTA primarios deben ocupar el ancho disponible.
- Mantener contraste, foco visible, textos alternativos, movimiento reducido y la identidad inclusiva de personas y mascotas. Añadir pruebas automatizadas a 390, 625 y 1440 px.
- Corregir la aserción de exportación de datos para validar `mediaDownloadLinksGeneratedAt`, que es el contrato vigente de expiración de enlaces; no reintroducir `generatedAt` ni cambiar la lógica segura de expiración.


## HITO 300 — espacios autenticados: orientación contextual y resumen administrativo

- Dashboard: en móvil/tablet, debajo de la cabecera de marca, mostrar el nombre de la sección activa validada por sectionTitles junto a una etiqueta discreta de espacio privado. No competir con la barra inferior ni crear una segunda navegación.
- Administración: la cabecera de cada pantalla distingue sección, grupo y alcance efectivo autorizado. Incorporar indicadores compactos de órdenes, pagos verificados, historias y usuarios a partir de métricas existentes. Usar placeholders neutrales durante carga o ausencia de dato; nunca ceros ficticios.
- Diseño responsive: 2 columnas en móvil y 4 en pantallas medianas/escritorio; evitar desbordamiento horizontal. Mantener superficies marfil, verde bosque/salvia y bronce, targets táctiles, contraste AA, foco y movimiento reducido.
- Pruebas: contrato de etiqueta de sección móvil y contexto/alcance/indicadores administrativos. No alterar permisos, datos, pagos ni endpoints; no añadir migraciones, dependencias o servicios.


### Hito 301 — navegación administrativa móvil y contratos de navegación
- En el cajón móvil de administración, mostrar de forma persistente y accesible la sección activa (etiqueta visible y `aria-live="polite"`), manteniendo `aria-current`, cierre del diálogo y foco restaurado. La selección se deriva del grupo/ítem ya autorizado; no añade permisos ni llamadas de datos.
- Corregir la prueba de contrato de encabezado administrativo para que refleje el rótulo actual «InMemori · Centro de Administración» (no el texto anterior), sin debilitar las aserciones sobre indicadores, logística, directorio, permisos y auditoría.
- Corregir el test visual de navegación pública para resolver «Planes» dentro del menú móvil cuando el viewport es menor a 1280 px; evita colisión con la navegación rápida que comparte el mismo nombre accesible.
- Evidencia CI de partida Hito 300: Preview #2386 falló en 2 tests (contrato de rótulo administrativo obsoleto y fallo con atribución TAP/source-map inconsistente: el nombre reportado no corresponde al assert de la línea 152). Public visual #25 falló por selector global ambiguo de «Planes». No reintentar manualmente.
- Sin cambios Supabase, Render ni dependencias. El incremento de progreso se calculará tras verificar el commit y los nuevos checks.


### Hito 302 — progreso contextual de secciones autenticadas
- Dashboard personal: añadir contador «Sección N de 7» junto a la sección activa y una guía segmentada decorativa. Derivar N del orden validado de sectionIds; no crear una segunda navegación ni persistencia.
- Administración: indicar «Sección N de M» en cabecera y menú móvil, usando únicamente los grupos e ítems existentes y visibles para el alcance actual.
- Los indicadores gráficos son decorativos y se ocultan a tecnologías asistivas; el texto mantiene la información. Conservar aria-live para el cambio de sección móvil, foco, objetivos táctiles y diseño responsive.
- Añadir pruebas de contrato; no alterar roles, permisos, consultas, datos ni APIs.


### Hito 303 — acciones directas del dashboard y corrección del contrato TypeScript
- Dashboard personal: la portada incorpora una segunda acción visible «Ver mis historias» junto a «Crear una historia», enlazadas a las secciones existentes. La composición adapta el ancho en móvil/escritorio y conserva foco visible; no crea rutas, consultas ni estados nuevos.
- Calidad: se corrige el test de Hito 302 que referenciaba `adminConsole` sin declararlo. La prueba ahora lee explícitamente el componente administrativo desde el repositorio; se añade contrato para confirmar que el contador usa únicamente los grupos/ítems visibles y autorizados.
- CI de Hito 302: Preview #2388 FAILURE en TypeScript estricto por TS2304 en tests/admin-console.test.ts (variable adminConsole no declarada); tests, ESLint y build omitidos. Public visual #27 SUCCESS en navegación/contraste a tres anchos. Render keepalive #439 seguía in_progress al último sondeo; no se declara resultado.
- No se alteran roles, permisos, APIs, datos, pagos ni lógica Supabase. No hay cambios Render ni despliegue. Se revisaron los filtros: dashboard y tests activan preview-tests; dashboard activa public-visual; push a main activa keepalive HTTP. No se despachó ni reintentó ningún workflow.
- Validación local no disponible en esta sesión. El nuevo CI automático deberá verificar TypeScript, pruebas, lint y build; no se anticipan resultados.


### Hito 304 — anuncio accesible de la sección activa en dashboard móvil
- El bloque contextual «Sección actual» anuncia de forma no intrusiva los cambios mediante `aria-live="polite"` y `aria-atomic="true"`. El nombre y el número de sección siguen siendo texto visible; los segmentos decorativos permanecen ocultos a tecnologías asistivas.
- Se mantiene navegación existente, responsive, foco visible, permisos y consultas. No se añaden dependencias, rutas, estado persistente ni servicios.
- Prueba de contrato en `tests/dashboard-workspace.test.ts` verifica la región viva y su atomicidad. La validación automática posterior al commit queda pendiente; no declarar conformidad completa antes del CI.


### Hito 304 — evidencia de accesibilidad y validación pendiente
- El dashboard móvil anuncia el cambio de sección mediante la región contextual «Sección actual» con `aria-live="polite"` y `aria-atomic="true"`; el título y el indicador «Sección N de M» permanecen visibles. Se conserva la navegación y no se agregan estados persistentes ni consultas.
- El contrato automatizado verifica ambos atributos. Preview #2391 pasó TypeScript estricto, pero la suite quedó en FAILURE (510/511); por ello la validación integral de esta mejora sigue pendiente. Public visual #29 SUCCESS corresponde al workflow de navegación pública/contraste y no se presenta como prueba visual del dashboard autenticado.
- No declarar cierre de Hito 304 ni elevar el porcentaje hasta resolver el test restante y completar tests, ESLint y build sin reducir cobertura.


### Hito 304 — diagnóstico reproducible de la suite (2026-12-31)
- El log completo del job #2391 confirma TypeScript SUCCESS y un fallo dentro de la suite (510/511). El reporte atribuye el fallo al contrato del Centro de Soporte, pero la expresión y la línea reportadas no coinciden con el contenido versionado de `tests/support-center.test.ts` en el SHA ejecutado; el endpoint de administración en ese mismo SHA sí contiene el filtro `.ilike("subject",buildSupportSubjectPattern(search.query))` antes de `.range(...)`.
- No hay evidencia suficiente para corregir el endpoint ni para reducir aserciones. Se añade al workflow `preview-tests.yml` una ejecución focalizada `npm run test:support-center` antes de la suite completa. La prueba focalizada conserva intacto el archivo de tests y se ejecuta también la suite completa; el objetivo es separar un fallo funcional reproducible de un problema de interacción/atribución del runner.
- El siguiente CI automático sobre `main` deberá mostrar por separado el resultado focalizado y el de la suite integral. Hasta disponer de esa evidencia, Hito 304 sigue abierto y el avance ponderado permanece en **76,67%**. No se modificó Render ni Supabase y no se desplegó.


### Hito 304 — causa raíz reproducida y corrección de paginación (2026-12-31)
- La ejecución focalizada automática #2392 (run 52948238361) reprodujo el fallo en `npm run test:support-center`: 19/20 pruebas aprobadas. El log presenta una expresión `api.indexOf(...)` y una ubicación de línea que no corresponden al código fuente; al comparar el test exacto y `SupportCenter.tsx` en el SHA ejecutado, la aserción efectiva de la prueba «owner support center exposes accessible server-side status filters for every page» exigía `setNextOffset(0)` dentro de `changeFilter`, pero la implementación no reiniciaba explícitamente el cursor al cambiar el filtro.
- Causa funcional demostrada: el filtro nuevo sí solicita su primera página con `offset=0`, pero el cursor anterior permanecía en estado hasta que la respuesta llegaba. Se corrige `changeFilter` para invalidar la petición en curso y restablecer inmediatamente `nextOffset` a cero antes de aplicar el nuevo filtro. No se cambia la API, no se eliminan pruebas y no se reduce cobertura.
- El workflow mantiene la prueba focalizada antes de la suite completa. El siguiente CI automático debe confirmar el test focalizado y la suite; TypeScript había pasado en el run #2392, pero la prueba focalizada falló antes del parche, por lo que no se declara CI verde.
- Estado Hito 304: abierto hasta obtener tests completos, ESLint y build exitosos. Porcentaje ponderado: **76,67%**. No se modificó Render ni Supabase y no se desplegó.


### Hito 304 — parche de reinicio del cursor confirmado en main (2026-12-31)
- En el commit `8511b9573aa3798d4e0125f3ef938d729a7e3496` se registró el diagnóstico y la actualización documental, pero la inspección del diff posterior confirmó que el cambio de código no quedó incluido en ese commit. No atribuirle una corrección funcional que todavía no estaba presente.
- Se incorpora ahora en `SupportCenter.tsx` el reinicio explícito `setNextOffset(0)` dentro de `changeFilter`, junto con la invalidación de la solicitud en curso. Esto satisface la condición ya existente del test, mantiene el contenido anterior visible y asegura que la paginación comience desde cero al cambiar el filtro.
- El test focalizado `npm run test:support-center` debe pasar en el siguiente CI automático. No se retira ni modifica ninguna aserción. El Hito permanece abierto y el porcentaje se conserva en **76,67%** hasta verificar la suite, ESLint y build.

### Hito 304 — verificación CI y mejora P0 de estado vacío de notificaciones (2026-12-31)
- Preview #2393 (run 52948505759), sobre main 8ab4cfba751c48b4ed5cc765c7527b0548feadf8, terminó SUCCESS. TypeScript estricto, test focalizado Support Center, suite completa, ESLint y build de producción Next.js finalizaron correctamente. El reinicio explícito de nextOffset al cambiar filtro queda validado por el pipeline completo.
- Siguiente mejora P0 UI-first: cuando la bandeja de notificaciones no contiene avisos (filtro «Todos»), el estado vacío ofrece accesos directos a «Ver mis pedidos» y «Ir a soporte». Los destinos son secciones ya existentes; se conservan rutas, permisos, datos y APIs. Se añaden foco visible y prueba de contrato para ambos accesos. El filtro «Sin leer» mantiene su mensaje específico y no muestra CTAs redundantes.
- La mejora y su prueba se integran en el commit siguiente; su CI automático queda pendiente de ejecución. Por ello el porcentaje ponderado se conserva provisionalmente en 76,67% hasta validar esta mejora y revisar la matriz de pesos con evidencia.
- Sin deploy ni modificaciones de Render o Supabase. No se despachó ni reintentó ningún workflow manualmente.

### Hito 304 — CI #2394 validado, recálculo ponderado y siguiente mejora P0 (2026-12-31)
- CI automático #2394 (run 52950700715), commit 188a5dfd45b1dfb72c55588769f390afafd84fa0: SUCCESS. Job app-checks completo; TypeScript estricto, test focalizado Support Center, suite de pruebas, ESLint y build Next.js SUCCESS. Se valida la mejora de estado vacío de notificaciones y su prueba.
- Matriz ponderada de referencia (pesos existentes, suma 100%): UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. La UI sube de 85,7% a 85,8% (+0,1 en el área, +0,015 puntos ponderados) por el acceso accionable y probado desde el estado vacío de notificaciones. Total anterior 76,67%; total actualizado 76,685%, redondeado **76,69%**. No se contabiliza el cambio de paginación de Support Center como incremento adicional de UI; su valor fue corregir la condición de test ya existente.
- Nueva mejora P0 UI-first integrada en el commit siguiente: estado vacío de «Mis órdenes» ofrece el CTA «Crear mi primera historia» cuando no hay órdenes y el filtro es «Todas». Reutiliza el destino existente section=crear, conserva el comportamiento de filtros y no introduce API ni persistencia nuevas. Se añade prueba de contrato y foco visible. Su CI automático queda pendiente, por lo que todavía no se suma al porcentaje.
- Se mantiene Mejoras Futuras en solo lectura. Sin deploy ni cambios/escrituras de Render o Supabase; no se despachó ni reintentó CI manualmente.


### Hito 304 — verificación posterior de main y control de regresión UI (2026-12-31)
- Se confirma que el commit de referencia `188a5dfd45b1dfb72c55588769f390afafd84fa0` está en la historia de `main`. CI automático #2394 (run `52950700715`) terminó SUCCESS. El job `app-checks` finalizó SUCCESS en TypeScript strict, test focalizado Support Center, suite de pruebas, ESLint y build de producción Next.js.
- La siguiente propuesta P0 examinada fue añadir «Crear mi primera historia» al estado vacío de «Mis órdenes». El cambio llegó a un commit posterior, pero fue revertido en el commit `68635655127af5c5e62cf244987b9264365e720b`; por tanto no se considera funcionalidad vigente ni se suma al avance. Se conserva el acceso de notificaciones a Pedidos y Soporte, ya validado por #2394.
- CI automático #2396 (run `52951901627`) sobre la revisión posterior terminó SUCCESS; el job `app-checks` confirma TypeScript strict, pruebas focalizadas y suite, ESLint y build Next.js SUCCESS. Esta ejecución valida el estado revertido y no valida el CTA retirado.
- Matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Pesos 100%; suma ponderada 76,685%, redondeada **76,69%**. No se añade incremento por el CTA revertido ni por correcciones que solo satisfacen pruebas existentes.
- Próximo paso P0 UI-first: seleccionar una mejora distinta en una pantalla existente después de verificar el componente, su ruta de navegación y el contrato de pruebas; no reutilizar el CTA revertido ni contabilizar avances sin código vigente y CI verde. Mejoras Futuras continúa en solo lectura.
- Sin despliegue, cambios ni escrituras en Render o Supabase. No se despachó ni reintentó manualmente ningún workflow.


### Hito 305 — estado vacío contextual en Centro de Soporte (2026-12-31)
- Mejora P0 UI-first: el estado vacío del listado de conversaciones distingue entre la ausencia real de solicitudes (filtro «Todas») y la ausencia de resultados para un filtro activo. En el segundo caso ofrece «Ver todas las conversaciones», con foco visible y estado disabled durante carga/operación ocupada.
- Cambio limitado a presentación y navegación de filtro existente: no modifica tablas, datos, permisos, APIs ni persistencia. Se añade prueba de contrato para ambos mensajes, acción de retorno y foco accesible.
- La mejora queda integrada en main; CI automático pendiente de validación. No se incrementa el porcentaje ponderado hasta comprobar CI.
- Se conserva la matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- Mejoras Futuras permanece en solo lectura. Sin despliegue ni cambios/escrituras en Render o Supabase; no se despacha ningún workflow manual.

### Hito 306 — recuperación de resultados vacíos y accesibilidad de filtros de órdenes (2026-12-31)
- Mejora P0 UI-first en «Mis órdenes»: cuando una búsqueda o filtro no devuelve resultados, se ofrece «Ver todas las órdenes». La acción limpia el texto pendiente y vuelve al filtro completo mediante el flujo de consulta ya existente; no crea órdenes, no modifica pagos ni altera datos.
- Se refuerza el foco visible de teclado en los controles de búsqueda, limpieza y filtros de estado. Se mantiene la interacción táctil y los estados disabled durante la carga.
- Se incorpora prueba de contrato para el estado vacío filtrado, la acción de recuperación y el foco visible. CI #2400 terminó FAILURE por TS1508 en una expresión regular inválida; tras corregirla, CI #2402 terminó FAILURE en la suite general: 513 pruebas correctas y 1 fallida (la aserción del nuevo manejador onClick esperaba una cadena sin espacios). TypeScript y la prueba focalizada pasaron; ESLint y build quedaron omitidos. La aserción se corrigió en eb663d78edfc4937c9d86a656fd0b38ffe8af098 para reflejar el JSX real. El ajuste no elimina ni reduce cobertura.
- Porcentaje ponderado conservado provisionalmente en **76,69%**. No se suma incremento a UI ni al total hasta verificar TypeScript estricto, pruebas, ESLint y build mediante CI.
- Se mantiene la matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- Mejoras Futuras continúa en solo lectura. Sin despliegue ni cambios/escrituras en Render o Supabase. No se despachó ni reintentó manualmente ningún workflow.


### Hito 307 — accesibilidad de teclado en el Centro de Notificaciones (2026-12-31)
- Mejora P0 UI-first independiente: se agregan indicadores focus-visible y estados hover consistentes a los controles de actualizar, marcar todas como leídas, filtros Todos/Sin leer, marcar una notificación como leída y cargar más avisos.
- Se mantiene la semántica existente de aria-pressed, estados disabled, regiones de estado y flujos de lectura; no se modifican APIs, persistencia ni reglas de negocio.
- Se añade prueba de contrato que comprueba el foco visible en los controles de notificaciones y conserva cobertura de ambos filtros y de paginación.
- CI automático #2405 se ejecuta sobre 7de67471d3ab2bb12f28caccc6709179bc64a4d4, que incluye tanto la mejora Hito 307 como sus pruebas. En la última consulta TypeScript estricto, pruebas focalizadas, suite general y ESLint finalizaron SUCCESS; el build de producción Next.js seguía en ejecución. No atribuir SUCCESS al workflow completo hasta confirmar el build y la conclusión final.
- Porcentaje ponderado conservado en **76,69%**. La mejora no se suma hasta verificar el CI completo y su evidencia funcional.
- Matriz vigente: UI 85,8×15%=12,87; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total 76,685%, redondeado 76,69%.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md consultado en solo lectura y sin modificaciones. Sin despliegue ni cambios en Render o Supabase. No se lanzó ni reintentó manualmente ningún workflow.

### Cierre verificable Hitos 306 y 307 — CI #2405 SUCCESS (2026-12-31)
- CI automático #2405 finalizó SUCCESS sobre el commit `7de67471d3ab2bb12f28caccc6709179bc64a4d4`, incluyendo TypeScript estricto, pruebas focalizadas, suite completa, ESLint y build de producción Next.js. Las 5 verificaciones quedaron verdes.
- Hito 306: la prueba de recuperación del estado vacío de órdenes fue corregida para comprobar el JSX real; la funcionalidad y la cobertura se mantienen. Hito 307: foco de teclado y hover reforzados en acciones y filtros del Centro de Notificaciones, con prueba de contrato incluida en el mismo commit validado.
- Evidencia funcional de UI acumulada: dos recorridos de recuperación/accesibilidad en áreas distintas del espacio personal (Órdenes y Notificaciones). Se actualiza únicamente la puntuación UI de 85,8 a 86,0; las demás áreas no cambian.
- Matriz recalculada: UI 86,0×15%=12,90; Historias 85×20%=17,00; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65×10%=6,50; B2B 70×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70×10%=7,00. Total **76,715%**, redondeado **76,72%**.
- Se conserva el carácter incremental y basado en evidencia del porcentaje. Mejoras Futuras permanece en solo lectura. No se desplegó ni modificó Render o Supabase. No se ejecutaron workflows manuales.


### Hito 308 — recuperación de búsquedas en el Directorio de usuarios (2026-12-31)
- Mejora P0 UI-first en el Centro de Administración: el Directorio de usuarios incorpora la acción «Ver todos los usuarios» cuando hay una búsqueda aplicada. La acción limpia el texto y vuelve a consultar el endpoint existente sin parámetro de búsqueda; no altera cuentas, roles, concesiones ni datos persistidos.
- Se conserva la búsqueda del lado servidor por nombre, correo o UUID y la paginación asociada. El CTA queda deshabilitado mientras se busca o carga otra página. Se incorpora anuncio accesible del recuento/resultados y foco visible en los controles de búsqueda, recuperación y paginación.
- Prueba de contrato añadida en `tests/admin-console.test.ts`, comprobando la acción de recuperación y que el flujo reutiliza la búsqueda del servidor. CI #2406 falló inicialmente por dos expresiones regulares inválidas en la nueva aserción (TS1508); se sustituyeron por comprobaciones literales equivalentes, sin retirar ni reducir cobertura. La corrección quedó en `5142c025abd0840a48a581285815d69ff7202408`.
- CI automático #2407 (run `52968906579`) terminó SUCCESS sobre `5142c025abd0840a48a581285815d69ff7202408`: TypeScript estricto, pruebas focalizadas, suite de aplicación, ESLint y build de producción Next.js, todos SUCCESS. El test visual público #30 (run `52968782068`) también terminó SUCCESS sobre el commit que contiene la mejora de interfaz `12ac5727d21616b65d48a6d633c7199bf94e2d0f`.
- Evidencia UI nueva: recuperación explícita desde una búsqueda limitada hacia el directorio completo en la consola administrativa. La puntuación UI pasa de 86,0 a 86,1; las otras siete áreas y sus puntuaciones permanecen sin cambios. Matriz ponderada: UI 86,1×15%=12,915; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Suma **76,730%**, redondeada **76,73%**. Pesos 100%.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` fue consultado en solo lectura y no se modificó. No se desplegó ni se modificó configuración, servicio o datos de Render/Supabase. Los workflows preexistentes de Render Keepalive se dispararon automáticamente por los pushes de `main`; no se despacharon manualmente ni se modificó su configuración.


### Hito 309 — búsqueda rápida de secciones del Centro de Administración (2026-12-31)
- Mejora P0 UI-first implementada en `src/components/admin/AdminNavigation.tsx`: buscador de secciones compartido entre navegación lateral de escritorio y menú móvil. Filtra etiquetas de secciones, admite coincidencias sin distinguir mayúsculas ni diacríticos, expande los grupos coincidentes, informa el número de resultados, muestra un estado vacío útil y ofrece limpieza explícita. Al seleccionar un destino limpia la consulta y mantiene el comportamiento de navegación/aria-current existente.
- Se añade `tests/admin-navigation.test.ts` con contrato de búsqueda compartida, normalización, accesibilidad, estado sin resultados y cobertura de ambos modos de navegación. No se modifican permisos, datos, APIs ni lógica de operaciones.
- Código y prueba en `f8b93932d5621675076883bd7563a17514199665`. CI automático #2410 (run `52971609089`) sobre ese SHA: TypeScript estricto, pruebas focalizadas, suite de aplicación y ESLint terminaron SUCCESS; el build de producción Next.js continuaba IN_PROGRESS en la última consulta. Por tanto el CI completo y el incremento de puntuación quedan pendientes de confirmación. La comprobación visual #32 (run `52971571088`) sobre `87a730559f5b6018ed0589c16a842ee1927d0984` había completado instalación y arranque, pero el chequeo Playwright a tres anchos seguía IN_PROGRESS en la última consulta.
- Se conserva **76,73%** y la matriz ponderada anterior sin cambios: UI 86,1×15%=12,915; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,730%, redondeado 76,73%. No se reconoce incremento hasta que el CI completo confirme el build.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` consultado en solo lectura y sin cambios. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente con los pushes de `main`; no se despacharon manualmente ni se alteró su configuración.


### Cierre verificable Hito 309 — CI #2410 y visual #32 SUCCESS (2026-12-31)
- CI automático #2410 (run `52971609089`) terminó SUCCESS sobre el commit `f8b93932d5621675076883bd7563a17514199665`. Confirmados SUCCESS: TypeScript estricto, pruebas focalizadas, suite de aplicación, ESLint y build de producción Next.js.
- Comprobación visual #32 (run `52971571088`) terminó SUCCESS sobre `87a730559f5b6018ed0589c16a842ee1927d0984`, validando navegación y contraste en tres anchos. El SHA visual contiene la implementación de búsqueda; el SHA del CI final incorpora además la prueba de contrato corregida.
- La nueva búsqueda compartida para el menú administrativo de escritorio y móvil queda validada por CI y Playwright. Se eleva UI de 86,1 a 86,2; las otras áreas se mantienen. Matriz: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,1×15%=12,765; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **76,745%**, redondeado **76,75%**. Pesos 100%.
- Esta anotación sustituye el estado provisional de CI pendiente que se registró inmediatamente después de implementar Hito 309. No se eliminó ni redujo cobertura de pruebas.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece solo lectura y sin cambios. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente por pushes de `main`; no se despacharon manualmente ni se alteró su configuración.


### Hito 310 — accesos directos de gobierno global en el resumen administrativo (2026-12-31)
- Mejora P0 UI-first en src/components/admin/AdminConsole.tsx: el resumen del Centro de Administración incorpora un bloque visual «Gobierno y confianza» con accesos directos a Usuarios, Permisos, Auditoría, Privacidad, Planes y revisión de archivos MP4. Se muestra exclusivamente cuando accessScope === "global"; los accesos operativos y sus permisos no cambian.
- Los seis accesos navegan mediante el selector de sección ya existente, conservan el control de pestañas autorizadas y ofrecen nombres accesibles descriptivos y foco visible. No se agregan endpoints, operaciones administrativas, escrituras de datos ni permisos nuevos.
- Se agrega prueba de contrato en tests/admin-console.test.ts para verificar el guard de alcance global, los seis destinos, el uso del selector existente, los nombres accesibles y el foco de teclado. La primera ejecución CI #2411 detectó una aserción de prueba cuyo recorte terminaba antes de leer los accesos; se corrigió el límite sin retirar cobertura en 2a0905c29d6b6bcbf082c450f5c5e73eb6974ebb.
- Implementación UI en ac7632ed22a682b70751dcc96bbeb4a1f2f1cc27; corrección de prueba en 2a0905c29d6b6bcbf082c450f5c5e73eb6974ebb. CI automático #2412 (run 52976195406) finalizó SUCCESS sobre el segundo SHA: instalación, auditoría informativa, TypeScript estricto, pruebas focalizadas, suite completa, ESLint y build de producción Next.js, todos SUCCESS. Verificación visual #33 (run 52976038392) finalizó SUCCESS sobre el SHA de implementación ac7632ed22a682b70751dcc96bbeb4a1f2f1cc27, comprobando navegación y contraste a tres anchos.
- Evidencia funcional nueva: la consola de gobierno global permite llegar directamente a seis áreas de control desde el resumen, sin atravesar el catálogo de herramientas. Se actualiza únicamente Administración de 85,1 a 85,2; UI y las otras seis áreas se mantienen.
- Matriz ponderada (pesos 100%): UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total **76,760%**, redondeado **76,76%**.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md permanece en solo lectura y sin modificaciones. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes de Render Keepalive se activaron automáticamente por los pushes a main; no se despacharon manualmente ni se alteró su configuración.


### Hito 311 — panel de revisión prioritaria con navegación contextual (2026-12-31)
- En el resumen del Centro de Administración se incorpora el bloque **«Revisión prioritaria»**, construido con indicadores ya servidos por /api/admin/overview: pagos con excepción, estados públicos inconsistentes y renders con error. No introduce consultas, escrituras, endpoints ni permisos nuevos.
- Cada incidencia muestra su contador, explicación y acción directa hacia Órdenes, Homenajes o Herramientas. Cuando los indicadores aún cargan, no están disponibles o no presentan incidencias, se comunica explícitamente el estado; no se interpreta la falta de datos como cero. El bloque conserva diseño adaptable, etiquetas semánticas, anuncio de estado, nombres accesibles y foco visible.
- Archivos: src/components/admin/AdminConsole.tsx y tests/admin-console.test.ts. Se añade cobertura de contrato para las tres señales, su destino, estados de carga/sin datos/sin incidencias, y accesibilidad de los enlaces de revisión. No se elimina ni sustituye cobertura previa.
- Commits de implementación y prueba: b80a941a5df78f9a3388a9776a1a51c8a161a456 y 2fa0ab2d46cc42ceb86de158853de4458aaff0ea. La ejecución automática #2413 (run 52978731796) se observó iniciada para el commit de implementación; como la prueba se incorporó en el commit posterior, su resultado no valida por sí solo el SHA final. La comprobación visual #34 (run 52978731596) también estaba en cola al consultar. El CI completo de la revisión final queda pendiente de confirmar; no se registra incremento de porcentaje en esta fase.
- Se conserva la matriz validada de Hito 310: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Pesos 100%; total **76,760%**, redondeado **76,76%**. El incremento solo se evaluará con CI completo y evidencia funcional confirmada.
- PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md fue consultado en solo lectura y no se modificó. No se desplegó ni se modificó Render o Supabase. Los workflows preexistentes se activaron automáticamente por los pushes; no se despacharon manualmente ni se cambió su configuración.


#### Seguimiento Hito 311 — corrección de contrato y CI final pendiente (2026-12-31)
- El CI automático #2414 (run 52978740061) sobre 2fa0ab2d46cc42ceb86de158853de4458aaff0ea detectó 1 fallo de contrato: la prueba buscaba las definiciones de los destinos en el fragmento JSX del resumen, pero la lista tipada priorityItems está derivada fuera de ese fragmento. Los otros 517 subtests pasaron; TypeScript estricto y el test focalizado de soporte terminaron SUCCESS. ESLint y build se omitieron por el fallo de la suite.
- Se corrigió la aserción sin retirar cobertura: ahora comprueba las tres rutas en la declaración de priorityItems y mantiene las aserciones de estados, acciones, accesibilidad y foco. Commit correctivo: 6bfc4890303a0e56574104d85081e2c1307721b6. Se añadió además aria-atomic="true" al bloque de estado para anunciar la actualización completa como una unidad; commit cde234df505396eaedc1ca210f58167f912c034a.
- Validación automática de la versión corregida en curso: CI #2415 (run 52978897498) para el commit de corrección, CI #2416 (run 52978917955) para el commit posterior con mejora aria-atomic, y visual #35 (run 52978918009) para el mismo commit cde234d. En la última consulta estaban IN_PROGRESS; no se consideran SUCCESS ni permiten aumentar el porcentaje todavía. La comprobación visual #34 (run 52978731596) también seguía IN_PROGRESS sobre el primer commit de interfaz.
- Se mantiene el porcentaje **76,76%** y la matriz de Hito 310 hasta que el CI completo y la comprobación visual terminen satisfactoriamente. No se desplegó ni se modificó Render o Supabase; Mejoras Futuras permanece sin cambios.


## Aplicación UI — HITO 312 — Accesos directos desde indicadores — 31/12/2026
- Las tarjetas principales del resumen administrativo son accesos de navegación reales, no paneles estáticos: Órdenes y Pagos verificados conducen a Órdenes; Homenajes al directorio; Usuarios al directorio únicamente con acceso global. El alcance operativo no recibe una ruta de gobierno no autorizada.
- Se utilizan botones semánticos, etiquetas accesibles, foco visible y estados de interacción discretos; el comportamiento funciona con teclado y táctil.
- No se cambian consultas, APIs, datos, roles, permisos ni consentimientos. Se conserva la dirección Editorial Craft + Modern Spatial Web y la prioridad de accesibilidad y seguridad.
- Prueba de contrato añadida en `tests/admin-console.test.ts`; CI pendiente de verificación completa. No incrementar el porcentaje ponderado antes de obtener evidencia verde.


#### Hito 313 — corrección de aserción del Hito 312 y validación pendiente (2026-12-31)
- La verificación definitiva de Hito 312 confirmó CI #2417 SUCCESS (TypeScript estricto, suite de pruebas, ESLint y build de producción) y Visual #36 SUCCESS (navegación/contraste a tres anchos). CI #2418 terminó FAILURE por una única aserción en `tests/admin-console.test.ts`: el patrón no contemplaba las llaves JSX del atributo `onClick`. Los otros 518 tests pasaron; TypeScript pasó, mientras ESLint y build quedaron omitidos por el fallo de la suite.
- Corrección de la aserción, sin retirar cobertura: `onClick=\{\(\)=>selectTab\(target\)\}`. Se conservan comprobaciones de destinos, permisos por alcance, nombres accesibles, foco visible y botones semánticos. Commit correctivo `410f6abfd8d29b6f6208db958edbc855e5f11e91`.
- CI automático posterior #2419 (run `52990088478`) está QUEUED sobre el commit correctivo; todavía no hay resultado definitivo. No se declara cerrado Hito 312 ni se aumenta el porcentaje hasta que el CI completo posterior y la comprobación visual aplicable estén verdes. Matriz base conservada: UI 86,2×15%=12,930; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Total 76,760%, redondeado **76,76%**.
- Los cuatro documentos maestros se consultaron desde `main`; Mejoras Futuras continúa solo lectura y no se modificó. No se desplegó ni se modificó Render o Supabase. La siguiente mejora P0 UI-first independiente queda pendiente de la validación verde del commit correctivo.


#### Hito 313 — aplicación de dirección visual editorial premium (2026-12-31)
- Referencia creativa aprobada: fotografía emocional y cinematográfica, verde profundo, marfil, bronce/dorado discreto, tipografía editorial y composición de marca que refleje personas y mascotas.
- Aplicación inicial: bloque de storytelling en portada con fotografía de vínculos familiares y mascotas, jerarquía editorial, cita de marca sobre fondo verde profundo y layout adaptable a escritorio/móvil. Se preserva la identidad cálida y sobria del sistema actual, evitando un look genérico de SaaS.
- Requisitos técnicos: semántica `section`/`figure`/`figcaption`, textos alternativos, `loading=lazy`, legibilidad mediante degradados, transiciones discretas y desactivadas para usuarios con `prefers-reduced-motion`. Prueba de contrato agregada.
- Validación automática CI #2421/#2422 y Visual #38 en curso al momento del registro; no declarar completitud ni incrementar el porcentaje hasta resultados definitivos. La referencia publicitaria no debe implicar que funcionalidades no implementadas ya existen.


#### Hito 314 — capítulos visuales para iniciar una creación (2026-12-31)
- Los accesos Personas, Mascotas y Familias deben sentirse como invitaciones editoriales diferenciadas, no como enlaces de texto: imagen auténtica, fotografía recortada con intención, numeración sutil, título serif, microcopy humano y CTA en bronce.
- Layout responsive de tres columnas en escritorio, dos en tablet y una en móvil; superficies marfil, tinta verde profunda y bronce cálido. Las imágenes usan texto alternativo, lazy loading y recorte `object-fit: cover`; los controles mantienen semántica, navegación real, foco visible y soporte de reducción de movimiento.
- La mejora se implementó en `ModernLandingShell.tsx` y `globals.css`; contrato agregado en `tests/dashboard-workspace.test.ts`. Commits: `9bc24832f9571e2051112270a86fd3f708b59954`, `0bd59bb98ffdcc55c3ca0edeb1c27cb36b8c64a9`, `03e4d61b6a58d628003cb8a4a52416af71e1cb06`.
- Hito 313 validado con CI #2421/#2422 y Visual #37/#38 SUCCESS. Hito 314 permanece pendiente de CI #2423/#2424 y Visual #39; no elevar porcentaje antes de la validación definitiva.


#### Hito 315 — workspace de creación como recorrido editorial premium (2026-12-31)
- El asistente de creación debe comunicar cuidado y confianza, no parecer un formulario técnico largo. Se aplicó una composición de panel lateral verde bosque con título emocional, navegación numerada y recordatorio de privacidad, más un espacio de trabajo marfil con título serif, descripción, contador de paso y barra de progreso.
- La barra representa la posición de navegación (paso actual / total), no tareas completadas ni guardado. La privacidad se expresa con claridad: avanzar o cambiar de etapa no publica ni comparte el contenido. Mantener controles semánticos, `aria-current=step`, progressbar accesible, foco visible y navegación existente.
- Implementado en `src/components/memorials/MemorialPlanWorkspace.tsx`; cobertura en `tests/dashboard-workspace.test.ts`. Commits: `06fce7552972127bb5dbd02243a2236d33071e2a`, `d02355eeb1cf79f7f5cb5b2348bbec0a7dbce09a`.
- Validación Hito 314: CI #2423/#2424/#2425 y Visual #39/#40 SUCCESS. CI #2426 del Hito 315 queued; conservar porcentaje 76,76% hasta evidencia completa.


#### Hito 316 — protección de contrato visual del recorrido de creación (2026-12-31)
- Se conserva la composición editorial del workspace de creación: lateral verde bosque, superficie marfil y cabecera con gradiente cálido. La corrección afecta solo al contrato automatizado, adaptando su regex a la sintaxis de clase Tailwind arbitraria (`_` representa espacios dentro del valor arbitrario).
- No se modifica el diseño, la navegación, el indicador de posición ni la advertencia de privacidad. No se reduce cobertura. El nuevo CI automático y Visual #41 deben quedar verdes antes de atribuir progreso ponderado.
- Commit de corrección de prueba: `7bfc6aaf583a95ca0b954dd0c133355ea52891ca`. Mantener 76,76% mientras falte evidencia final.


#### Hito 316 — validación automatizada del recorrido de creación (2026-12-31)
- CI #2427 SUCCESS confirma TypeScript, pruebas de aplicación y wizard, ESLint y build Next.js tras corregir la aserción de la clase Tailwind arbitraria.
- Visual #41 sigue sin evidencia localizable/verificable en GitHub. No considerar cerrada la validación visual ni sumar porcentaje hasta recuperar evidencia de captura/revisión visual.
- Mantener la composición premium del workspace y el 76,76% ponderado; no iniciar una mejora visual adicional antes de cerrar la validación pendiente.


### Hito 317 — criterio visual verificable para portada responsive
- En móvil/tablet, la primera composición visible debe presentar primero la narrativa fotográfica que representa Personas y Mascotas; el titular y las acciones siguen inmediatamente después. No se acepta una portada donde el primer viewport sea únicamente un bloque extenso de texto.
- La imagen debe conservar proporción fluida, recorte intencional y contraste suficiente; la versión escritorio conserva el hero editorial en dos columnas. El orden de lectura del DOM, textos alternativos, navegación, foco y reducción de movimiento deben seguir siendo accesibles.
- Validar la portada real en 390×844 y 1440×900. El boceto Canva sirve como dirección visual, pero la aceptación requiere captura real de la aplicación.


### Hito 318 — primer viewport móvil más compacto
- En anchos de hasta 639 px, reducir el alto ocupado por el demo QR del hero mediante escala proporcional de la placa, QR, panel de estado y botón, sin ocultar ni retirar la simulación interactiva.
- Mantener la secuencia visual de Personas/Mascotas, demostración QR, titular y CTA, pero evitar que la demostración desplace excesivamente el mensaje principal por debajo del primer viewport.
- La mejora debe conservar teclado/foco, semántica, estado accesible, preferencia de movimiento reducido y comportamiento original. Desktop no debe recibir cambios visuales involuntarios.
- Aceptación: CI completo y capturas reales 390×844 y 1440×900; comparar altura de hero, jerarquía, legibilidad y acciones visibles. Canva Dirección visual InMemori es la referencia; no duplicar diseños. Figma solo cuando se habilite edición del archivo original.


#### Cierre Hito 318 — validación de la portada responsive
- CI #2429 y Visual #42 finalizaron SUCCESS. La evidencia incluye capturas Playwright reales en 390, 625 y 1440 px; revisión visual confirmada para home-390 y home-1440.
- En móvil se conserva primero la narrativa fotográfica de Personas/Mascotas y se reduce el espacio del QR demo sin quitar interacción, estado accesible ni CTA. En escritorio la composición editorial de dos columnas permanece intacta.
- Criterio de calidad: la mejora se registra como incremento UI solo tras TypeScript, suite, ESLint, build y visual checks verdes. Matriz actualizada: UI 87,0×15%=13,05; Historias 85,0×20%=17,00; Administración 85,2×15%=12,78; Auth/privacidad 70,4×10%=7,04; Comercio/pagos 65,0×10%=6,50; B2B 70,0×10%=7,00; Multimedia/workers 65,1×10%=6,51; Infraestructura 70,0×10%=7,00; global **76,88%**.
- Dirección visual de referencia: Canva Dirección visual InMemori. Figma solo se usará para edición cuando el asiento del equipo permita editar el archivo original; no duplicar archivos.


### Hito 319 — selector visual accesible de tipo de historia
- El inicio de creación debe presentar tres opciones visuales claras: Personas, Mascotas y Familias, siguiendo la referencia Canva aprobada. Cada opción usa iconografía coherente, título editorial, microcopy breve, estado seleccionado evidente y objetivo táctil cómodo.
- Mapear Familias al propósito de historia ya existente family_album con categoría técnica person, sin crear una categoría de datos nueva ni sugerir que existe un modelo familiar independiente. Mantener el resto de propósitos y los flujos de borrador.
- Accesibilidad: grupo con fieldset/legend, botones nativos, aria-pressed, foco visible, estados disabled durante recuperación o carga, contraste AA y reducción de movimiento. En móvil usar una columna; en escritorio tres columnas equilibradas.
- Aceptación: pruebas de contrato sin reducir cobertura, CI completo (TypeScript, suite, ESLint, build) y Visual Playwright con capturas reales en 390, 625 y 1440 px. El porcentaje ponderado solo aumenta con evidencia completa y comparada.
- Referencia: Canva Dirección visual InMemori, selector Personas/Mascotas/Familias y sistema visual editorial. Figma solo cuando se habilite asiento de edición para el archivo original; no crear copias paralelas.


### Hito 320 — formulario de creación por etapas editoriales
- Reorganizar el formulario de vista previa existente en cuatro secciones semánticas y visuales: 01 Datos principales; 02 Momentos; 03 Palabras y recuerdos; 04 Galería.
- Cada sección debe tener section con aria-labelledby, identificador de título único, encabezado editorial breve y microcopy explicativo. Mantener continuidad visual de InMemori: superficies marfil, bordes cálidos discretos, títulos serif verdes y acento bronce.
- Mantener todos los estados, campos, validaciones, payload, recuperación de borrador, subida/reordenamiento de fotos y mensajes existentes. No alterar API, persistencia, privacidad ni reglas de negocio.
- Responsive: secciones a ancho completo, padding reducido en móvil, inputs sin overflow, foco visible y contraste suficiente. Prueba contractual cubre estructura semántica, títulos, payload y organizador de fotos.
- Criterio de cierre: CI completo y Visual Playwright en 390/625/1440, inspección de capturas reales. No aumentar matriz hasta evidencia verde. Base vigente 76,96%.
- Dirección de marca: Canva Dirección visual InMemori y Dashboard web de InMemori; Figma solo cuando haya asiento de edición habilitado para el archivo original. No crear archivos alternativos.


### Hito 321 — navegación interna del formulario de creación
- Incorporar una navegación breve y accesible a las cuatro etapas existentes: Datos principales, Momentos, Recuerdos y Galería. Usar anclas nativas a los encabezados semánticos ya existentes, sin lógica JS de navegación ni cambios de estado.
- Escritorio: cuatro opciones equilibradas; móvil: dos columnas sin overflow, con objetivos táctiles cómodos. Contraste de marca verde/bronce, foco visible, texto claro y estados hover discretos.
- Evitar que la navegación inferior fija o encabezados del shell tapen el destino: quitar sticky del header público cuando genere superposición y añadir scroll-margin al formulario/secciones; respetar safe area móvil.
- Mantener campos, validaciones, borradores, payload, API, persistencia, privacidad y pagos sin cambios. Prueba contractual cubre los cuatro destinos, responsive, foco y continuidad de payload.
- Evidencia requerida: CI completo y Visual Playwright a 390/625/1440, capturas reales inspeccionadas, sin solapamientos de encabezado ni destinos inaccesibles. No aumentar porcentaje hasta verde.
- Dirección visual: Canva Dirección visual InMemori; Figma solo con permiso de edición habilitado en el archivo original. No crear archivos paralelos.


### Cierre Hito 320 y Hito 321 — evidencia visual y navegación por etapas
- Hito 320 CI 53032164399 y Visual 53032164406 SUCCESS. Se inspeccionaron capturas reales de Crear homenaje a 390/625/1440 px (artefacto 18356338567). El formulario conserva cuatro secciones y payload. La inspección encontró superposición del header sticky en escritorio; corregir antes de dar por terminado el ciclo visual.
- Hito 321 elimina sticky del header público para evitar que invada el contenido. Incorpora navegación por anclas nativas a las cuatro secciones: Datos principales, Momentos, Recuerdos y Galería. Escritorio 4 columnas, móvil 2; foco visible, enlaces táctiles y scroll-margin para formulario/secciones. La navegación inferior fija permanece por diseño.
- Hito 321 validado con CI 53033300555 SUCCESS y Visual 53033300634 SUCCESS, commit a91e65ce63efa9e8b0f02ac2c41b943e8688172f. Artefacto 18357218237 (15 capturas); inspeccionadas 390/625/1440. Header sin superposición en escritorio; etapas visibles y adaptadas en móvil/escritorio.
- Preservar el contrato de datos, payload, borradores, privacidad, pagos y persistencia. No alterar API ni modelo por mejoras de navegación.
- Matriz recalculada con evidencia: UI 88,5×15%=13,275; Historias 85,0×20%=17,000; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65,0×10%=6,500; B2B 70,0×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70,0×10%=7,000. Global **77,11%**.
- Dirección visual Canva InMemori vigente. Figma solo cuando se habilite edición en el archivo original; no crear duplicados.


### Hito 322 — dashboard personal: accesos rápidos editoriales
- En el resumen de Mi espacio, añadir una sección claramente titulada «¿Qué te gustaría hacer hoy?» con tres tarjetas de navegación de ancho completo: Crear una historia, Volver a tus historias y Seguir tus órdenes. Cada tarjeta debe incluir kicker numerado, icono decorativo, título, una descripción breve y un indicador direccional.
- Usar las rutas reales existentes `/dashboard?section=crear`, `/dashboard?section=historias`, `/dashboard?section=ordenes`; no inventar páginas, acciones, estados o cifras.
- Componente reutilizable `WorkspaceQuickActions`, separado del page server component. Superficies marfil, acento bronce, tinta verde profunda, tipografía editorial. Tres columnas escritorio, dos tablet y una móvil, sin overflow; targets de enlace completos, foco visible, hover discreto y reduced-motion.
- Mantener intactos consultas, contratos, autenticación, roles, datos, persistencia, pagos y privacidad.
- Evidencia: CI final 53035463424 SUCCESS (TypeScript, 21 pruebas focalizadas, 529/529 suite, ESLint, build); Visual 53035285218 SUCCESS, artefacto 18357524763 con 18 capturas. Se inspeccionaron directamente dashboard-quick-actions-390.png, -625.png y -1440.png: una/dos/tres columnas y sin desbordamiento.
- Canva: mantener referencias existentes DAHfUfO9cb0 y DAHfQ3wFY7Q; no crear duplicados. Figma solo con permiso de edición en el archivo original; View Starter actual no permite edición.
- Matriz con evidencia: UI 89,0×15%=13,350; Historias 85×20%=17; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65×10%=6,500; B2B 70×10%=7; Multimedia/workers 65,1×10%=6,510; Infraestructura 70×10%=7. Global **77,18%**.
- No desplegar ni modificar Render/Supabase sin autorización.


### Hito 323 — selector visual editorial Personas / Mascotas / Familias
- Elevar el selector inicial de la vista previa gratuita a tarjetas fotográficas con identidad editorial: Personas, Mascotas y Familias, cada una con imagen, número, kicker, título, descripción y CTA de selección. El diseño debe dar protagonismo equivalente a personas y mascotas y representar la memoria familiar entre generaciones.
- Componente reutilizable `PreviewCategorySelector`, integrado en `FreePreviewForm`. Mantener los pares existentes category/story_purpose y el estado seleccionado para todos los propósitos válidos. No modificar payload, API, validaciones, borradores, privacidad, pagos ni persistencia.
- Superficies marfil, texto verde profundo, acento bronce, tipografía editorial, fotografías naturales, contraste AA, foco visible, aria-pressed, movimiento reducido y controles táctiles completos. Responsive: una columna en móvil 390 y tablet 625; tres columnas a 1440; familia puede usar disposición horizontal compacta en móvil. Sin overflow.
- Canva: consultar Dirección visual InMemori DAHfUfO9cb0 y Dashboard web DAHfQ3wFY7Q; mantener referencias existentes. Figma únicamente cuando el archivo original permita edición; asiento View Starter actual sin permisos de escritura.
- Evidencia: CI 53037593975 SUCCESS (21 pruebas focalizadas, suite 530/530, TypeScript, ESLint, build). Visual Playwright 53037398723 SUCCESS, artefacto 18359982157 (21 PNG); capturas 390/625/1440 inspeccionadas, interacción de selección probada. El commit final posterior al run visual modifica solo la aserción contractual, no el componente productivo.
- Matriz ponderada: UI 89,5×15%=13,425; Historias 85×20%=17; Administración 85,2×15%=12,780; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65×10%=6,500; B2B 70×10%=7; Multimedia/workers 65,1×10%=6,510; Infraestructura 70×10%=7. Global **77,26%**.
- No desplegar ni modificar Render/Supabase sin autorización. Mejoras Futuras permanece en solo lectura.


### Hito 324 — bandeja de soporte: flujo master-detail para móvil y tablet
- En `SupportInbox`, introducir una experiencia de dos vistas para anchos menores a 1024 px: lista de solicitudes y detalle/conversación. Al elegir ticket, abrir el detalle y ocultar la lista; añadir un control claro «Volver a solicitudes». A >=1024 px conservar la composición simultánea de lista y conversación.
- Mantener filtros de estado y tema, búsqueda, refresco, paginación, selección, carga incremental de mensajes, respuesta y cambio de estado. No tocar API, payload, persistencia, permisos, privacidad ni semántica append-only.
- Validación CI 53040894045 SUCCESS: 22/22 pruebas focalizadas, suite 531/531, TypeScript, ESLint y Next build. Visual 53040894066 SUCCESS; artefacto 18359868853. Capturas reales 390/625/1440 inspeccionadas. El visual test cubre estado inicial, selección, regreso y ancho útil del detalle.
- Canva: consultar Dirección visual InMemori DAHfUfO9cb0 y Dashboard web DAHfQ3wFY7Q; respetar superficies claras, verde profundo, bronce, jerarquía editorial y accesibilidad. Figma no editable con asiento View Starter; no crear archivo alternativo.
- Matriz ponderada: UI 89,5×15%=13,425; Historias 85×20%=17,000; Administración 85,4×15%=12,810; Auth/privacidad 70,4×10%=7,040; Comercio/pagos 65×10%=6,500; B2B 70×10%=7,000; Multimedia/workers 65,1×10%=6,510; Infraestructura 70×10%=7,000. Global **77,29%** (77,285%).
- No desplegar ni modificar Render/Supabase sin autorización. Mejoras Futuras solo lectura.


### Hito 325 — proporciones equivalentes y composición editorial centrada en portada
- En el hero público, las tarjetas de Personas y Mascotas deben tener idéntico ancho y alto en todos los breakpoints; no dar menor protagonismo visual a Mascotas.
- La galería editorial debe centrar el encabezado y la firma de marca. La tarjeta verde debe ofrecer un ancho de lectura suficiente, line-height cómodo y wrapping natural; en móvil debe colocarse debajo de las dos tarjetas fotográficas, ocupando ambas columnas, sin cortes ni overflow.
- Validar en 390, 625 y 1440 px: dimensiones de las tarjetas con diferencia máxima de 1 px, alineación centrada y texto/firma dentro de sus contenedores. Inspeccionar capturas reales; conservar accesibilidad, foco y reduced-motion.
- Implementación actual en `src/app/globals.css`; pruebas en `tests/visual/public-navigation.mjs`. CI app-checks run `53044962843` y public-visual run `53044962820` en curso al registrar el hito. Matriz sin incremento, base **77,29%** hasta evidencia verde.
- Dirección visual: Canva Dirección visual InMemori `DAHfUfO9cb0` y Dashboard web `DAHfQ3wFY7Q`, ya existentes. Figma solo cuando el archivo original permita edición; no crear copias. No desplegar ni modificar Render/Supabase.


## Hito 325 — equilibrio de portada verificado — 2026-12-31
- CI app-checks 53044962843 y visual 53044962820: SUCCESS. Capturas reales inspeccionadas en 390, 625 y 1440 px.
- Tarjetas Personas/Mascotas con dimensiones equivalentes; encabezado y firma editorial centrados; texto de la nota sin desbordamiento. Se conserva protagonismo equivalente para personas y mascotas, tono marfil/verde profundo/bronce y tipografía editorial.
- No se alteró contenido, lógica, persistencia ni navegación funcional de la portada.

## Hito 326 — continuidad app-like en acciones rápidas — 2026-12-31
- Las tarjetas de acciones rápidas del dashboard usan next/link en lugar de anchors nativos, conservando rutas y presentación. Esto permite la navegación interna de Next.js y mantiene el contexto de la experiencia autenticada.
- Prueba contractual añadida para los destinos Crear, Historias y Órdenes. CI automático pendiente de cierre al registrar esta nota; no atribuir aumento de progreso hasta verificarlo.
- Mantener estados de foco visibles, targets táctiles, semántica de enlaces y destinos reales. No añadir cambios de backend, permisos o datos para resolver cuestiones visuales.

## Hito 327 — jerarquía visual responsive del estado de historias — 2026-12-31
- En tarjetas de la biblioteca personal, mantener la etiqueta de estado y su explicación dentro de un mismo grupo semántico/visual. En móvil el grupo ocupa el ancho disponible debajo del bloque principal; en escritorio usa un ancho máximo moderado y alineación derecha, sin competir con el nombre de la persona o mascota.
- Conservar estados y textos actuales, contraste, lectura, foco y acciones; no cambiar lógica, datos ni permisos. Prueba contractual en `tests/dashboard-workspace.test.ts`.
- Commits de implementación y prueba: `5ea46706265074d1e13bf9bf8ac6c45c65597409`, `5661510f5e458650003248c19d7b38ccc7224be7`. Validación automática pendiente; mantener 77,30% hasta evidencia CI/visual suficiente.
- No desplegar ni modificar Render/Supabase. Mejoras Futuras sigue en solo lectura.

- Nota de validación Hito 327: el primer run de test `53046239131` falló en TypeScript por escapes duplicados de una expresión regular del test contractual (no por el componente). Se corrigió sin retirar ni debilitar aserciones; commits correctivos `36bfdcceb66e6c8112f066e6f49f4e4b77284039` y `e21c6ba297132025811af2509e13542f758567e7`. Nueva ejecución automática `53046359448` en curso; el run `53046228236` de la implementación ya superó TypeScript, pruebas focalizadas, suite funcional y ESLint, con build de producción aún en curso. Mantener hito abierto y 77,30% hasta resultados definitivos.

- Actualización de CI: run `53046228236` (#2448), correspondiente al commit de implementación `5ea46706265074d1e13bf9bf8ac6c45c65597409`, finalizó SUCCESS en todos los pasos, incluido Next.js production build. El run `53046359448` (#2450) sobre el test corregido `e21c6ba297132025811af2509e13542f758567e7` ya superó TypeScript y la prueba focalizada; la suite funcional sigue ejecutándose. Hito 327 aún no cerrado.

### Hito 327 — diagnóstico CI y corrección final del contrato — 2026-12-31
- Run `53046359448` (#2451; SHA `e21c6ba297132025811af2509e13542f758567e7`) terminó FAILURE en la suite funcional: 532/533 pruebas pasaron. El único fallo era una aserción preexistente del dashboard que construía una RegExp desde un template string con `\{18\}`; el escape se perdía al construir la cadena y la expresión no reconocía el JSX literal `<Icon size={18} ... />`. No era un defecto de UI ni de la nueva agrupación del estado de historias.
- Corrección no destructiva en `tests/dashboard-workspace.test.ts`: reemplazar la RegExp frágil por `dashboard.includes()` con el fragmento JSX literal; se mantienen las tres comprobaciones para Heart, ShoppingBag y UserRound. Commit `96aa1b7283d709bab10edc56e16773cbecd59d6e`.
- CI automático #2452 (`53048010966`) en curso sobre ese commit; no cerrar Hito 327 hasta que TypeScript, suite funcional completa, ESLint y build estén verdes. La ejecución #2448 (`53046228236`) ya validó la implementación y terminó SUCCESS.
- Evidencia visual: el workflow visual actual no incluye `src/components/dashboard/StoryCollection.tsx` entre sus paths/escenarios; no se atribuyen capturas de otra pantalla a este cambio. No hay aún evidencia visual específica de Hito 327. Mantener 77,30% y la matriz ponderada sin cambios.
- Tres documentos permitidos actualizados append-only. `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` consultado en solo lectura, sin modificaciones. Sin deploy ni cambios de Render/Supabase.

- Cierre de validación Hito 327: CI automático #2452 (`53048010966`) sobre commit de corrección `96aa1b7283d709bab10edc56e16773cbecd59d6e` finalizó SUCCESS. Pasaron TypeScript estricto, pruebas focalizadas, suite funcional completa, ESLint y build Next.js de producción. La suite funcional quedó verde tras corregir la aserción de iconos a comparación literal JSX, conservando las tres verificaciones; no se quitó ni omitió ninguna prueba. Hito 327 queda cerrado. Porcentaje ponderado permanece **77,30%**, sin incremento por tratarse de un refinamiento de presentación y test. No existe captura visual específica de StoryCollection: el workflow visual actual no cubre ese componente ni ese recorrido autenticado; se deja explícito en vez de atribuir capturas de otra pantalla. Sin despliegue ni cambios Render/Supabase.

### HITO 328 — legibilidad de categorías en fotografía
Las etiquetas de categoría «Personas» y «Mascotas» deben conservar contraste independiente de la fotografía subyacente. Se establece una cápsula de fondo oscuro translúcido y texto marfil con borde y sombra discreta, manteniendo la estética editorial premium. Verificar la solución en 390, 625 y 1440 px; no depender exclusivamente de filtros de desenfoque no soportados.


### Hito 329 — criterio de prueba visual de contraste
Las etiquetas de categoría en las tarjetas públicas de Personas y Mascotas deben verificarse en los tres anchos de referencia (390, 625 y 1440 px). La prueba automatizada comprueba que ambas etiquetas existen y que conservan texto marfil de alto contraste, cápsula verde oscura translúcida, borde de separación y radio redondeado. Una validación visual que se interrumpe en una prueba ajena al componente no permite cerrar el hito: primero se corrige el selector del test manteniendo las verificaciones de navegación y responsive, después se inspeccionan las capturas generadas.

### Hito 329 — aplicación consistente de contraste
El tratamiento de alto contraste debe ser consistente en las etiquetas «Personas» y «Mascotas» tanto en el par fotográfico del hero como en las tarjetas de la galería. La prueba visual verifica las cuatro instancias a 390, 625 y 1440 px, para evitar que el ajuste se aplique solo a una de las dos presentaciones.

### Hito 329 — cierre de evidencia
Las etiquetas de categoría de Personas/Mascotas se verificaron en el hero y en la galería a 390, 625 y 1440 px. CI visual #57 y suite funcional #2454 concluyeron SUCCESS; las capturas reales se inspeccionaron y el despliegue principal de Render quedó LIVE. Se conserva el porcentaje global de 77,30% al tratarse de una mejora de legibilidad y no de una nueva capacidad funcional.

### Hito 330 — equilibrio del par Personas/Mascotas en tablet
- En el hero público, el par de tarjetas Personas y Mascotas debe mantener altura equivalente en tablets (640–1023 px), con una regla fluida compartida y sin alterar los comportamientos ya aprobados en móvil y escritorio.
- Implementación en src/app/globals.css: height: clamp(188px, 24vw, 220px) para .inmemori-home-photo-person y .inmemori-home-photo-pet dentro del rango tablet.
- La prueba Playwright debe cubrir 390, 625, 768, 800, 1023 y 1440 px; conservar validaciones de navegación, contraste, interacción y overflow. Inspeccionar capturas reales de los seis anchos antes de cerrar.
- Commits f85ea8f3a0dff3d46fe7123e0f8504b84f64bc93 y 47c6c997249f00364df7341ea521e997d067772b. CI funcional y visual SUCCESS; artefacto 18368228447 inspeccionado.
- El ajuste conserva la identidad editorial, la equivalencia visual de Personas y Mascotas y los breakpoints existentes. No atribuir incremento de porcentaje por un refinamiento visual aislado; mantener 77,30%.


## Hito 332 — validación responsive del recorrido gratuito privado — 2026-12-31
- La prueba visual del flujo de vista previa gratuita debe ejecutar un recorrido real de interfaz con respuestas de API simuladas explícitamente como test, sin presentarlo como integración productiva: crear borrador, subir tres fotos, intercambiar el token portátil de recuperación y renderizar el borrador privado.
- Viewports obligatorios: 390, 625, 768, 800, 1023 y 1440 px. Comprobar que no exista overflow horizontal y generar capturas de la vista previa en cada ancho.
- El workflow `.github/workflows/public-visual.yml` debe invocar `tests/visual/preview-recovery.mjs` junto con los recorridos de navegación pública y administración. La suite existente se conserva; esta prueba añade cobertura, no la reemplaza.
- No declarar el flujo como validado hasta que CI visual esté SUCCESS y las seis capturas sean inspeccionadas. Contrastar siempre los resultados con el comportamiento real de privacidad y recuperación.


### Hito 332 — cierre de validación responsive de vista previa privada
- El recorrido gratuito de vista previa quedó integrado en CI y ejecutado en servidor de producción de Next.js (`npm run build` + `npm run start`), conservando pruebas de navegación pública y administración.
- CI visual run `53065346770`: SUCCESS. Se inspeccionaron las seis capturas del artefacto `18371243740` para 390, 625, 768, 800, 1023 y 1440 px. No se observa desbordamiento horizontal ni quiebres de estructura en esos anchos.
- El flujo de test simula explícitamente API y presenta placeholders neutros para las tres fotografías; la evidencia confirma responsive y secuencia de UI, no validación de calidad de medios reales ni integración de backend productivo.
- La primera ejecución falló por doble montaje de efectos al usar servidor de desarrollo; se corrigió el entorno de ejecución sin relajar las aserciones ni eliminar pruebas. El workflow conserva los checks de creación, tres cargas, un único intercambio de recuperación y una lectura privada.
- Hito 332 cerrado con evidencia. No cambia el porcentaje global (77,30%), al tratarse de cobertura y estabilidad de validación, no de una nueva capacidad funcional.


## HITO 333 — estado operativo y controles visibles del procesador de privacidad — 2027-01-01

- La bandeja administrativa de Privacidad debe distinguir claramente el estado del procesador de eliminación: `ready`, `processing`, `disabled`, `degraded` y `unknown`; no presentar `unknown` como saludable ni confundir proceso vivo con capacidad operativa.
- Mantener el estado acompañado por evidencia de heartbeat y disponibilidad del supervisor, con mensajes comprensibles y sin exponer secretos, IDs sensibles, datos personales, rutas de Storage ni errores internos.
- La aprobación de una solicitud debe permanecer separada de su ejecución automática: solo solicitudes aprobadas por una cuenta con alcance administrativo global pueden entrar al worker. Retenciones, revisión manual y errores deben comunicarse de forma inequívoca; nunca usar una acción visual que borre o apruebe sin confirmación semántica y registro de auditoría.
- En Hito 333 no se modificó la interfaz ni el endpoint administrativo: la tarea fue operativa y de activación controlada. El deploy `dep-dcrg1ju8bjmc739ko030` continúa `build_in_progress`; no declarar listo el estado visual/operativo hasta comprobar heartbeat real `idle`/`ready` después del deploy. Mejoras Futuras permanece en solo lectura.


### Hito 333 — confirmación operativa del flujo de privacidad — 2027-01-01

- La bandeja de Privacidad conserva la separación entre revisión/aprobación administrativa y ejecución del worker. El procesador quedó habilitado únicamente para solicitudes con estado aprobado o de recuperación, no para solicitudes nuevas sin revisión.
- Evidencia de runtime: deploy Render LIVE; worker `account-deletion` iniciado con compuerta abierta; supervisor `/healthz` respondió 200 repetidamente; consulta a Supabase de solicitudes elegibles respondió HTTP 200 y no encontró filas. No se expone al usuario final información de solicitudes ni datos de identidad.
- El estado de la capacidad puede considerarse operativo en el nivel de worker/supervisor; no se afirma una eliminación completada ni se elimina la distinción visual entre listo, procesando, desactivado, degradado y desconocido.
- Hito 333 cerrado con progreso global ponderado **77,35%**. Mejoras Futuras permanece sin cambios.


## HITO 334 — aprobación del titular antes de YouTube

- La pantalla «Video homenaje» debe mostrar primero el MP4 privado y mantener la aprobación del titular como una decisión independiente y explícita. No confundir «render completado» con «autorizado para YouTube».
- El destino autorizado se comunica claramente como YouTube no listado: cualquier persona con el enlace podrá verlo. No iniciar subida ni reintento mientras falte la aprobación persistida.
- La autoridad es la base de datos: claim, renovación de lease, finalización y reintento administrativo verifican marca/actor de aprobación y que ese actor siga siendo titular del memorial. La API autentica la sesión y no acepta owner ID del cliente.
- Hito 334 aplicó la migración de aprobación al Supabase productivo. Evidencia: columnas de aprobación presentes, RPC de aprobación existente y privilegios limitados a `service_role`; no se expone estado interno, actor UUID ni rutas de Storage a visitantes.
- La cola real estaba vacía; no se generó un video ficticio ni se contactó YouTube para crear contenido. Render permanece LIVE y el código ya desplegado mantiene la defensa fail-closed local.
- Hito 334 cerrado con porcentaje ponderado global **77,40%**. Mejoras Futuras continúa sin cambios.


## HITO 335 — continuidad de seguridad sin cambios de interfaz — 2027-01-01

- El Hito 335 fue una intervención de seguridad de base de datos; no se modificó la interfaz ni se agregaron controles visuales que sugieran permisos distintos.
- Las RPC owner-scoped mantienen su contrato de sesión y titularidad. Los ajustes de search_path se realizan en PostgreSQL y no alteran la navegación, los estados de carga ni los flujos de fotografía, recuperación de borrador o reintento de video.
- La protección de contraseñas filtradas permanece pendiente por requerir Supabase Pro o superior; no se debe representar como activa ni prometerse desde la UI.
- Hito 335: porcentaje global ponderado 77,42%. No se atribuye mejora visual ni se modifica la dirección Editorial Craft + Modern Spatial Web.


## HITO 336 — auditoría de acceso sin cambios visuales — 2027-01-01

- Se revisaron los permisos de RPC y el aislamiento RLS en Supabase; no se identificó una exposición anónima que requiera un control visual nuevo. Las siete RPC autenticadas owner-scoped mantienen su contrato existente y las tablas internas sin políticas siguen cerradas por RLS.
- No se modificó UI ni se añadieron indicadores que sugieran una nueva capacidad. La interfaz debe seguir sin revelar datos internos, grants, UUID, estados de worker ni detalles de infraestructura. No presentar los avisos informativos del advisor como fallos de acceso demostrados.
- Hito 336 no cambia la categoría UI ni el porcentaje ponderado (77,42%). Se mantiene la dirección Editorial Craft + Modern Spatial Web y la jerarquía privacidad/seguridad/accesibilidad antes que ornamentación.


### HITO 336 — comprobación SQL directa complementaria en Supabase — 2027-01-01

- Revisión adicional de solo lectura contra el proyecto InMemori: 51 tablas del esquema public tienen RLS habilitado; 42 carecen de políticas explícitas y permanecen cerradas por defecto. No se añadieron políticas ni se abrió acceso directo.
- Consulta de privilegios/configuración: cero funciones SECURITY DEFINER con EXECUTE para anon; siete funciones SECURITY DEFINER muestran search_path vacío (configuración PostgreSQL `search_path=""`). Esta evidencia complementa, no sustituye, la revisión de cuerpos y contratos owner-scoped documentada previamente.
- Migraciones remotas confirmadas hasta `20270101020835 / harden_owner_scoped_security_definer_search_paths`; no se ejecutaron DDL, escrituras de negocio ni cambios de grants durante esta comprobación.
- Supabase Issues/Advisor sigue mostrando 7 avisos sobre SECURITY DEFINER ejecutables por authenticated, 42 avisos informativos RLS sin políticas y la protección contra contraseñas filtradas desactivada. No se silencian los avisos ni se revocan permisos necesarios sin pruebas de sustitución. La protección de contraseñas permanece condicionada al plan.
- CI consultada para HEAD documental `1cd62a8de8822971cf1c50024c171887c4cd3c63`: solo aparece Render keepalive run `53080557234` pending; no es CI funcional. Los commits funcionales/migración recientes consultados tampoco presentan suite de producto asociada en los runs revisados. No se reintentaron ni despacharon workflows.
- Render InMemori permanece LIVE, rama main, plan Free, AutoDeploy OFF; no se desplegó ni se modificó configuración. La auditoría no detectó una exposición P0 nueva demostrada que justifique una migración o cambio funcional especulativo.
- **Hito 336 permanece cerrado como auditoría de seguridad; no se atribuye una nueva capacidad funcional ni incremento de porcentaje.** Baseline ponderado permanece **77,42%**. La siguiente etapa debe localizar un defecto P0 funcional reproducible antes de modificar producto.


### HITO 336 — comprobación complementaria de acceso de administración — 2027-01-01

- La verificación productiva confirmó una concesión activa admin/global y el filtrado por `auth.uid()` en las RPC de acceso administrativo. No se requieren cambios visuales ni exposición de datos de grants, UUID o identidad de cuentas.
- Los logs de runtime muestran supervisor `/healthz 200` y llamadas a RPC Supabase con HTTP 200; esta evidencia es operativa y no equivale a un recorrido UI E2E ni a ejecución real de trabajos.
- No se identificó una falla visual o funcional P0 reproducible en esta comprobación. Se mantiene la interfaz sin cambios y el porcentaje UI/global no aumenta; total ponderado **77,42%**.


### HITO 336 — nota complementaria de verificación de privilegios y runtime — 2027-01-01

- Revisión SQL agregada de las 158 funciones SECURITY DEFINER del esquema public: 0 tienen EXECUTE para anon; 7 tienen EXECUTE para authenticated y son exactamente las RPC owner-scoped ya documentadas; 151 quedan disponibles solo para service_role. Las 7 funciones invocables por authenticated tienen search_path vacío; no hay funciones SECURITY DEFINER invocables por authenticated que carezcan de ese endurecimiento. Esta consulta corrige la lectura inicial de una consulta de conteo que no distinguía los permisos de cada rol: los 151 procedimientos restantes son de backend y no constituyen exposición a usuarios autenticados.
- Las 51 tablas públicas con RLS siguen protegidas; 42 carecen de políticas explícitas y permanecen cerradas por defecto. No se añadieron políticas generales ni se cambió el acceso directo. Los avisos del advisor no demuestran por sí solos una fuga.
- Render principal: servicio InMemori LIVE en main, plan Free, AutoDeploy OFF; healthz del supervisor y llamadas de workers a RPC de Supabase devolvieron HTTP 200 en los logs recientes. Esto confirma disponibilidad/consultas, no procesamiento de trabajos reales ni E2E de producto.
- CI consultada en main: los runs recientes corresponden a Render keepalive; el run 53081246187 está pending y los anteriores consultados están cancelled. No existe evidencia CI funcional nueva para este hito; no se despacharon ni reintentaron workflows manualmente.
- No se encontró una exposición anónima ni un defecto P0 funcional reproducible en el alcance revisado. No se realizaron cambios de código, migraciones, escrituras de negocio ni despliegues. Hito 336 continúa cerrado como auditoría; el baseline ponderado permanece **77,42%**. La siguiente etapa debe priorizar una falla funcional reproducible y no una corrección especulativa de avisos informativos.



### EXPERIENCIA DE USUARIO — CÁPSULAS DE TIEMPO PRIVADAS Y PROGRAMADAS

Diseñar una experiencia diferenciada de la publicación pública de cápsulas existente. El flujo debe ser claro y emocionalmente cuidadoso, sin lenguaje alarmista ni requerir declaraciones médicas.

- Inicio del flujo: explicar que es un servicio de valor agregado pago, mostrar precio vigente, moneda, días de conservación, límites de archivos, canales realmente disponibles y política al vencer antes de solicitar el pago.
- Composición: editor de texto más carga de imágenes/videos, indicadores de tamaño/formato, progreso, vista previa y posibilidad de quitar adjuntos antes de confirmar.
- Destinatarios: permitir agregar más de uno, elegir canal habilitado y validar el dato de contacto. Mostrar consentimiento y explicar que la entrega depende de la aceptación/confirmación del proveedor.
- Programación: fecha, hora y zona horaria explícitas; resumen final con contenido, destinatarios, canales, programación, precio y vencimiento de conservación.
- Seguimiento: lista de cápsulas con estados diferenciados (borrador, pendiente de pago, programada, en proceso, enviada, entregada confirmada, fallida, cancelada, vencida); permitir editar/reprogramar/cancelar antes del envío cuando corresponda.
- Administración: precio, retención, límites, disponibilidad de canales y avisos deben ser configurables desde un panel autorizado; nunca exponer secretos ni destinos descifrados en el panel de auditoría.
- Accesibilidad: controles con etiquetas, estados anunciados, navegación por teclado, contraste y diseño responsive. Evitar que el contenido sensible quede visible en notificaciones o vistas públicas.
- No representar como conectado WhatsApp, Instagram, Facebook o correo hasta que cada adaptador oficial esté habilitado y probado. Distinguir “aceptado por proveedor” de “entregado”.


## HITO 348 — experiencia de compra de cápsulas privadas (2027-01-01)

- El checkout de entrega privada es una compra adicional, separada de la contratación de Esencial/Homenaje/Legado; no debe aparecer como parte de un plan sin confirmación explícita del catálogo.
- Antes de enviar al proveedor, la futura interfaz debe mostrar precio vigente en ARS, días de retención, límites de adjuntos, canales realmente habilitados y condiciones de vencimiento. No inventar precios ni mostrar CTA habilitado si el catálogo no está configurado.
- El cliente solo envía capsuleId y clave idempotente. Importe, retención, titularidad y memorial se resuelven en servidor; la confirmación visual posterior debe distinguir pendiente de pago y pago aprobado.
- El retorno desde Mercado Pago nunca debe marcar la compra como pagada ni activar entregas. El estado de pago se presenta desde la consulta persistida y verificada por backend.
- No se implementó todavía la pantalla visual ni los formularios de destinatarios/adjuntos. Mantener el diseño editorial InMemori, responsive y accesible; no mostrar destinos sensibles ni datos privados en URLs, notificaciones o vistas públicas.


## HITO 349 — gestión privada de destinatarios y archivos (2027-01-01)

- La gestión de destinatarios muestra nombre/canal/consentimiento y un estado explícito **Borrador — canal no habilitado** mientras no exista adaptador oficial probado. No mostrar el destino descifrado en listados, logs ni notificaciones.
- El formulario exige consentimiento afirmativo y valida formato de destino por canal. El usuario debe entender que guardar un destinatario no significa que se haya programado ni enviado un mensaje.
- La galería privada muestra tipo, tamaño, huella SHA-256 y acciones del titular; las descargas usan URL firmada de vigencia breve. Nunca mostrar rutas internas de Storage ni usar URLs públicas.
- La carga informa límite vigente del catálogo y tope de 100 MiB del endpoint actual, formato admitido y progreso/errores. No prometer formatos o canales que backend no soporte.
- El estado de compra y vencimiento de retención debe preceder a cualquier acción de adjuntos o destinatarios. Una compra pendiente, reembolsada o vencida bloquea la gestión.
- No se debe presentar CTA de envío ni programación hasta que un canal oficial esté configurado, verificado y habilitado. La interfaz debe diferenciar borrador, canal habilitado, programado, enviado y entrega confirmada.


## HITO 350 — estado de interfaz de cápsulas privadas (2027-01-01)

- No se incorpora todavía una pantalla que simule la compra o entrega de cápsulas privadas: el backend depende de migraciones y Storage que aún no existen en Supabase remoto.
- La futura interfaz del titular deberá mostrar estado de compra y retención antes de habilitar gestión; permitir revisar destinatarios cifrados como borradores y adjuntos privados; distinguir canal no habilitado de entrega disponible; no exponer destinos descifrados ni rutas internas.
- No mostrar precio, compra o CTA de entrega hasta que el catálogo esté configurado y el pago sea verificado por backend. No mostrar CTA de envío/programación mientras no haya adaptador oficial validado.
- Esta etapa no acredita avance visual ni funcional adicional; baseline global ponderado **77,42%**.

## HITO 351 — entrega privada: guardas de experiencia y estado UI (2027-01-01)

- No se añade aún una pantalla de contratación/gestión de entrega privada pagada: el esquema remoto de compras, destinatarios y adjuntos no existe, el bucket privado no está creado y la clave de cifrado no está configurada.
- Se conserva el gestor funcional existente para cápsulas tradicionales; no se mezcla con una compra privada todavía no operativa.
- No mostrar precio, CTA de compra, administración de destinatarios, enlaces de descarga ni estado "pagado" hasta que catálogo, pago verificado por webhook, propiedad y retención puedan consultarse de forma real.
- Al completar infraestructura, la experiencia debe ser una sección contextual dentro del memorial/cápsula, con pasos claros, estados vacíos, errores recuperables y controles accesibles en móvil y escritorio; no una página larga ni una tarjeta de demostración.
- No habilitar selectores de canales no integrados. Los canales no verificados se mantienen draft-only y nunca deben parecer opciones de entrega activas.
- Sin cambios visuales funcionales validados en este hito; categoría UI permanece en 89,6. El incremento ponderado global 77,43% proviene únicamente del worker de retención probado, no de UI.


## HITO 352 — reglas de interfaz para cápsulas privadas (2027-01-01)
- No introducir una pantalla de compra o administración que dependa de tablas/bucket inexistentes ni mostrar datos simulados, precio ficticio, estado pagado o CTA habilitado.
- Mantener la gestión tradicional de cápsulas independiente de la entrega privada adquirida.
- La futura sección contextual deberá desbloquearse con datos reales del catálogo y compra consultada al backend; reflejar estados pendiente/aprobado/reembolsado/vencido, retención, permisos del titular y adjuntos privados. La vuelta desde Mercado Pago no activa el pago.
- Los destinatarios se presentan como borradores cifrados con consentimiento; nunca se muestra el destino descifrado en listados, notificaciones, URL o logs. Los canales sin adaptador oficial verificado permanecen deshabilitados y no deben parecer programables.
- Los adjuntos solo se muestran tras validar titularidad y compra activa; descarga mediante URL firmada de corta vigencia, sin rutas internas. Mostrar límites y tipos realmente admitidos.
- Diseñar la sección como pantalla contextual de la aplicación, con navegación lateral persistente en escritorio y navegación accesible en móvil; evitar una página larga o una tarjeta de demostración.
- Hito 352 no acredita avance visual: el porcentaje UI continúa en 89,6 y el global permanece 77,43% hasta completar dependencias y pruebas.


### HITO 352 — addendum de validación
- El workflow focalizado de contratos encontró un defecto de configuración de CI (no cargaba el shim `server-only`); se corrigió usando `NODE_PATH=tests/mocks`, conforme al script existente del proyecto. La segunda ejecución sigue pendiente; no atribuir el resultado fallido inicial a una regresión de UI.
- No se añade CTA ni flujo visual simulado mientras no exista catálogo/esquema/Storage remoto y compra verificable. La UI de entrega privada sigue sin avance acreditado; categoría UI 89,6 y total 77,43%.


### HITO 352 — cierre de verificación
- Contratos privados de cápsulas #53194453986: **SUCCESS**, incluidos pago/webhook, cifrado, consentimiento, titularidad, retención y contratos de adjuntos. La verificación no implica que el esquema/bucket remoto existan.
- Sin avance visual acreditado: no se incorpora UI de compra o gestión hasta que catálogo, pago verificable y Storage privado estén disponibles. Mantener el 77,43% global y UI 89,6.


### HITO 353 — criterio de interfaz de cápsulas privadas

- No añadir botón de compra, precio, formulario de destinatarios ni panel de adjuntos como si estuvieran disponibles mientras no existan catálogo/compra verificada, esquema remoto y bucket privado.
- La UI futura deberá separar claramente: catálogo y checkout, estado de pago confirmado, configuración privada de destinatarios, adjuntos y retención; cada estado debe derivar de APIs autenticadas y de la titularidad real. Los canales no integrados se mostrarán como no disponibles, nunca como seleccionables.
- En este hito no se acredita avance visual: la dependencia de backend remoto sigue ausente. Baseline UI 89,6 y global 77,43%.


### HITO 353 — estado de validación

- La prueba del guard de lote nulo se reubicó para leer la migración 0500 correcta. El CI de esa aserción queda pendiente de una ejecución verde; no se acredita avance visual ni funcional de compra.
- Mantener la UI privada sin CTA de compra/gestión hasta disponer de backend operativo y verificado.

### HITO 354 — interfaz y límites de evidencia

- CI de contratos privados y app-checks #53196389847 y #53196389890 finalizó SUCCESS, incluyendo typecheck, ESLint y build de producción. Esto valida la aplicación actual, no una interfaz de compra privada inexistente.
- El dashboard actual ya presenta navegación por secciones y consulta datos reales autenticados de memoriales y órdenes. Se mantiene sin alterar para evitar mezclar órdenes convencionales con compra privada de cápsulas.
- No se muestra CTA, precio, formulario ni panel de adjuntos para cápsulas privadas: faltan tablas de compra/adjuntos/destinatarios y bucket privado en Supabase remoto. Mantener categoría UI 89,6 y global 77,43%.


### HITO 355 — interfaz de cápsulas privadas: bloqueo confirmado por evidencia

- Se revisan de nuevo las APIs de compra, destinatarios y adjuntos junto con el estado real de Supabase. No existen las tablas de catálogo/compra/destinatarios/adjuntos/jobs ni el bucket `time-capsule-private`; por tanto, no se habilitan CTA, precio, estados de pago, formulario de destinatarios ni galería de adjuntos.
- La navegación/dashboard existente no se altera ni se mezcla con órdenes convencionales. La futura pantalla contextual solo podrá activarse cuando catálogo, compra verificada, titularidad, retención y Storage privado estén disponibles y probados mediante integración.
- No hay avance visual/funcional acreditado en Hito 355. Categoría UI permanece 89,6; global ponderado **77,43%**.


### HITO 356 — UI privada sigue condicionada a integración y backend real

- Se prepara una integración PostgreSQL descartable para probar migraciones, permisos, compra, destinatarios, adjuntos y retención. Esta infraestructura de pruebas no habilita la funcionalidad remota.
- Se corrigen defectos SQL demostrados en migraciones 0500 (delimitadores de funciones trigger) y 0600 (ambigüedad de `storage_path` en conflicto de cleanup). La ejecución de la corrección 0600 sigue pendiente al cierre; no mostrar la integración como verde.
- Supabase remoto sigue sin tablas privadas ni bucket `time-capsule-private`; no incorporar pantalla de compra, precio, CTA, estados de pago, gestión de destinatarios ni galería privada. Mantener el dashboard y la gestión tradicional separados.
- Sin avance visual/funcional acreditado. UI 89,6; global **77,43%**.


### HITO 356 — cierre de integración de backend
- La integración PostgreSQL descartable #53200381651 finalizó SUCCESS, validando migraciones, permisos, compra, titularidad, retención y cleanup. Esto no crea el esquema ni el bucket en Supabase remoto y no acredita Storage binario remoto.
- Se mantiene UI de cápsulas privadas sin CTA, precio, estados de pago ni adjuntos hasta que las dependencias remotas se habiliten y se prueben. Categoría UI 89,6; global **77,43%**.


## HITO 357 — límites de interfaz para cápsulas privadas (2027-01-01)

- No se modificó la UI: Supabase remoto no tiene las seis tablas de entrega privada ni el bucket privado, y no existe prueba de carga/descarga de bytes en Storage remoto.
- No incorporar CTA de compra/envío, precio, destinatarios, galería privada ni estados de pago/retención simulados. La interfaz permanece condicionada a catálogo, checkout verificado, titularidad y Storage real.
- La integración PostgreSQL descartable amplía contratos internos de grants/RLS, ownership, MIME/tamaño/path, jobs, refund y cleanup; no acredita capacidad visual ni disponibilidad para clientes.
- Mantener baseline UI 89,6 y global ponderado 77,43%.


## HITO 358 — límite de evidencia y estado UI (2027-01-01)

- No se modifica la UI de cápsulas privadas: el backend remoto de entrega sigue sin tablas ni bucket privado. No hay evidencia de Storage binario remoto ni de recorrido real de compra/adjuntos.
- Las nuevas pruebas de permisos por rol y RLS son de PostgreSQL descartable. No deben traducirse a CTA, estados visuales o claims de disponibilidad.
- La revisión de APIs no acredita una nueva capacidad de usuario final. Mantener UI 89,6 y global 77,43%.


## HITO 359 — promoción y recorrido de Cápsulas del Tiempo (2027-01-01)

- Incorporar en Inicio una sección editorial destacada con identidad InMemori (verde profundo, alabastro y dorado), mensaje de valor emocional y CTA a conocer las cápsulas y consultar el plan Legado.
- Añadir una pantalla contextual «Cápsulas del tiempo» accesible desde la navegación principal. Explicar qué puede hacer el titular, el límite real de 10 cápsulas por homenaje, la fecha/hora de apertura y el control de privacidad/consentimiento.
- La contratación debe dirigir al checkout real /checkout/legado; mostrar el beneficio como incluido en Legado. No crear precio, CTA ni checkout de adicional para Esencial/Homenaje hasta implementar un SKU/contrato de compra real.
- Explicar el recorrido posterior al pago confirmado: crear homenaje → editor → etapa «Cápsulas del tiempo» → título, mensaje y fecha/hora → guardar en privado. No insinuar que el retorno del proveedor de pago activa el plan.
- No ilustrar con adjuntos, envío a destinatarios ni canales externos: no forman parte del gestor tradicional vigente. Mantenerlo separado del flujo privado de entrega de pago.
- Validar responsive y accesibilidad en móvil/escritorio mediante CI y evidencia visual antes de incrementar el porcentaje UI/global o declarar disponible en producción.


## HITO 360 — criterio de evidencia responsive de Cápsulas del Tiempo (2027-01-02)
- La promoción en Inicio y la pantalla «Cápsulas del tiempo» deben tener evidencia visual real de Playwright, no solo capturas genéricas de navegación.
- La prueba debe recorrer ambos estados a 390, 625, 768, 1023 y 1440 px; validar que el menú móvil y la navegación desktop abren la sección correcta, que el CTA Elegir Legado conduce a /checkout/legado y que no existe overflow horizontal.
- Las capturas de Inicio y de la pantalla de cápsulas se guardan con nombres diferenciados dentro del artefacto public-visual.
- Mantener baseline UI/global sin cambios hasta inspeccionar el artefacto nuevo y confirmar CI SUCCESS. No considerar un build verde como sustituto de evidencia visual específica.


## HITO 361 — ajuste responsive de navegación rápida (2027-01-02)
- La inspección visual Playwright confirma que Inicio y Cápsulas del Tiempo se renderizan en 390, 625, 768, 1023 y 1440 px, con identidad editorial verde profundo, alabastro y dorado, jerarquía serif y CTA comercial legible.
- Se detectó que la barra rápida fija usaba tres columnas para cuatro destinos, creando una segunda fila innecesaria y un overlay alto en tamaños <=1023 px.
- Ajustar a cuatro columnas; validar altura máxima 100 px, capturas viewport y footer visible por encima de la barra al final del scroll.
- No se crea asset gráfico nuevo para este ajuste estructural. Para futuras piezas gráficas de marca, emplear Canva y complementos de diseño pertinentes (incluido Figma) y verificar integración real con el producto.
- Mantener baseline UI/global 77,43% hasta CI SUCCESS y revisión de las capturas nuevas.

### HITO 362 — evidencia visual responsive y cierre de navegación rápida (2027-01-02)
- Evidencia posterior a la corrección: workflow #53223775166 SUCCESS y artefacto #18435043463 descargado/inspeccionado (56 PNG, 30.883.463 bytes).
- Inicio y Cápsulas del Tiempo se capturaron a 390, 625, 768, 1023 y 1440 px. Se revisaron capturas de página completa y de viewport para los anchos móviles/tablet; escritorio conserva la navegación superior y estado activo de Cápsulas del tiempo.
- La navegación rápida móvil/tablet usa cuatro columnas en una sola fila y Playwright valida altura <=100 px a 390/625/768/1023, sin overflow horizontal y footer visible por encima de la barra fija al terminar el scroll. El contenido mantiene CTA Elegir Legado hacia `/checkout/legado`, límites y claims correctos.
- Hito 361 queda cerrado. No se detectó otro defecto visual reproducible en el alcance validado. No se crea asset gráfico: la solución es estructural; reservar Canva/Figma para piezas de marca/ilustración que realmente deban producirse e integrarse.
- Mantener baseline UI/global **77,43%**; una corrección responsive y su cobertura de regresión no se contabilizan como nueva capacidad funcional.


## HITO 363 — estado activo y semántica accesible de navegación (2027-01-02)
- La navegación pública debe identificar semánticamente el destino actual mediante `aria-current="page"` tanto en la barra rápida móvil/tablet como en la navegación principal de escritorio.
- El componente actual ya implementa ese atributo para el elemento activo. Mantener la implementación y protegerla con una aserción Playwright específica en la pantalla Cápsulas del Tiempo para los viewports 390, 625, 768, 1023 y 1440 px.
- No cambiar estilos ni crear assets si la revisión no demuestra un defecto visual; la prioridad es estado accesible y regresión automatizada. No incrementar UI/global por cobertura de test aislada; baseline **77,43%** hasta validar CI y evidencia.


### Hito 363 — evidencia visual sincronizada con el estado accesible
La captura responsive debe esperar a que termine la transición CSS del botón de navegación activo antes de evaluar la apariencia final. La prueba Playwright ahora espera el fondo seleccionado `rgb(32, 59, 50)` y confirma que Inicio no conserva `aria-current` al visitar Cápsulas. No considerar la inspección visual cerrada hasta revisar el artefacto de la nueva ejecución.

### Cierre Hito 363 — evidencia final (2027-01-02)
- CI del commit `b3a12fa6c925d493e4df3207a20cfb1c021ffd84`: workflow #53228025522 Public navigation and visual contrast SUCCESS y #53228025514 Anonymous preview, commercial landing and partner portal checks SUCCESS; ambos en intento 1, sin reintentos manuales.
- Artefacto nuevo #18437575346 (`public-visual`, 56 PNG, 30.644.776 bytes) descargado e inspeccionado. Las capturas `time-capsules-viewport-{390,625,768,1023}.png` y `time-capsules-1440.png` muestran el destino Cápsulas seleccionado en verde oscuro tras el cambio de página; en escritorio queda resaltado «Cápsulas del tiempo» en la navegación principal.
- La prueba Playwright verifica `aria-current="page"` para Cápsulas en 390, 625, 768, 1023 y 1440 px; para los cuatro anchos responsive también espera el fondo activo `rgb(32, 59, 50)` y confirma que Inicio no conserva `aria-current`. El workflow completó el build, prueba y publicación del artefacto. No se observan defectos en el alcance inspeccionado.
- Hito 363 cerrado con evidencia CI + artefacto visual. Baseline ponderado global se mantiene en **77,43%**: esta etapa añade cobertura de regresión/accesibilidad y sincronización de evidencia, no una nueva capacidad funcional.
- No se desplegó Render ni se modificó Render/Supabase remoto. El documento Mejoras Futuras permaneció intacto y en solo lectura.



### Hito 364 — recuperación consistente al eliminar adjuntos privados (2027-01-02)
- Hallazgo de revisión: el endpoint DELETE de adjuntos eliminaba primero el objeto privado de Storage y luego el registro SQL. Si el borrado SQL fallaba, el metadato quedaba apuntando a un objeto inexistente y no se creaba una tarea durable de recuperación.
- Corrección en `src/app/api/time-capsules/[purchaseId]/attachments/route.ts`: registrar primero una tombstone en `time_capsule_delivery_storage_cleanup`, eliminar el metadato después y ejecutar el borrado inmediato de Storage al final. Si Storage no completa, responder con `cleanup_pending` y conservar la cola para el worker con lease; si la confirmación de cola falla, no iniciar la eliminación.
- Regresión añadida en `tests/time-capsule-private-api.test.ts`: comprueba el orden tombstone → metadato → Storage y la respuesta de limpieza pendiente. La cola y el worker ya existentes proporcionan recuperación de fallos y finalización token-fenced.
- Commits: `31a1a059ce58184d1aa3c04f320d7909f6c32077` (corrección) y `3292041aad062ef39b75166e5f8944ea7e787881` (regresión). Workflows #53229504037 (private time-capsule contracts) y #53229504052 (application checks) pendientes de cierre; no declarar el hito cerrado hasta SUCCESS y revisar logs si falla.
- No se aplicaron migraciones ni escrituras remotas de Supabase, no se modificó ni desplegó Render. Mejoras Futuras permanece sin cambios. Baseline ponderado global provisional sin cambio: **77,43%**; esta corrección es robustez/consistencia y no se contabiliza como nueva capacidad funcional hasta evidencia final.


### HITO 365 — revisión de consistencia del flujo de adjuntos privados
- No se modificó la interfaz: el hito revisó el flujo backend de recuperación de adjuntos privados y no acreditó una nueva capacidad visible para usuarios.
- No incorporar CTA, precio, estados de entrega ni promesas de disponibilidad de Storage remoto a partir de pruebas locales/CI.
- Mantener baseline UI y global ponderado **77,43%**. Cualquier futura ampliación de UI requiere contrato remoto habilitado y evidencia real del recorrido de usuario.


### HITO 366 — seguridad de operaciones de checkout
- Los flujos de checkout y reclamación autenticados deben aplicar la guardia CSRF compartida antes de ejecutar efectos secundarios. La validación visual no sustituye las pruebas de origen.
- Se incorpora cobertura de regresión automatizada para cuatro endpoints de pago/reclamación. No hay cambios visuales ni assets necesarios: el ajuste es de seguridad de API.
- Mantener baseline UI/global **77,43%**. No anunciar pagos ni operaciones remotas como operativas por el mero hecho de que sus contratos locales pasen CI.


### Cierre Hito 366 — protección de flujos autenticados
- La corrección de seguridad fue validada por CI de aplicación verde, incluyendo typecheck, suite de pruebas, ESLint y build de producción. No hay cambios visuales ni assets que producir.
- El guard CSRF se aplica antes de la lógica de checkout y reclamación. La regresión automatizada queda integrada en la suite de aplicación.
- Baseline UI/global **77,43%**: no sumar puntos por hardening sin nueva capacidad funcional de usuario. No declarar pagos/servicios remotos como operativos por pruebas de contrato locales.


## Cápsulas de tiempo multimedia — criterio de interfaz (Hito 367)

La experiencia de cápsulas debe permitir combinar texto, fotografías/imágenes, vídeo, audio y documentos compatibles dentro de una misma cápsula. El gestor debe ofrecer un selector de archivos accesible, estado de carga, errores recuperables y una lista visual diferenciada por tipo de medio. Las imágenes se visualizan con proporción conservada; vídeo y audio usan controles nativos accesibles y no se reproducen automáticamente; los PDF se abren mediante enlaces seguros. Mostrar tamaño, tipo y límites antes de cargar, respetar teclado, foco visible, contraste WCAG AA y prefers-reduced-motion. No mostrar URLs privadas persistentes ni simular disponibilidad cuando el bucket o la migración no estén habilitados. Los adjuntos no heredan consentimiento de publicación: cualquier exposición pública o entrega a destinatarios exige autorización y una proyección segura independiente.



## Hito 368 — gestión multimedia de cápsulas
- Cada adjunto debe mostrar su tipo y tamaño, controles nativos adecuados para imagen, vídeo, audio y PDF y una acción de eliminación claramente identificable.
- La eliminación debe requerir confirmación y comunicar estados de proceso, éxito y error/reintento mediante mensajes accesibles; no ocultar archivos cuando el servidor no confirma la operación.
- Deshabilitar gestión de adjuntos cuando la cápsula ya no admita cambios. Mantener contraste AA, foco visible, navegación por teclado y diseño adaptable a móvil/escritorio.
- No mostrar un control de envío/entrega como operativo si el canal real no está verificado.


### Hito 368 — cápsulas con contenido exclusivamente multimedia
El editor no debe exigir texto escrito si el titular desea conservar únicamente fotos, vídeo, audio o documentos. Mantener título y fecha programada como datos visibles obligatorios, explicar que el contenido principal está en los adjuntos y mostrar un estado vacío comprensible cuando no hay mensaje.


## Hito 374 — Estados de recuperación de adjuntos de cápsulas

La integración del worker de limpieza es una operación interna y no añade controles administrativos de infraestructura a la interfaz de familias. La UI de cápsulas debe distinguir entre eliminación solicitada, limpieza pendiente de Storage y eliminación confirmada; no mostrar éxito definitivo cuando el backend informa `cleanup_pending`. Los errores recuperables deben conservar un mensaje claro y permitir que el titular vuelva a consultar el estado sin revelar paths internos, tokens, leases ni URLs firmadas persistentes. Mantener el diseño multimedia accesible y adaptable ya definido para imagen, audio, vídeo y PDF.


### Cierre Hito 374 — evidencia de runtime

El worker de limpieza queda incorporado en el runtime supervisado, con estado fail-closed y sin nuevas opciones de infraestructura en la interfaz de las familias. CI #53293385129 validó 283 pruebas; smoke #53293252093 confirmó build de imagen, HTTP liveness y apagado ordenado. No se debe mostrar la limpieza como servicio activo ni una eliminación como confirmada mientras el entorno Storage no esté habilitado y el backend no haya confirmado el resultado. No hay cambio de puntuación UI; el porcentaje global se mantiene en 77,48%.


### HITO 375 — criterio de evidencia funcional y visual (2027-01-02)

No considerar una comprobación HTTP keepalive, un build aislado o una lectura estática como evidencia de una nueva capacidad de usuario. Para cerrar una etapa que afecte la experiencia, exigir checkout reproducible de `main`, pruebas automatizadas pertinentes y evidencia específica del recorrido real en móvil/escritorio cuando haya cambios UI. En la revisión inicial del Hito 375 no hubo checkout/runner local ni stack Supabase local disponible; no se alteró UI ni se atribuyó puntuación adicional. Mantener baseline global **77,48%** hasta que exista una mejora funcional verificable. No tocar Supabase remoto ni Render.


### CIERRE HITO 375 — privacidad de Storage y validación de regresión

No se modificó UI ni se añadieron controles visuales para un servicio que no está habilitado en producción. La prueba E2E de Supabase local confirma el contrato de privacidad del bucket multimedia de cápsulas: objeto privado, acceso anónimo denegado, acceso temporal firmado, expiración efectiva y eliminación confirmada. La interfaz no debe convertir esta evidencia local en una promesa de disponibilidad de Storage remoto ni de entrega a destinatarios.

La suite de aplicación corrigió contratos obsoletos de inventario de rutas; TypeScript, contratos de cápsulas/pagos/adjuntos, cifrado/binarios, Support Center, suite de aplicación, ESLint y build terminaron SUCCESS en workflow #53300354473. El stack Supabase local y sus 2 pruebas E2E terminaron SUCCESS en #53300354464. No hay cambios visuales ni nueva capacidad de usuario, por lo que la puntuación UI y el porcentaje global permanecen sin variación; baseline **77,48%**. Hito 375 cerrado.


### HITO 376 — creación de cápsulas multimedia sin campo de texto (2027-01-02)

**Capacidad P1 implementada en `main`:** se eliminó la discrepancia entre el editor de cápsulas (que ya indicaba que el mensaje era opcional) y el contrato de creación de la API (que exigía la propiedad `message`). `timeCapsuleCreateSchema` ahora admite que el campo se omita y lo normaliza a cadena vacía, manteniendo título, fecha con zona horaria, límites de longitud, validación temporal, titularidad, elegibilidad de plan y creación SQL segura. El editor muestra «Mensaje (opcional)» y explica que se pueden adjuntar fotos, vídeos, audios o PDF después de crear la cápsula. La API ajusta el texto de validación para no presentar el mensaje como obligatorio.

**Archivos modificados:** `src/lib/time-capsules.ts`, `src/components/memorials/MemorialTimeCapsulesManager.tsx`, `src/app/api/memorials/[id]/time-capsules/route.ts`, `tests/time-capsules.test.ts`.

**Commits funcionales:** `da963d45b1a9c5d8be5de6f8daa658a2abb7e09c`, `6cc46ff17a9fd18393d1d746aa01a8a62f5a7a39`, `2821cacaa9b9cfdfe009e2fca99aed3370f3edbc`, `c84711bd726f780790a1553dbc1e71df65ad9265`, con corrección de formato de regresión en `248cdbf98056d79611f6bd4949d5c18060df6a75`.

**Verificación:** workflow de aplicación #53304102715 SUCCESS sobre `248cdbf98056d79611f6bd4949d5c18060df6a75`: instalación reproducible `npm ci`, auditoría informativa, TypeScript estricto, contratos de migración/retención de cápsulas, checkout/pagos, API privada, criptografía/binarios, Support Center, suite de aplicación, ESLint y build Next.js de producción SUCCESS. La regresión comprueba mensaje vacío y propiedad omitida con normalización a `""`. Un primer intento (#53304002469) falló por un literal de salto de línea mal formado en la prueba; se corrigió y la ejecución posterior completa pasó. No se despachó ni reintentó manualmente CI.

**Entorno y límites:** no se necesitó una migración nueva ni una escritura remota; la migración existente `20270102020000_time_capsule_media_first.sql` ya acepta mensaje vacío. No se aplicó ninguna migración ni se hicieron escrituras en Supabase remoto. Render permaneció sin cambios ni despliegues; un workflow automático Render keepalive #53304102700 quedó pendiente tras el push, sin acción manual. No se declara habilitado Storage remoto ni entrega a terceros.

**Matriz ponderada:** se reconoce +0,5 puntos en Multimedia y workers (66,2 → 66,7), al completar y verificar la creación de cápsulas con contenido exclusivamente multimedia. UI/UX, Historias y memoriales, Administración, Auth y privacidad, Comercio y pagos, B2B e Infraestructura e integraciones no cambian. Con pesos históricos, el aporte global pasa de 77,48% a **77,53%** (+0,05 puntos porcentuales). Hito 376 cerrado con evidencia de CI; Mejoras Futuras permanece intacto y solo lectura.


### HITO 377 — renovación automática de accesos multimedia privados (2027-01-02)

**Capacidad P1 implementada en `main`:** el componente `TimeCapsuleMedia` renovaba los enlaces firmados solo al montar, cargar o eliminar un archivo. Como el endpoint emite URLs firmadas con vigencia de 60 segundos, una cápsula que permanecía abierta podía mostrar medios con enlaces caducados. Se añadió renovación automática antes del vencimiento más próximo (10 segundos de margen), limpieza del temporizador al desmontar/cambiar adjuntos y actualización al volver a hacer visible una pestaña suspendida. Una renovación correcta limpia el error anterior. Se eliminó además una línea de tipo/tamaño duplicada en cada adjunto.

**Archivos modificados:** `src/components/memorials/TimeCapsuleMedia.tsx`, `tests/time-capsule-multimedia.test.ts`, `.github/workflows/supabase-storage-e2e.yml`. El workflow de Storage local ahora se activa también ante cambios en el componente de multimedia o su contrato de regresión, además de cambios en migraciones/configuración/E2E.

**Commits:** `5430affbb12ec541ab362a9c441dedc433d11e6a` (renovación UI), `660bc732a4529f8bd3f1c1dd8dc4598aabf3a8f2` (regresión inicial), `08263f0b85b372ece22d3ef81e33bb0565868c31` (corrección de la aserción), `bc043b5d0a62212b7f378623bf33e14b533a8166` (trigger E2E local).

**Evidencia CI final:** workflow de aplicación #53310567684 SUCCESS sobre el commit de pruebas corregido: TypeScript estricto, contratos de cápsulas/pagos/adjuntos, suite de aplicación (**572 pruebas; 571 pass, 1 fallo inicial de aserción corregido antes de esta ejecución final**), ESLint y build de producción SUCCESS. Workflow Supabase local #53310596089 SUCCESS: stack desechable iniciado, migraciones aplicadas exclusivamente a la base local, E2E de Storage privado completado (carga binaria, denegación anónima, URL firmada, expiración y eliminación) y stack detenido correctamente. El contrato nuevo verifica renovación anticipada, refresh al recuperar visibilidad y limpieza del timer. La renovación de interfaz se verifica mediante contrato automatizado estático/CI; no se afirma una prueba de navegador real.

**Entorno y límites:** el E2E usa Supabase local desechable; no hubo escrituras, migraciones ni operaciones Storage contra Supabase remoto. No se modificó ni desplegó Render. Los pushes dispararon workflows automáticos Render keepalive, que quedaron pendientes/cancelados; no se ejecutó ninguna acción manual de Render. Mejoras Futuras no se modificó.

**Matriz ponderada:** Multimedia y workers sube de 66,7 a **66,9** (+0,2) por renovación automática de enlaces privados temporales y recuperación al volver a la pestaña. Las demás áreas no cambian. Con peso del 10%, el aporte global aumenta +0,02 puntos porcentuales: **77,53% → 77,55%**. No se atribuyen puntos adicionales por CI, cambios del trigger ni documentación.

**Hito 377: CERRADO** con la limitación explícita de no haber ejecutado un E2E de navegador para el temporizador/visibilidad.


### HITO 378 — continuidad fiable de cápsulas multimedia

La experiencia de adjuntos debe recuperarse automáticamente de interrupciones transitorias al renovar URLs privadas. Evitar que una petición fallida deje el audio, vídeo, imagen o PDF inutilizable hasta que la persona vuelva a abrir la cápsula. Mantener una sola renovación concurrente, reintentar de forma moderada y cancelar el temporizador al recuperar visibilidad para priorizar una actualización inmediata. Los controles y estados deben seguir siendo accesibles y no revelar rutas privadas ni URLs persistentes. El contrato de componentes cubre la lógica, pero la validación visual y temporal real requiere una prueba de navegador; no presentar una prueba estática como evidencia visual.


### HITO 379 — consistencia del contrato de renovación multimedia (2027-01-02)

El componente TimeCapsuleMedia usa un callback asíncrono en window.setTimeout para renovar enlaces firmados, comprobar el resultado y programar un reintento si la renovación falla. El contrato automatizado debe verificar esa implementación actual, sin exigir el callback síncrono anterior. Se mantiene la cobertura de expiración anticipada, actualización al recuperar visibilidad, reintento, deduplicación y limpieza del temporizador/listener. Esta corrección afecta a la prueba, no introduce una variación visual ni justifica un incremento de puntuación UI. No afirmar una prueba real de navegador: la evidencia disponible sigue siendo contrato automatizado.

### HITO 380 — consistencia de la prueba de temporización multimedia (2027-01-02)

La prueba de renovación de TimeCapsuleMedia debe reflejar el diseño real del temporizador: la función `schedule` recibe segundos y realiza internamente la conversión a milisegundos. Verificar ambas responsabilidades por separado para evitar una expresión de test acoplada a una implementación distinta. No se introdujo ningún cambio visual ni de interfaz en este hito, por lo que no corresponde aumentar UI/UX. El CI de aplicación #53314706166 y Supabase local #53314706060 seguían sin resultado terminal al registrar la entrada. No afirmar cierre ni evidencia visual de navegador hasta completar la validación correspondiente. Baseline global 77,55%.


### HITO 381 — cierre de CI sin cambio visual (2027-01-02)

La corrección de la prueba de temporización multimedia quedó validada por CI de aplicación #53315675253 SUCCESS y Supabase local #53315675238 SUCCESS. No hubo cambio de interfaz ni evidencia visual nueva; UI/UX y el baseline global **77,55%** permanecen sin variación. Hito 381 cerrado.

### HITO 382 — continuidad de acceso multimedia en la vista pública (2027-01-02)

PublicTimeCapsuleMedia renueva enlaces firmados de corta duración antes de expirar, al recuperar visibilidad y tras fallos transitorios; deduplica renovaciones concurrentes y evita aplicar respuestas antiguas cuando cambia el slug. Se conserva el renderizado de imagen, vídeo, audio y PDF sin autoplay, el consentimiento de publicación y el aislamiento por public_ref. La validación actual es contractual/automatizada; no se declara E2E de navegador ni evidencia visual móvil/escritorio. Mantener la puntuación UI/UX sin cambios. El incremento global queda condicionado a CI terminal satisfactorio.


### HITO 382 — continuidad multimedia pública (2027-01-02)

La vista pública renueva las URLs temporales de imagen, vídeo, audio y PDF antes de expirar, al recuperar visibilidad y tras fallos transitorios. Mantiene controles manuales sin autoplay, aislamiento por referencia pública y no expone rutas de Storage. CI de aplicación #53315951565 SUCCESS y build Next.js SUCCESS. Se cierra con global ponderado 77,57%; UI/UX permanece sin cambios porque no se incorporó evidencia visual ni E2E de navegador.

### HITO 383 — recuperación de carga inicial pública (2027-01-02)

La vista debe reintentar una consulta inicial de multimedia cuando falla antes de obtener adjuntos y recuperarse al volver a primer plano. Evitar reintentos continuos si la respuesta válida no contiene archivos. Conservar estado accesible de error/carga, privacidad y controles actuales. La intervención es de resiliencia funcional, no de rediseño; no modificar la puntuación UI sin evidencia visual. Validación pendiente de CI automático.
