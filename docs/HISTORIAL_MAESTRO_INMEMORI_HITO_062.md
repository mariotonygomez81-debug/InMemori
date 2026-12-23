# Historial Maestro InMemori — continuación append-only Hito 062

### Hito 062 — consulta cronológica del historial de decisiones de revisión MP4 — 21/12/2026

- Base verificada: rama `chore/reproducible-npm-lock`, HEAD `4bf255310be182f3df7fcd7851c50e7716ce7f46`; repositorio correcto `mariotonygomez81-debug/InMemori`. La discrepancia anterior provenía de consultar por error el repositorio EDUNEXA-public.
- PR #1: abierto, draft, sin fusionar; head coincide con el HEAD de trabajo.
- La migración 052 conserva eventos append-only en `render_storage_upload_review_events`, pero `list_render_storage_upload_reviews` devuelve el estado actual desde `render_storage_upload_intents`; no había RPC para consultar eventos por review_id. Defecto confirmado.
- Se agrega migración versionada 053 con RPC `list_render_storage_upload_review_events`: permiso superadmin global no revocado validado dentro de la RPC, orden cronológico descendente, cursor keyset por `(created_at,id)`, límite acotado, actor, acción, estados anterior/siguiente, reason_code, versión y snapshot de hashes/tamaños. No retorna `storage_path`, `origin_claim_token` ni identificadores privados innecesarios.
- Se agrega endpoint GET separado con revalidación superadmin en servidor, respuesta no-store y validación estricta de cursor/limit; la vista de historial queda montada en cada revisión del panel Superadministrador.
- La consulta solo lee eventos; no invoca Storage, no cambia referencias ni modifica objetos. La protección append-only preexistente de la tabla se conserva.
- Se agregan pruebas contractuales para autorización, keyset, campos de auditoría y exclusión de datos privados. La validación real PostgreSQL/concurrencia queda sujeta a CI automática; no se aplican migraciones remotas.
- Restricciones: sin escrituras/migraciones remotas Supabase, sin Storage real, sin Render/AutoDeploy, sin despliegue, sin merge y sin reintentos manuales de workflows.

### Siguiente etapa preparada — Hito 063
- Verificar CI automática de Hito 062; completar pruebas PostgreSQL de lectura histórica, autorización revocada, keyset bajo inserciones concurrentes e inmutabilidad; revisar accesibilidad y rendimiento de la vista.
- No aplicar migración 053 remotamente ni desplegar sin autorización expresa.

## ADDENDUM — DIRECTIVA DE PRIORIDAD DE INTERFAZ (2026-12-21)

Se incorporó al final de `docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md` la directiva **Construcción de interfaz gráfica y funcionalidad**. Desde este punto se priorizan las pantallas, navegación, componentes responsive y recorridos web funcionales ya especificados; las auditorías exhaustivas y validaciones repetitivas se limitan a lo estrictamente necesario durante la construcción y se amplían después mediante pruebas iterativas. Se mantienen sin cambios las restricciones de seguridad crítica, privacidad, autorizaciones y prohibición de operaciones remotas no autorizadas. La regla de desempate favorece construir la interfaz y su comportamiento real por encima de auditorías no bloqueantes.

Este addendum registra la incorporación documental; no afirma que se haya construido o probado ninguna pantalla nueva en este cambio.


## Hito 063 — espacio personal web responsive

Se priorizó y reconstruyó `src/app/dashboard/page.tsx` como la primera pantalla autenticada de alto valor: navegación lateral para escritorio y horizontal para móvil, resumen con datos reales, órdenes, creación de borrador, lista de homenajes y cuenta. Se conservaron las consultas y controles de autenticación, permisos, pago verificado y componentes existentes. Se agregó `tests/dashboard-workspace.test.ts` y se incluyó en `test:preview`. Los workflows automáticos se dispararon por el push y estaban queued en la primera consulta; falta confirmar su resultado. Sin escrituras remotas, migraciones, Storage, Render, deploy ni merge.


### Hito 064 — espacio de edición del homenaje y vista rápida — 21/12/2026

- **Recorrido priorizado:** edición del borrador privado desde `/dashboard/memorials/[id]`, núcleo del trabajo de la familia antes de compartir una vista previa.
- **Interfaz implementada:** editor reorganizado en secciones de identidad, historia, ubicación y fotografías; diseño mobile-first con tarjetas, jerarquía visual InMemori y acciones de guardado persistentes en móvil. En escritorio se incorpora una vista rápida lateral que refleja en vivo nombre, categoría, fechas, epitafio e historia mientras se edita.
- **Comportamiento funcional:** la vista rápida enlaza a la vista previa privada real; se mantienen el PATCH existente, la carga de fotos existente, el gestor de render existente y las restricciones de borrador privado. Se agregan validaciones inmediatas de orden cronológico y de coordenadas GPS completas, que bloquean el guardado hasta corregirse. No se alteran contratos de API, tablas, Storage ni permisos.
- **Prueba focalizada:** se amplía `tests/memorial-wizard.test.ts` para cubrir secciones, vista rápida, navegación a preview, guardado/carga, diseño responsive y bloqueos de fecha/GPS. La prueba queda dentro de `test:preview` ya existente.
- **CI del Hito 063:** los cinco workflows push consultados finalizaron completed/success: audio SQL (#50858374558), validación audio (#50858374375), generación lockfile (#50858374702), contrato npm/Docker (#50858374355) y pruebas mezcla audio (#50858374378). Sus jobs y pasos figuran completados con éxito. Esta CI valida sus respectivos contratos; no constituye por sí sola una ejecución de la nueva prueba del editor.
- **Validación del Hito 064:** los cambios de interfaz y prueba quedaron versionados. La nueva prueba debe ser confirmada por los workflows automáticos disparados por los commits; no se ejecutó ni reintentó CI manualmente. No se declara aún la prueba como aprobada.
- **Límites:** sin migraciones/escrituras Supabase remotas, sin llamadas a Storage real, sin Render/AutoDeploy, sin despliegue, sin merge, sin secretos ni servicios pagos.


- **Ajuste de integración del Hito 064:** al revisar el contenido versionado del componente se detectó un cierre JSX duplicado introducido en la primera edición. Se corrigió inmediatamente en un commit separado antes de dar por cerrado el hito. La CI automática del nuevo estado debe confirmar TypeScript y la prueba focalizada; no se ejecutó manualmente.


### Hito 065 — revisión privada del homenaje antes de compartir — 21/12/2026

- **Recorrido priorizado:** vista previa privada `/dashboard/memorials/[id]/preview`, punto de control familiar antes de cualquier futura publicación.
- **Interfaz construida:** cabecera InMemori persistente con retorno al dashboard y edición; etiqueta inequívoca de borrador privado; composición de homenaje adaptable a móvil/escritorio; panel lateral de revisión en escritorio y acceso fijo al editor en móvil.
- **Revisión funcional derivada de datos existentes:** indicador accesible de apartados con contenido y lista para identidad/fechas, historia/dedicatoria y galería. Los estados se calculan con los datos realmente consultados; no se inventa un estado de publicación ni se interpreta la lista como requisito de backend.
- **Privacidad conservada:** la consulta sigue limitada al usuario autenticado y a registros `is_preview_draft=true`, `is_public=false`; las fotografías solo se muestran tras estado `ready` y URLs firmadas. No se añadió endpoint, mutación, acción de publicar ni cambio de permiso.
- **Prueba focalizada:** se amplió `tests/memorial-wizard.test.ts` para comprobar el panel de revisión, accesibilidad, navegación mobile-first, filtros de privacidad y ausencia de acciones de publicación. Ya forma parte del script de pruebas existente.
- **CI Hito 064:** al consultar los workflows de push del commit de corrección del editor, `Prepare reproducible npm lockfile` (#50859156889) y `Reproducible npm and Dockerfile contract` (#50859156809) figuraban completed/success. No se reintentaron. La consulta correspondió al push de ese commit y no se atribuye a esos workflows una cobertura funcional específica del test del editor.
- **Validación Hito 065:** código y prueba quedaron versionados; la CI automática posterior debe confirmar el nuevo estado. No se ejecutó ni reintentó workflow manualmente ni se declara aún el test aprobado.
- **Corrección de integración:** se detectó y corrigió en un commit separado un cierre JSX duplicado introducido al reemplazar el layout de la vista previa; la validación automática debe confirmar compilación.
- **Límites:** sin migraciones/escrituras Supabase remotas, sin Storage real, sin Render/AutoDeploy, sin despliegue, sin merge, sin secretos ni servicios pagos.


### Hito 066 — confirmación de publicación vinculada al contrato vigente y UI mobile-first — 21/12/2026

- CI Hito 065 consultada sin reintentos: `50859538006` Reproducible npm and Dockerfile contract y `50859538254` Prepare reproducible npm lockfile finalizaron `completed/success`.
- Defecto funcional demostrado: el GET del endpoint entrega `PUBLICATION_CONSENT_VERSION` como `consentVersion`, pero el panel enviaba una cadena literal duplicada. El POST valida la versión recibida; una rotación del contrato podía desincronizar el cliente. Ahora el panel envía `state.consentVersion` devuelta por el servidor.
- UI mobile-first: se explicita que el borrador sigue privado hasta confirmar; los datos opcionales se agrupan en un `fieldset` accesible, el recuento de fotos seleccionadas queda visible, el CTA ocupa el ancho en móvil y el estado de operación se anuncia mediante `role=status` y `aria-live`. Se aclara el comportamiento ante errores y se mantiene la confirmación explícita del resumen antes del POST.
- Circuito real preservado: GET/POST/DELETE existentes; backend conserva sesión, titularidad, borrador privado, pago/plan, consentimiento versionado, disponibilidad de campos, pertenencia/estado de fotos, reserva transaccional y RPC. No se simula publicación ni éxito.
- Pruebas focalizadas añadidas en `tests/memorial-publication.test.ts`: sincronización GET/POST de la versión, ausencia del literal duplicado, recuento, accesibilidad y responsive.
- Sin migraciones/escrituras Supabase remotas, Storage real, Render/AutoDeploy, despliegue, merge ni workflows manuales. Los commits pueden activar CI automática.


### Hito 067 — confirmación verificable del retiro y limpieza diferida — 21/12/2026

- CI del Hito 066 consultada sin reintentos: `50860217639` Prepare reproducible npm lockfile y `50860217699` Reproducible npm and Dockerfile contract finalizaron `completed/success`. Jobs `generate-lockfile` y `npm-lockfile-contract`; todos sus pasos finalizaron success. Logs revisados: lockfile v3 válido, resolución `npm ci` sin instalar ni ejecutar scripts; advertencias deprecación Node/actions no bloqueantes.
- Defecto funcional demostrado en DELETE: `unpublish_memorial_secure` revoca inmediatamente el perfil y devuelve `cleanupPending`; el borrado físico de copias públicas corresponde al worker de lease y puede continuar en segundo plano. El panel ignoraba `cleanupPending` y el diálogo afirmaba que las copias se eliminarían sin explicar la asincronía.
- Corrección UI: el diálogo diferencia revocación inmediata de limpieza diferida. El cliente valida la confirmación estructurada (`unpublished === true` y `cleanupPending` booleano), comunica si quedan copias públicas pendientes y mantiene los originales privados. La confirmación se anuncia como estado accesible; si la relectura posterior falla, se informa que la revocación fue confirmada pero falta verificar el estado actualizado, sin fingir que el refresh terminó.
- Pruebas focalizadas en `tests/memorial-publication.test.ts` verifican contrato DELETE, validación de respuesta, mensaje de limpieza asincrónica y tratamiento de error de relectura.
- Seguridad preservada: no cambia endpoint ni RPC, autorización por sesión/titularidad, revocación server-side inmediata ni worker de limpieza. Sin migraciones/escrituras Supabase remotas, Storage real, Render/AutoDeploy, deploy, merge ni workflows manuales.

- **Ajuste de presentación:** el error de relectura con `state=null` ya se presenta en el bloque de recuperación superior; se evita duplicarlo al pie. Con estado cargado, los errores de operación siguen anunciándose junto al panel.


### Hito 068 — validación de confirmación estructurada al publicar — 21/12/2026

- CI Hito 067 consultada en detalle, sin reintentos: `50860653082` Prepare reproducible npm lockfile (`generate-lockfile`) y `50860653072` Reproducible npm and Dockerfile contract (`npm-lockfile-contract`) completaron success. Todos los pasos de ambos jobs fueron success. Logs revisados: lockfile generado/validado y artefacto publicado; contrato npm/Docker verificado y `npm ci` resolvió 462 paquetes. Advertencias deprecación Node 20/actions y módulos no bloquearon la ejecución.
- Defecto funcional demostrado: el cliente POST de publicación trataba cualquier respuesta HTTP 2xx como suficiente para pasar a relectura, sin validar el cuerpo de confirmación que el endpoint sí define (`published: true`, `url: /m/...`). Un proxy/intermediario o respuesta 2xx malformada podía provocar una transición de UI sin confirmación de contrato; además el parseo tipado implícitamente permitía acceder a `result.error` sin validar JSON desconocido.
- Corrección: respuesta POST ahora se trata como `unknown`, se valida de forma explícita el error del servidor y exige `published === true` y URL relativa `/m/` antes de anunciar confirmación y reconsultar estado. Mensaje distingue confirmación del servidor de la relectura posterior. No se presenta éxito si el cuerpo no satisface el contrato.
- Prueba focalizada añadida en `tests/memorial-publication.test.ts` para la confirmación estructurada, URL pública relativa y ausencia del antiguo acceso sin validación.
- La retirada mantiene su validación previa `unpublished`/`cleanupPending`; no se alteran endpoints, RPC, autorización, titularidad, consentimiento, privacidad ni worker de limpieza.
- Sin migraciones/escrituras remotas Supabase, Storage real, Render/AutoDeploy, deploy, merge ni workflows manuales. Los commits pueden activar CI automática.

### Hito 069 — cierre del estado de publicación tras la relectura — 21/12/2026

- CI del Hito 068 consultada sin reintentos: 50860973258 Prepare reproducible npm lockfile y 50860973197 Reproducible npm and Dockerfile contract finalizaron completed/success. Jobs generate-lockfile y npm-lockfile-contract; todos los pasos completados correctamente. Logs revisados: lockfile v3 válido, artefacto publicado, contrato npm/Docker validado y resolución de npm ci de 462 paquetes sin instalación ni ejecución de scripts. Advertencias deprecación Node/actions no bloquearon la ejecución.
- Defecto funcional demostrado en el recorrido POST: después de recibir la confirmación estructurada, el panel mostraba «Actualizando el estado…» y ejecutaba refresh, pero nunca resolvía ni retiraba ese aviso cuando la lectura terminaba. La familia podía quedarse con un mensaje de operación en curso aunque la interfaz ya mostrara el perfil publicado; además no se distinguía una relectura que aún devolviera estado privado.
- Corrección: refresh devuelve el estado validado recibido o null si falla. La publicación cierra el aviso según el resultado real: perfil público confirmado por GET, lectura aún privada que requiere volver a verificar antes de compartir, o confirmación POST con relectura pendiente. No se presenta el perfil como público basándose solo en el POST.
- Pruebas focalizadas: se corrigen dos expectativas de texto obsoletas en tests/memorial-publication.test.ts para que coincidan con los mensajes actuales de error de relectura; se agrega un contrato que comprueba los tres desenlaces de la notificación y la eliminación del mensaje permanente «Actualizando».
- No se cambian endpoint, RPC, autorización, titularidad, consentimiento, privacidad, limpieza de Storage ni contratos de datos. Sin migraciones/escrituras remotas Supabase, Storage real, Render/AutoDeploy, deploy, merge ni workflows manuales. El commit puede activar CI automática; los workflows de npm no equivalen a ejecutar la prueba focalizada.
### Hito 069 — ajuste de consistencia de pruebas

- La revisión final del diff detectó una tercera expectativa contractual que aún exigía el texto transitorio eliminado, además de expresiones regulares con escape innecesario en la nueva prueba. Se alineó la expectativa existente con el mensaje terminal de confirmación y se simplificó la nueva prueba a comparaciones literales; no se modifica la lógica funcional.

### Hito 069 — cierre de la expectativa heredada

- Se eliminó la última aserción que todavía esperaba el aviso transitorio anterior; la prueba ahora exige el mensaje terminal que corresponde a la lectura GET confirmada. Esta comprobación de consistencia se hizo al inspeccionar el archivo completo, sin ejecutar workflows manuales.


### Hito 070 — verificación del retiro mediante la relectura — 21/12/2026

- CI del Hito 069 consultada sin iniciar ni reintentar workflows: run 50862318845 (generate-lockfile) y run 50862318623 (npm-lockfile-contract), ambos completed/success. Todos los pasos de los dos jobs terminaron correctamente. Logs revisados: lockfile v3 validado, artefacto generado, contrato npm/Docker correcto y resolución de npm ci de 462 paquetes; advertencias de deprecación Node/actions no bloqueantes.
- Defecto funcional demostrado: en DELETE, el panel validaba la confirmación del servidor y mostraba inmediatamente «Retiro confirmado», pero ignoraba el estado devuelto por el GET posterior. Si la relectura aún devolvía published=true o fallaba, la notificación podía afirmar que el perfil ya no era público sin evidencia de la lectura actual.
- Corrección: el aviso final de retiro ahora depende del resultado validado de refresh. Si GET devuelve published=false, confirma estado privado e informa por separado la limpieza de fotos pendiente; si devuelve published=true, advierte que el perfil aún aparece público y que no debe compartirse; si GET falla, comunica que la revocación fue confirmada por el servidor pero falta verificar disponibilidad pública. No se atribuye al GET un resultado que no devolvió.
- Prueba focalizada añadida en tests/memorial-publication.test.ts para los tres desenlaces y para impedir el mensaje de privacidad incondicional previo a la relectura.
- Sin cambios en endpoints, RPC, autorización, titularidad, consentimiento, datos de publicación, worker de limpieza o Storage. Sin migraciones/escrituras remotas Supabase, Render/AutoDeploy, deploy, merge ni workflows manuales. El push puede disparar workflows automáticos; los workflows npm no prueban por sí solos este test.

### Hito 071 — reinicio coherente de la revisión de publicación — 21/12/2026

- CI del Hito 070 consultada sin iniciar ni reintentar workflows: run 50864601946 (npm-lockfile-contract) y run 50864601924 (generate-lockfile), ambos completed/success. Los jobs y todos sus pasos finalizaron success. Logs revisados: contrato npm/Docker correcto, resolución de npm ci de 462 paquetes, lockfile v3 generado y validado; advertencias de deprecación Node/actions no bloqueantes.
- Defecto funcional demostrado en la UI: refresh() borraba el estado y el error previos, pero mantenía el aviso de operación, las fotos seleccionadas y el consentimiento de la revisión anterior. Una nueva lectura podía fallar o traer una galería distinta y dejar visibles avisos/selecciones obsoletos, con posibilidad de enviar IDs que ya no pertenecen a la revisión mostrada.
- Corrección: al comenzar cada nueva revisión se limpia el aviso, se vacían las fotos seleccionadas, se revoca el consentimiento local anterior y se reinician los indicadores opcionales antes del GET. La familia debe revisar nuevamente los datos y otorgar consentimiento explícito para la revisión vigente. No se modifica el contrato de API, RPC, autorización, titularidad ni persistencia.
- Prueba focalizada añadida en tests/memorial-publication.test.ts: comprueba que todos los estados de revisión se reinicien antes de iniciar el GET.
- La CI del Hito 070 valida lockfile/contrato npm-Docker y resolución de dependencias; no ejecuta esta prueba funcional. La nueva prueba queda pendiente de ejecución por un workflow que realmente ejecute la suite.
- Sin migraciones ni escrituras remotas Supabase, sin Storage real, Render/AutoDeploy, deploy, merge ni workflows manuales. El push del commit puede disparar CI automática.

### Hito 072 — protección frente a respuestas GET fuera de orden — 21/12/2026

- CI automática del Hito 071 consultada sin iniciar ni reintentar: run 50865202692 (Reproducible npm and Dockerfile contract) y run 50865202438 (Prepare reproducible npm lockfile), ambos completed/success. Se revisaron jobs, todos los pasos y logs. npm-lockfile-contract y generate-lockfile success; resolución npm ci de 462 paquetes; read-only-inventory ejecutó 10 pruebas y finalizó success. Advertencias Node/actions de deprecación no bloqueantes.
- Defecto funcional demostrado por el patrón de llamadas: dos GET de revisión pueden solaparse (por ejemplo, reintento manual durante la lectura inicial o refrescos sucesivos); una respuesta lenta anterior podía llegar después y sobrescribir el resultado de la consulta más reciente, incluyendo error/estado/loading.
- Corrección UI: contador monotónico de solicitudes con useRef. Solo la revisión más reciente puede aplicar estado, error o finalizar loading; respuestas anteriores se descartan sin alterar la pantalla.
- Prueba focalizada añadida en tests/memorial-publication.test.ts para comprobar la guarda de identidad de solicitud antes de actualizar estado/error y loading.
- Los workflows consultados del Hito 071 no ejecutan la suite de publicación. La prueba nueva requiere confirmación de un job que ejecute esa suite; no se afirma ejecución funcional en esta etapa.
- Sin cambios de API/RPC, autorización, datos ni Storage. Sin migraciones/escrituras remotas Supabase, Render/AutoDeploy, deploy, merge ni workflows manuales. El push puede disparar CI automática.


### Hito 073 — aislamiento de operaciones entre homenajes y reparación de CI funcional — 21/12/2026

- CI del Hito 072 consultada sin iniciar ni reintentar workflows. Los workflows push de lockfile/npm finalizaron success; adicionalmente se inspeccionaron los 6 checks del evento pull_request, incluidos jobs, pasos y logs.
- Confirmación específica solicitada: `app-checks` ejecutó `npm run test:preview`. El subtest `only the latest overlapping publication review can update visible state` figura `ok 83`; la prueba focalizada de GET fuera de orden sí se ejecutó y pasó. El job global informó 233 pass / 5 fail.
- Fallos investigados: tres expectativas en `tests/memorial-publication.test.ts` aún buscaban mensajes anteriores; una expectativa en `tests/dashboard-workspace.test.ts` asumía atributos JSX estáticos cuando la navegación se genera desde un array; y `tests/memorial-wizard.test.ts` buscaba una apertura exacta de formulario que ahora tiene atributos adicionales. Se actualizan las expectativas al contrato/código vigente, sin cambiar el comportamiento correcto del dashboard.
- Defecto UI adicional demostrado: el formulario de edición de homenaje no agrupaba los campos editables bajo un `fieldset disabled={busy}`, por lo que durante un PATCH en curso el usuario podía seguir modificando valores que ya no correspondían al payload enviado. Se encapsulan los campos con un fieldset deshabilitado durante el guardado; el CTA conserva su bloqueo explícito.
- Defecto del circuito de publicación: las respuestas POST/DELETE podían llegar después de que el panel cambiara a otro homenaje; al no identificar el contexto de montaje, la respuesta anterior podía publicar avisos/errores o liberar el indicador busy en la pantalla del homenaje nuevo. Se añade un token de contexto invalidado al cambiar/desmontar el panel; publish/withdraw solo actualizan UI y busy si siguen perteneciendo al contexto activo. El refresh también invalida lecturas al desmontar/cambiar de contexto.
- Pruebas focalizadas: expectativas de CI alineadas; nuevo contrato para impedir que respuestas de publicación/retiro de un homenaje anterior alteren el panel actual. Se conserva la prueba focalizada GET fuera de orden y se verifica su ejecución en CI previa.
- Sin cambios de API/RPC, autorización, titularidad, consentimiento, datos ni Storage. Sin migraciones/escrituras remotas Supabase, Render/AutoDeploy, despliegue, merge ni workflows manuales. El push puede activar CI automática.


- **Cierre de validación automática del Hito 073:** commit funcional `f55d55dd44869a8825afdf91f258f5cb78c1ab12`. Los 8 workflows automáticos asociados al push/pull_request finalizaron `completed/success`: `50868747224` generate-lockfile, `50868747277` npm-lockfile-contract, `50868750845` migration-chain, `50868751232` memorial-audio-validation, `50868751026` app-checks, `50868750902` read-only-inventory, `50868750829` docker-runtime-contract y `50868751062` render-queue-tests. Jobs, pasos y logs revisados.
- **Prueba funcional solicitada:** el job `app-checks` ejecutó `npm run test:preview`; resultado final `239/239` pass, `0` fail. En sus logs figura `ok 83 - only the latest overlapping publication review can update visible state`, por lo que se confirma la ejecución y aprobación de la prueba GET fuera de orden. TypeScript strict check y ESLint también finalizaron success.
- Los tests focalizados actualizados y la protección de contexto de publicación/retiro quedaron incluidos en el commit funcional. La migración-chain y las pruebas PostgreSQL se ejecutaron únicamente sobre bases/contendedores desechables de CI; no se aplicó ninguna migración ni escritura a Supabase remoto.


- **Ajuste de cierre del Hito 073:** la revisión posterior del cambio de contexto detectó que, aunque la respuesta antigua ya no podía liberar `busy` en el panel nuevo, el nuevo contexto debía reiniciar explícitamente ese indicador para no heredar un estado ocupado. El efecto de cambio/desmontaje ahora libera `busy` al entrar en el nuevo contexto antes del GET; se agrega prueba focalizada para el orden de reinicio e invalidación. Este ajuste evita tanto la contaminación de respuestas antiguas como un bloqueo visual persistente.


### Hito 074 — aislamiento síncrono de revisión al cambiar de homenaje — 21/12/2026

- Verificación inicial: HEAD `c854971fa17616fcc40d053aab12f11a27bc0206` coincide con `chore/reproducible-npm-lock`; `main` = `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft y sin merge. Comparación: 786 adelante / 2 detrás.
- CI del Hito 073 consultada sin iniciar ni reintentar: 8 workflows completados success, con jobs, pasos y logs revisados. `app-checks` ejecutó 240/240 pruebas, incluidas las pruebas de GET fuera de orden (ok 83), aislamiento POST/DELETE (ok 84) y reinicio de busy al cambiar contexto (ok 85). TypeScript strict y ESLint success.
- Defecto funcional demostrado por el ciclo de render: al cambiar `memorialId`, el componente conserva los estados React del homenaje anterior durante el render previo a que `useEffect` inicie el GET siguiente. Eso podía mostrar temporalmente datos, URL pública, fotografías, avisos o errores del homenaje anterior.
- Corrección: se etiqueta el estado de revisión con el `memorialId` al que pertenece y se deriva el estado visible sincrónicamente en cada render. Si el identificador de revisión no coincide con la ruta actual, la UI muestra el estado de carga y oculta estado, datos, avisos y errores anteriores antes de que corra el efecto. La lectura nueva sigue limpiando y reemplazando los datos al comenzar.
- Prueba focalizada: `isCurrentPublicationReview` verifica coincidencia exacta de identificadores; contrato de componente comprueba que la UI deriva `visibleState`, `visibleLoading`, `visibleNotice` y `visibleError` del contexto actual, sin renderizar datos antiguos.
- No se modifican endpoints, autorización, consentimiento, Storage, RPC ni datos. Sin escrituras remotas Supabase, migraciones, Render, despliegue, merge ni workflows manuales. El commit/push activa únicamente CI automática según las reglas del repositorio.


- **Corrección de expectativa de CI:** el primer `app-checks` del Hito 074 completó TypeScript strict y detectó una única expectativa antigua del test de reintento que buscaba `: !state ?`. El render ahora usa correctamente `: !visibleState ?` para ocultar el estado de otro homenaje antes del efecto. Se actualiza solo la expectativa; la prueba nueva de aislamiento se mantiene. La CI se vuelve a verificar sobre el commit siguiente.

### Hito 075 — reconciliación tras respuestas ambiguas de publicación y retiro — 21/12/2026

- Se verificó HEAD c75e962631d3c213d665ce37176b70c306dcacd1 en chore/reproducible-npm-lock; PR #1 permanece abierto, Draft y sin merge. main está 2 commits por delante y la rama 788 por delante. No se rebasó ni se alteró main.
- CI del Hito 074 consultada sin iniciar/reintentar: 8 workflows completed/success. Jobs y todos sus pasos revisados. app-checks ejecutó 241/241 pruebas, TypeScript strict y ESLint success; logs revisados. ESLint registró tres warnings de <img> y una advertencia de deprecación de Node/actions, sin errores. Los workflows PostgreSQL usaron contenedores desechables; el contrato Docker fue estático, no ejecución de contenedor.
- Defecto funcional demostrado por inspección del flujo POST/DELETE: si la mutación se completa en servidor pero la respuesta se pierde o no se puede interpretar por un fallo de red, el catch solo mostraba error y conservaba la última revisión visible. El usuario podía creer que la operación no se había aplicado y repetirla sin conocer el estado real.
- Corrección: después de un error de POST o DELETE, el panel realiza un GET de reconciliación dentro del mismo contexto de homenaje. Si GET confirma published=true tras publicar o published=false tras retirar, presenta un aviso de recuperación basado en la lectura autoritativa. Si el estado no confirma el resultado, conserva el error; si GET también falla, indica expresamente que el estado sigue sin verificar y recomienda reintentar la lectura antes de volver a operar. Las respuestas de otro contexto siguen descartadas.
- Se agregó publicationRecoveryNotice como helper puro y una prueba focalizada para los dos estados confirmatorios, los estados contrarios y la ausencia de lectura. Se añadieron aserciones de integración de fuente para comprobar que ambos catch ejecutan GET de reconciliación, respetan el token de contexto y no presentan éxito sin estado confirmado.
- Alcance de validación: el repositorio no incluye React Testing Library, jsdom ni un harness de interacción de componentes. Por eso esta prueba nueva cubre la decisión de reconciliación y la integración estructural de los handlers; no se declara todavía una simulación de clics ni una prueba end-to-end real del componente. La suite de CI del Hito 074 tampoco cubría esta corrección, que queda pendiente de CI automática sobre el nuevo commit.
- Sin cambios en endpoints, RPC, migraciones ni datos; sin escrituras remotas Supabase/Storage, Render, AutoDeploy, despliegue, merge ni workflows manuales. El push puede activar CI automática.


- **Corrección de aserciones del Hito 075:** al releer el archivo de prueba desde el commit, se detectó que dos regex de integración habían quedado sobreescapadas. Se ajustan a la sintaxis de regex literal correcta para buscar `refresh()` y el token de contexto; no cambia el comportamiento de la aplicación. Esta corrección se registra append-only y queda pendiente de CI automática.


### Hito 076 — navegación Continuar entre etapas del asistente de homenaje — 21/12/2026

- Se retoma desde HEAD e52871b28f794a12ec2670a4df9a54885f0739cf en chore/reproducible-npm-lock, sin alterar main ni el PR #1.
- Se leyó el Prompt Maestro V6, ambos Historiales Maestros y el Prompt de Mejoras Futuras antes de modificar el producto.
- Se prioriza construcción de interfaz y funcionalidad, de acuerdo con la instrucción vigente del usuario.
- En el asistente de creación de homenaje se incorporó navegación visible **Continuar** al finalizar las etapas de identidad, biografía, galería, video (cuando el plan lo incluye), publicación, árbol familiar, condolencias y cápsulas del tiempo (solo Legado). Cada control navega al siguiente ancla existente; los pasos opcionales se omiten según el plan.
- El último paso ofrece **Finalizar y volver a mi espacio**. La navegación no guarda por sí sola, no publica, no cambia privacidad, no inicia render ni otorga consentimientos. Las acciones de cada etapa mantienen sus controles explícitos.
- La etapa de identidad muestra Continuar después de que el servidor devuelve y la página recupera el memorial guardado. La biografía queda identificada como Paso 2 y la galería como Paso 3.
- Se actualiza el Prompt Maestro con la regla de navegación. Este registro es append-only.
- Alcance: interfaz del asistente post-pago. No se afirma que todas las pantallas de InMemori ya estén completas. No se ejecutan despliegues, migraciones, escrituras remotas Supabase ni cambios de Render/AutoDeploy. No se inicia ni reintenta CI manualmente; el push puede activar CI automática.


### Hito 077 — continuidad del recorrido de la experiencia pública — 21/12/2026

- Antes de continuar se leyeron íntegramente el Prompt Maestro V6, el Historial Maestro principal, el historial de continuación Hito 062 y el Prompt Maestro de Mejoras Futuras. Se confirmó HEAD 2d73768f7a19348e0fc492800b6387c2be903de8.
- Se priorizó la construcción visible del producto y su navegación funcional, no una auditoría general.
- En src/components/marketing/ModernLandingShell.tsx se incorporó un componente reutilizable de continuidad con botón visible, foco de teclado y acción real de navegación.
- Las cinco secciones de la experiencia pública terminan ahora con un botón de continuidad: Inicio → Crear homenaje → Cómo funciona → Planes → Aliados → Comenzar mi homenaje (regresa al inicio de creación). Los botones solo navegan entre secciones; no generan borradores, pagos, registros ni cambios de privacidad.
- Se conserva el formulario real FreePreviewForm y los enlaces de checkout existentes. No se reemplazaron acciones de negocio por navegación decorativa.
- Se incorporó al Prompt Maestro una corrección explícita del modelo de cuentas: solo Usuario y Administrador de la plataforma; aliados B2B no son roles. Las referencias anteriores a Superadministrador/Partner quedan identificadas como antecedentes históricos y no como modelo vigente.
- Alcance de esta etapa: interfaz y navegación de la experiencia pública. No se declara terminada la totalidad del sitio ni la plataforma. No se ejecutaron migraciones, escrituras remotas Supabase/Storage, despliegues, merge ni cambios de Render/AutoDeploy. No se iniciaron ni reintentaron workflows manuales; el push puede activar CI automática.


### Hito 078 — experiencia unificada de inicio de sesión, registro y recuperación — 21/12/2026

- Se verificó la rama chore/reproducible-npm-lock en HEAD 1d17f37f2df85fe75fbfcd97f634cedf035da710; PR #1 continúa abierto, Draft y sin merge. La rama estaba 794 commits por delante y 2 por detrás de main. No se modificó main.
- Se revisaron las especificaciones de acceso del Hito 049, la directiva de prioridad de interfaz, el modelo vigente de cuentas y los recorridos existentes de Supabase Auth, callback, recuperación y claim de vista previa antes de construir.
- Se incorporó `src/components/auth/AuthExperienceShell.tsx`, una composición visual reutilizable para login, registro, solicitud de recuperación y nueva contraseña. Incluye marca InMemori, panel editorial oscuro en escritorio, versión compacta mobile-first, identidad tipográfica/paleta oficial y enlaces accesibles para volver al sitio.
- Las cuatro rutas usan el mismo shell. `AuthForm` conserva Supabase signInWithPassword/signUp, redirecciones internas validadas, confirmación de correo y vinculación/reintento de vistas previas. `PasswordRecoveryForm` conserva resetPasswordForEmail y updateUser, el mensaje neutral que no revela existencia de cuenta y la ruta segura de callback.
- Se agregaron controles mostrar/ocultar contraseña con nombres accesibles y estados pressed en acceso/registro y actualización. Se reemplazaron errores crudos del proveedor de autenticación por mensajes en español claros y acotados.
- El registro público no presenta selector de rol ni permite enviar un rol administrativo: el usuario se crea como Usuario por el trigger vigente; el Administrador de la plataforma requiere concesión interna. No se añadió ni expuso una cuenta Superadministrador o Partner. Los niveles administrativos heredados en migraciones no se modificaron en este hito y quedan como deuda de alineación de backend, sin presentarlos como tipos de cuenta.
- Se corrigió el efecto de la aclaración del usuario sobre el botón Continuar: se retiró de la landing el componente de continuidad de navegación agregado erróneamente en Hito 077. El botón Continuar queda reservado para el cierre de cada hito de construcción en ChatGPT; no se añade por esa regla a secciones de la interfaz del producto.
- Se agregó `tests/auth-experience.test.ts` y se incorporó a `test:preview` para cubrir el uso del shell por las cuatro rutas, la ausencia de autoasignación administrativa y los controles de visibilidad/continuidad de autenticación, además de evitar que vuelva el botón conversacional a la landing. Son contratos de fuente; no equivalen a pruebas de clic/render en navegador.
- Sin migraciones, escrituras remotas Supabase/Storage, despliegue, merge, cambios Render/AutoDeploy ni workflows manuales. No se afirma ejecución local de build/tests en esta etapa; el push puede activar CI automática.


### Hito 079 — unificación del modelo de cuentas y relaciones B2B — 21/12/2026

- Base de continuidad: HEAD 9dd5d193722eb25d3f5701e20388edd01229f08b en chore/reproducible-npm-lock; se conserva el commit documental de aclaración del Prompt de Mejoras Futuras que siguió al Hito 078. PR #1 permanece abierto, Draft y sin merge; main no se modifica.
- Se leyeron íntegramente el Prompt Maestro V6 y ambos Historiales Maestros antes de iniciar el trabajo. El Prompt Maestro de Mejoras Futuras se mantiene fuera de ejecución; este hito no implementa ninguna propuesta FUT.
- Se verificó el modelo histórico: profiles.role admitía user, admin y partner; admin_access_grants.access_level admitía admin y superadmin; middleware, funciones SQL/RLS, APIs y AdminConsole diferenciaban el tipo de administrador global.
- Se agregó migración aditiva 054_unified_account_types_and_partner_relationships.sql. Crea partner_accounts como relación B2B independiente con código, comisión y estado activo; migra las relaciones Partner existentes (incluyendo código de legado cuando faltaba), convierte el antiguo profiles.role='partner' a user y restringe el tipo de cuenta a user|admin.
- La migración convierte los grants administrativos históricos superadmin a admin conservando scope='global', restringe access_level a admin, conserva operations|global, actualiza las funciones SQL que autorizaban operaciones globales, elimina is_superadmin() y reemplaza el bootstrap y las RPC de concesión/revocación. Las facultades globales se mantienen por alcance, no por un tercer tipo de cuenta.
- Middleware, contexto administrativo, AdminConsole, APIs de directorio/permisos/auditoría y revisión MP4 pasan a validar admin más alcance. Solo admin/global administra permisos, directorio, auditoría y revisión MP4; admin/operations conserva su panel operativo y las operaciones que ya tenía autorizadas.
- Portal B2B, middleware, APIs de aliados, captura de referidos, checkout y liquidación de comisiones consultan partner_accounts; las órdenes, snapshots y liquidaciones existentes mantienen sus vínculos por partner_id.
- Se agregaron contratos estáticos de unificación de cuentas y relación B2B, se incorporaron a test:preview y se actualizaron los contratos administrativos afectados. La suite no se ejecutó localmente en este hito; no se afirma todavía que las pruebas de runtime/CI hayan pasado.
- La migración es solo código versionado: no se aplicó en Supabase remoto, no se hicieron escrituras remotas ni cambios de Storage. Sin deploy, Render/AutoDeploy, merge, rebase, force push ni workflows manuales. El push puede disparar CI automática.
- Se conserva el botón Continuar exclusivamente al cierre de este hito en ChatGPT. El Prompt de Mejoras Futuras sigue siendo un backlog pasivo y no autoriza trabajo de la siguiente versión.


### Hito 079 — ampliación de cobertura de seguridad y CI — 21/12/2026

- Se completó la separación B2B: la migración 054 migra código y comisión a partner_accounts, actualiza las RPC de reclamo/liquidación para leer esa relación y elimina partner_code/commission_rate del perfil.
- Se reforzó la protección de profiles.role. El trigger compara current_user con el propietario de la tabla; no depende de una variable de sesión manipulable por el cliente. Las funciones SECURITY DEFINER autorizadas mantienen sincronizado el tipo al conceder/revocar accesos o ejecutar el bootstrap.
- Se actualizaron las pruebas PostgreSQL de esquema completo y revisión manual para el modelo admin + scope operations/global, la eliminación de is_superadmin(), el nuevo contrato partner_accounts y la protección contra autoasignación de rol.
- Se actualizaron los contratos estáticos de API y runtime. La suite de revisión manual ahora crea administradores globales/operativos con access_level='admin' y scope correspondiente.
- Se amplió render-queue-tests para aplicar en PostgreSQL desechable toda la cadena versionada 001–054 antes de ejecutar pruebas de esquema completo y cola; el filtro incluye todas las migraciones y el timeout se amplió para la cadena completa.
- Estos cambios se enviarán como commit adicional del Hito 079. No se ejecutaron pruebas locales; la validación de runtime y migraciones queda pendiente de los workflows automáticos de CI. Sin migración remota, deploy, merge ni workflows manuales.


### Hito 079 — corrección de CI y preservación de exclusiones — 21/12/2026

- La primera ampliación del workflow a todas las migraciones fue rechazada por el contrato existente de exclusión de 023–027. Se revirtió; no se cambió ni debilitó ese contrato.
- El conjunto PostgreSQL de render/cola quedó explícitamente delimitado a 001–022 y 043–054. Se agregaron 044–049 y 053–054 como dependencias necesarias de la conversión de cuentas y las pruebas de esquema, sin incluir 023–027 ni usar glob indiscriminado.
- Los tests de preparación PostgreSQL de esquema y cola aplican el mismo conjunto seleccionado cuando se ejecutan de forma independiente. Se actualizó el test de CI para verificar que las exclusiones permanecen intactas.
- Corrección de precisión: la frase anterior “cadena completa 001–054” describía incorrectamente el conjunto del workflow. Se trata del conjunto de dependencias aprobado 001–022 y 043–054; no representa todas las migraciones numeradas.
- El run automático del commit 2c3cf4324dd3f841d1a15044350b93a0a6c27e7b falló por la ampliación indiscriminada del workflow. El fallo fue identificado y se corrigió el alcance antes de considerar validado el Hito 079.


### Hito 079 — ajuste de dependencias de CI — 21/12/2026

- El workflow corregido mantuvo fuera 023–027, pero la primera prueba PostgreSQL falló al intentar aplicar 049: esa migración depende de preview_claim_transfers, objeto creado por una migración que el conjunto render/cola excluye. El fallo ocurrió antes de ejecutar 054.
- Se retiró 049 del conjunto seleccionado y de sus tests de preparación. El conjunto final de render/cola es 001–022, 043–048 y 050–054. Se mantienen las exclusiones previas y la migración 054 no requiere 049.
- El workflow conserva pasos explícitos, no usa un glob de todas las migraciones y sigue siendo PR-scoped. Los tests de esquema y cola aplican el mismo conjunto.
- Queda pendiente la nueva ejecución automática para confirmar que el conjunto seleccionado instala 054 y que pasan las pruebas PostgreSQL, TypeScript y contratos. No se hicieron pruebas locales ni workflows manuales.


### Hito 079 — ajuste final de CI PostgreSQL y TypeScript — 21/12/2026

- El run 50893923767 confirmó que la migración 054 se aplicó sin error en PostgreSQL y pasaron las pruebas de modelo de cuentas, autorización administrativa, constraints y claim B2B.
- La consulta de comisiones devolvió profiles como relación de tipo colección. Se corrigió el acceso a full_name/email mediante el primer elemento de esa relación. En el run 50893923757, el chequeo estricto de TypeScript ya pasó, junto con los contratos de audio anteriores.
- La suite PostgreSQL registró cuatro errores de pruebas de condolencias por ausencia de una función cuya migración base está fuera del conjunto aprobado. Se añadió skip condicional únicamente cuando esa función no existe; si existe, las pruebas se ejecutan normalmente.
- El workflow de render/cola sigue aplicando 001–022, 043–048 y 050–054; 049 y 023–027 permanecen fuera. El nuevo run debe confirmar la suite de esquema, concurrencia de revisiones y resto de contratos.


### Hito 079 — alineación final de contratos de aplicación — 21/12/2026

- En el run 50894460119, 247 de 249 pruebas de aplicación pasaron; dos contratos estaban desactualizados: uno esperaba un JSX directo que ahora está dentro de la sección Legado y otro esperaba la consulta heredada profiles.role=partner.
- Se actualizaron los contratos: el panel de cápsulas verifica la sección Legado y su componente real; checkout verifica partner_accounts.user_id/active y partner.user_id. No se cambió el comportamiento del producto por estas dos correcciones de tests.
- Los chequeos TypeScript, la validación de audio, el workflow de migraciones 001–042 + 044–049 y el contrato Docker pasaron en los runs 50894460602 (TypeScript/audio), 50894460249 (migraciones), 50894460252 (render-queue PostgreSQL) y 50894460063 (Docker); render-queue PostgreSQL también pasó. App-checks requiere nueva ejecución con los contratos alineados.


### Hito 079 — cierre de implementación y validación — 21/12/2026

- HEAD final del hito: c3f6be52fb77de175a4d9f8d4b04f9195585b271 en chore/reproducible-npm-lock.
- La migración 054_unified_account_types_and_partner_relationships.sql se aplicó correctamente en la base PostgreSQL desechable del workflow render-queue-tests. Pasaron las pruebas de esquema/RLS, Storage, perfil público, cola de render, revisión manual, claim B2B y concurrencia de revisiones.
- La suite de aplicación pasó tras alinear dos contratos obsoletos: la prueba de cápsulas ahora verifica el bloque JSX real dentro de la sección Legado y el test de checkout consulta partner_accounts.user_id/active en lugar del rol Partner heredado.
- CI final exitoso:
  - 50894956475 — Render queue, supervisor y PostgreSQL integration tests.
  - 50894956510 — Private memorial audio validation helpers (incluye TypeScript strict check).
  - 50894956516 — Docker runtime contract checks (no container execution).
  - 50894956583 — Migraciones 001–042 + 044–049 security/B2B/media/capsule validation (043 excluida).
  - 50894956604 — Anonymous preview, commercial landing and partner portal checks.
  - 50894956644 — Read-only memorial video inventory tests.
  - 50894946940 — Reproducible npm and Dockerfile contract.
  - 50894946704 — Prepare reproducible npm lockfile.
- El workflow render-queue-tests validó el conjunto seleccionado 001–022, 043–048 y 050–054; las exclusiones 023–027 y 049 permanecen intactas. La migración 054 quedó probada en CI sin aplicar nada en Supabase remoto.
- Se actualizaron Prompt Maestro V6 y ambos Historiales Maestros. El Prompt Maestro de Mejoras Futuras no se ejecutó ni se amplió en este hito; sigue siendo backlog pasivo para una futura versión cuando el usuario lo autorice.
- No se ejecutaron pruebas locales, no hubo workflows manuales, no se desplegó, no se aplicaron migraciones ni escrituras remotas Supabase/Storage, no se tocó Render/AutoDeploy y no se mergeó el PR.


## Hito 080 — compartir el homenaje público desde móvil y escritorio (21/12/2026)

- Se retoma desde HEAD 08e88720523474d296fcd69fc3fa7ec75ea0253c en `chore/reproducible-npm-lock`. Antes de construir se leyeron íntegramente Prompt Maestro V6, Historial Maestro principal y continuación Hito 062. El Prompt de Mejoras Futuras se consultó únicamente para confirmar su bloqueo: no se ejecutó ni se modificó.
- Se identificó un faltante funcional en la página pública `/m/[slug]`: el homenaje podía consultarse, pero no ofrecía una acción directa para compartir el enlace desde la propia experiencia.
- Se incorpora `MemorialShareActions` debajo de la identidad del homenaje. En dispositivos compatibles utiliza Web Share API; si no está disponible, intenta copiar el enlace con Clipboard API. Si el navegador bloquea ambas opciones, muestra el enlace en un campo seleccionable para copia manual.
- Se mantienen dos acciones explícitas: **Compartir homenaje** y **Copiar enlace**. El estado se comunica mediante una región accesible `role=status`/ `aria-live`; el control informa cancelación, éxito y fallback sin afirmar una copia no confirmada.
- La funcionalidad opera sobre la URL pública actual y el título del homenaje. No añade endpoints, no modifica el estado de publicación, no cambia consentimientos, no expone datos adicionales y no altera las reglas de visibilidad.
- Se añade `src/lib/memorial-share.ts` con lógica aislada para compartir, copiar, cancelación de la hoja nativa y fallback manual; se incorpora `tests/public-memorial-share.test.ts` a `test:preview` para validar esos resultados y la integración en la página pública. Son pruebas de contrato y lógica; la ejecución real del menú nativo depende del navegador/dispositivo.
- No se ejecutaron pruebas locales ni workflows manuales. El push puede activar CI automática; sus resultados deben consultarse antes de declarar el hito validado. Sin despliegue, merge, migraciones ni escrituras remotas Supabase/Storage, Render/AutoDeploy o servicios pagos.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 080 — cierre de CI automática — 21/12/2026

- Commit de código validado: `8641cf8c364b40f8fd4257aedce0d8c4466a6040`. La rama `chore/reproducible-npm-lock` recibió el commit mediante avance fast-forward con SHA esperado.
- Los 11 workflows automáticos asociados al commit finalizaron `completed/success`; se consultaron sus jobs y pasos:
  - `50904878715` — Anonymous preview, commercial landing and partner portal checks: TypeScript strict, pruebas de aplicación y ESLint.
  - `50904878648` — Docker runtime contract checks (no container execution).
  - `50904878689` — Render queue, supervisor and PostgreSQL integration tests.
  - `50904878750` — Migraciones 001–042 y 044–049, seguridad/B2B/media/cápsulas (043 excluida en ese workflow).
  - `50904878633` — Private memorial audio validation helpers.
  - `50904878731` — Read-only memorial video inventory tests.
  - `50904873883` — Reproducible npm and Dockerfile contract.
  - `50904873911` — Prepare reproducible npm lockfile.
  - `50904873900` — Private memorial audio SQL contract.
  - `50904873902` — Private memorial audio validation helpers (push).
  - `50904874033` — Render audio mix tests y app audio options.
- La suite principal ejecutó 254 pruebas: 254 aprobadas, 0 fallidas y 0 omitidas. Las cinco pruebas nuevas del Hito 080 pasaron (hoja nativa, copia por portapapeles, cancelación, fallback manual e integración sin alterar privacidad/publicación).
- TypeScript estricto pasó. ESLint finalizó sin errores; registró tres advertencias preexistentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm. No corresponden al componente nuevo de compartir.
- Las pruebas PostgreSQL/cola y migraciones se ejecutaron en bases/contenedores desechables de CI. No representan escrituras en Supabase remoto ni un despliegue.
- No se ejecutaron pruebas locales ni workflows manuales. Sin deploy, merge, migraciones/escrituras remotas Supabase/Storage, cambios Render/AutoDeploy ni servicios pagos. PR #1 continúa abierto, Draft y sin merge.


## Hito 081 — seguimiento verificable del pago y continuidad al asistente de homenaje (21/12/2026)

- Se retoma desde HEAD `5c12b7c28466038fe3aff7d84c7fb7a72338a504` en `chore/reproducible-npm-lock`. Se leyeron íntegramente Prompt Maestro V6 y ambos Historiales Maestros antes de intervenir. El Prompt Maestro de Mejoras Futuras no se ejecutó ni modificó.
- Se identificó un hueco concreto del recorrido P0 Inicio → plan → checkout → pago → creación: la página de retorno consultaba únicamente `orders.status`, sin contrastar `paid_at`, `mp_payment_id` y `mp_provider_status='approved'` como ya exige el dashboard. Además, mostraba el estado solo una vez, sin actualización automática/manual ni enlace directo al asistente pago.
- Se centraliza el criterio de confirmación en `src/lib/payments/order-status.ts`: una orden solo se considera pagada cuando su estado de cumplimiento es válido y existen fecha, ID de pago y aprobación explícita del proveedor. Un estado textual aislado no habilita el asistente.
- Se añade `GET /api/orders/[orderId]/status`, autenticado y acotado al propietario mediante `user_id`; devuelve solo el snapshot mínimo de su propia orden, el indicador calculado en servidor y cabeceras `private, no-store`/ `Vary: Cookie`. No consulta ni altera directamente Mercado Pago ni cambia el estado de la orden; la fuente de confirmación sigue siendo el webhook verificado existente.
- La página `/checkout/return` ahora monta `CheckoutReturnStatus`: refleja el estado inicial leído server-side, consulta automáticamente el endpoint durante un minuto como máximo, evita solicitudes simultáneas, permite actualizar manualmente y comunica fallos de consulta sin convertirlos en rechazo o aprobación. No invita a pagar otra vez mientras la notificación se procesa.
- Solo cuando el snapshot devuelve aprobación verificable aparece **Continuar con mi homenaje**, enlazado a `/dashboard/create/[orderId]`. El endpoint y el wizard siguen validando sesión, titularidad y pago; el CTA no reemplaza controles server-side. Se conserva acceso al dashboard.
- Se agrega `tests/checkout-return-status.test.ts` a `test:preview`: cubre la evidencia completa de pago, estados no confirmados, protección de endpoint, polling, actualización manual y CTA de continuidad. Son pruebas de lógica y contratos de fuente; no simulan Mercado Pago real ni una sesión de navegador.
- No se modifica el webhook ni la lógica de checkout, no se crean migraciones y no hay escrituras remotas. Sin build/test local ni workflows manuales; la CI automática debe validar el commit. Sin deploy, merge, Supabase/Storage remoto, Render/AutoDeploy o recursos pagos.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 081 — cierre de validación automática — 21/12/2026

- Commit funcional final validado por CI: `d10907a81beec341706b80ce96942f1cb0e17e92`. El primer contrato Docker detectó que la matriz canónica con guion bajo (`docs/API_SECURITY_MATRIX_HITO_036.md`) no incluía la ruta nueva; la corrección inicial había actualizado el archivo homónimo sin guion bajo. Se corrigió la matriz canónica y quedó en 45/45 rutas. La prueba de ownership del inventario también incorpora explícitamente el endpoint nuevo.
- Los ocho workflows automáticos del commit final finalizaron `completed/success`; se consultaron jobs y pasos:
  - `50906242459` — Anonymous preview, commercial landing and partner portal checks: TypeScript strict, 258 pruebas de aplicación (258 pass, 0 fail) y ESLint.
  - `50906242448` — Docker runtime contract checks (no container execution): 243 pruebas estáticas; success.
  - `50906242545` — Render queue, supervisor and PostgreSQL integration tests: PostgreSQL desechable, RLS/Storage/perfil público/cola/concurrencia y suites worker/QR; success. La suite de esquema registró 61 pruebas con 4 skips condicionales ya previstos por funciones fuera del conjunto; otras suites ejecutaron 31 y 114 pruebas.
  - `50906242467` — Migraciones 001–042 y 044–049, con 043 excluida; pruebas PostgreSQL desechables y contratos B2B/YouTube; success.
  - `50906242582` — Private memorial audio validation helpers: TypeScript strict, validación, API, handlers inyectados y contratos UI; success.
  - `50906242496` — Read-only memorial video inventory tests; success.
  - `50906233654` — Prepare reproducible npm lockfile; success.
  - `50906233524` — Reproducible npm and Dockerfile contract; success.
- Las cuatro pruebas específicas del Hito 081 quedaron incluidas en la suite de aplicación, que pasó 258/258. El chequeo TypeScript estricto pasó. ESLint terminó sin errores y mantuvo tres advertencias de `<img>` en componentes existentes; no son errores nuevos del Hito 081.
- Las pruebas PostgreSQL y de migraciones se ejecutaron únicamente en bases/contenedores desechables de CI. No se hicieron escrituras en Supabase remoto ni Storage remoto; no se consultó ni modificó Mercado Pago real. Los contratos estáticos no se presentan como pruebas E2E de navegador.
- Se corrigieron dos ejecuciones automáticas Docker fallidas anteriores (runs `50905772688` y `50906082349`) causadas por la ruta de matriz equivocada/duplicada; no se reintentaron manualmente. El run final `50906242448` pasó con la matriz canónica 45/45.
- No se ejecutaron pruebas locales ni workflows manuales. Sin deploy, merge, migraciones/escrituras remotas Supabase/Storage, cambios Render/AutoDeploy ni recursos pagos. PR #1 permanece abierto, Draft y sin merge.


## Hito 082 — captura voluntaria de coordenadas GPS en el asistente y editor (21/12/2026)

- Se retoma desde HEAD `faee493be070a3e665dcd3d3afef9263bde09cb2` en `chore/reproducible-npm-lock`. Se consultaron Prompt Maestro V6 e Historiales Maestros antes de elegir el siguiente recorrido. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- El flujo de creación y edición ya permitía ingresar latitud y longitud manualmente, pero no ofrecía capturar la posición del dispositivo, aunque el blueprint contempla geolocalización GPS de la sepultura.
- Se agrega `GraveLocationCapture`, un control reutilizable mobile-first que solicita permiso explícito mediante la API de geolocalización del navegador, solicita alta precisión con timeout acotado y completa ambas coordenadas con seis decimales. El usuario puede seguir corrigiéndolas manualmente.
- Se integra tanto en el asistente de una orden pagada como en el editor del homenaje privado. Los errores de permiso denegado, posición no disponible, timeout y ausencia de soporte se comunican sin bloquear la edición manual.
- La lectura GPS no realiza ninguna escritura ni transmisión por sí sola. Las coordenadas quedan en el estado local del formulario y solo se envían cuando el titular confirma el guardado existente; se mantienen la validación de pares, rangos y ownership server-side. No se altera la privacidad ni se publica el homenaje.
- Se incorpora una prueba de contrato a `tests/memorial-wizard.test.ts`, ya incluido en `test:preview`, para comprobar captura, permisos/errores, integración en ambos formularios y persistencia únicamente mediante los mecanismos de guardado existentes.
- No se añade migración, endpoint ni dependencia. No se ejecutan pruebas locales ni workflows manuales; la CI automática del push debe validar TypeScript y la suite. Sin deploy, merge, escrituras remotas Supabase/Storage ni cambios Render/AutoDeploy.
- El Prompt Maestro V6 y ambos Historiales Maestros se actualizan append-only. El Prompt Maestro de Mejoras Futuras permanece intacto y no ejecutado.


## Hito 083 — revisión privada de ubicación antes de publicar (21/12/2026)

- Se retoma desde HEAD `17ac6316a2bdb8bfcb0ea7d858478407b53c8045` en `chore/reproducible-npm-lock`. Se verificaron HEAD, main, PR #1 y CI existente; se consultaron Prompt Maestro V6 e Historiales Maestros antes de intervenir. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Se completa el recorrido iniciado en Hito 082: el titular ya podía capturar y guardar GPS en el asistente/editor y la página pública ya mostraba cómo llegar, pero la vista previa privada anterior a la publicación no incluía el cementerio, las coordenadas ni las indicaciones de sector. El titular no podía revisar esos datos en el contexto donde confirma visualmente su homenaje.
- `src/app/dashboard/memorials/[id]/preview/page.tsx` amplía su lectura existente, todavía filtrada por `user_id`, `is_preview_draft=true` e `is_public=false`, para recuperar `cemetery_name`, `grave_lat`, `grave_lng` y `grave_sector_notes`.
- La vista previa presenta un apartado responsive «Ubicación de la sepultura», con cementerio, coordenadas a seis decimales e indicaciones. Cuando ambas coordenadas están presentes, ofrece abrir una ruta peatonal en Google Maps. Si no hay datos, explica que el apartado es opcional y puede completarse en el editor.
- La revisión sigue siendo exclusivamente privada: no cambia publicación, consentimiento, visibilidad, ni datos; no añade endpoints, migraciones ni dependencias. El enlace externo solo se muestra cuando hay un par de coordenadas completo y se abre con `noopener noreferrer`.
- Se agrega una prueba a `tests/memorial-wizard.test.ts`, ya integrada en `test:preview`, para comprobar los campos consultados, ownership del borrador, presentación de ubicación, ruta peatonal, contexto privado y ausencia de mutaciones/publicación.
- Commit funcional: `4b61e3ad4e4e426282794e816db289d6b0e5ef8e`. La validación automática de CI se consulta después del push; no se ejecutan pruebas ni workflows manualmente.
- No se despliega, no se mergea PR #1, no se aplican migraciones ni se realizan escrituras remotas Supabase/Storage; no se modifica Render/AutoDeploy. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


### Hito 083 — cierre de validación CI automática — 21/12/2026

- HEAD funcional y documental validado: `41457e69fc1589906c7bb94cdec76882d145f055` en `chore/reproducible-npm-lock`.
- Los ocho workflows automáticos asociados a este HEAD finalizaron `completed/success`; se consultaron jobs y pasos:
  - `50909200751` — Anonymous preview, commercial landing and partner portal checks: TypeScript estricto, suite de aplicación y ESLint.
  - `50909200706` — Docker runtime contract checks (sin ejecución de contenedores).
  - `50909200464` — Render queue, supervisor y PostgreSQL integration tests sobre infraestructura desechable de CI.
  - `50909200486` — Migraciones 001–042 + 044–049, seguridad/B2B/media/cápsulas (043 excluida), en PostgreSQL desechable.
  - `50909200655` — Private memorial audio validation helpers.
  - `50909200434` — Read-only memorial video inventory tests.
  - `50909192845` — Reproducible npm and Dockerfile contract.
  - `50909192856` — Prepare reproducible npm lockfile.
- La suite principal ejecutó 260 pruebas: 260 aprobadas, 0 fallidas y 0 omitidas. Incluye la nueva prueba de la vista previa privada y ubicación de sepultura. TypeScript estricto pasó.
- ESLint finalizó sin errores; conservó tres advertencias existentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm. No se agregaron advertencias nuevas.
- Los workflows PostgreSQL y migraciones usaron entornos desechables. No hubo migraciones ni escrituras en Supabase remoto/Storage, pagos reales, build o despliegue de producción. El contrato Docker no ejecutó contenedores.
- PR #1 sigue abierto, Draft y sin merge; `main` permanece intacta. No se iniciaron ni reintentaron workflows manualmente.


## Hito 084 — acceso directo al homenaje publicado desde Mi espacio (21/12/2026)

- Se retoma desde HEAD documental `80c8d151f867209c4e3c17021628f8200a257ecb` en `chore/reproducible-npm-lock`. Se consultaron Prompt Maestro V6 y ambos Historiales Maestros íntegros. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- En «Mis homenajes», los borradores ya permitían editar y revisar; los homenajes publicados no ofrecían una acción directa y solo exponían el slug.
- Se agrega el CTA «Abrir homenaje público» condicionado a `is_public=true` y `is_preview_draft=false`, con destino `/m/[slug]`. Los borradores y homenajes privados no reciben ese enlace. La interfaz se adapta a móvil y escritorio, mantiene área táctil mínima y foco visible.
- La acción reutiliza los datos cargados y la ruta pública existente; no introduce mutaciones, endpoints, consultas ni permisos nuevos. La regresión en `tests/dashboard-workspace.test.ts` verifica condición, destino y conservación del flujo privado de borradores.
- Commits funcionales: `c5baa27b1f4bb780c6f8f88714efb9ee2817f30a` y `161d7fcd5eaeb0a4ae50eacd86d42c0b8f93aee5`. CI automática pendiente de consulta. Sin pruebas/workflows manuales, deploy, merge, migraciones ni escrituras remotas.


### Hito 084 — cierre de CI automática — 21/12/2026

- Commit funcional `161d7fcd5eaeb0a4ae50eacd86d42c0b8f93aee5`: ocho workflows automáticos `completed/success` (push `50910567782`, `50910567675`; pull request `50910577885`, `50910577799`, `50910577669`, `50910577614`, `50910577657`, `50910577627`). TypeScript estricto, suite de aplicación con regresión de navegación pública, ESLint y las demás suites completaron correctamente.
- Commit documental `834c6960a7cefc1abe41e0b96a544e5484795f67`: ocho workflows automáticos `completed/success` (push `50910671291`, `50910671202`; pull request `50910683826`, `50910683589`, `50910683648`, `50910683690`, `50910683628`, `50910683689`). Jobs y pasos consultados; sin reintentos.
- HEAD final: `834c6960a7cefc1abe41e0b96a544e5484795f67`. `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft, sin merge. Compare: 819 ahead, 2 behind; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin deploy, merge, migraciones ni escrituras remotas. PostgreSQL/migraciones usaron bases desechables; Docker no ejecutó contenedores. Prompt Maestro de Mejoras Futuras intacto y fuera de ejecución.


## Hito 085 — acceso directo a la administración de homenajes privados desde Mi espacio (21/12/2026)

- Se retoma desde HEAD `bf56bd76924fa1727eb7019831d50a52d99074c2` en `chore/reproducible-npm-lock`. Se verifica el repositorio, la rama, `main`, PR #1 y la CI automática existente. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- Se detecta un hueco en «Mis homenajes»: los borradores tenían sus acciones de edición/continuidad y los publicados podían abrir el perfil público, pero un homenaje pago ya creado y todavía privado no tenía una acción directa en su tarjeta. Tampoco había una entrada de administración junto al enlace público.
- El dashboard deriva `verifiedPaidOrderIds` exclusivamente de las órdenes del usuario cuya evidencia de pago ya supera el criterio existente (`status`, `paid_at`, `mp_payment_id` y `mp_provider_status=approved`). En cada tarjeta no borrador vinculada a una de esas órdenes aparece «Administrar homenaje», con destino al asistente existente `/dashboard/create/[orderId]`.
- El destino reutiliza el recorrido de administración ya implementado, que vuelve a comprobar sesión, titularidad de la orden y pago en servidor. No se crea una ruta alternativa ni se confía en el enlace como autorización. Los homenajes publicados conservan «Abrir homenaje público» y agregan el acceso de administración; los privados no publicados recuperan acceso a edición/gestión. Los borradores mantienen sus acciones actuales.
- Se amplía `tests/dashboard-workspace.test.ts` para cubrir el origen en órdenes con pago verificado, el destino y el texto del CTA. La prueba ya forma parte de `test:preview`. Es un contrato de fuente; la autorización efectiva continúa en el servidor y no se presenta como una prueba E2E de navegador.
- Commit funcional: `ea01db2c4d5c688369764167a0dfc4b88597e936`. La consulta de CI automática queda pendiente de cierre. No se ejecutan pruebas locales ni workflows manuales.
- No se añaden endpoints, consultas remotas, migraciones ni dependencias; no se modifican datos, publicación, consentimiento o visibilidad. Sin deploy, merge, escrituras remotas Supabase/Storage ni cambios Render/AutoDeploy. PR #1 permanece abierto, Draft y sin merge. El Prompt Maestro de Mejoras Futuras continúa intacto.


### Hito 085 — cierre de validación CI automática — 21/12/2026

- La revisión del estado real de GitHub confirmó que Hito 085 ya estaba implementado en el commit funcional `ea01db2c4d5c688369764167a0dfc4b88597e936`; el HEAD documental previo era `dc770a9e7bbe342e2351a351896d832e32e34e65`. No se duplicó ni se reescribió la funcionalidad.
- Se verificó en `src/app/dashboard/page.tsx` que «Administrar homenaje» solo aparece para homenajes no borrador vinculados a una orden del titular con pago verificado por estado, fecha, ID de pago y aprobación del proveedor. El destino reutiliza `/dashboard/create/[orderId]`, cuyo recorrido vuelve a validar sesión, titularidad y pago en servidor. La prueba `tests/dashboard-workspace.test.ts` comprueba origen, condición y destino; es un contrato de fuente, no una prueba E2E de navegador.
- Los ocho workflows automáticos del commit funcional `ea01db2c4d5c688369764167a0dfc4b88597e936` finalizaron `completed/success`: push `50913789566`, `50913789593`; pull request `50913802742`, `50913802718`, `50913802828`, `50913802756`, `50913802764`, `50913802746`. Se consultaron jobs y pasos; no hubo reintentos manuales.
- Los ocho workflows automáticos del commit documental previo `dc770a9e7bbe342e2351a351896d832e32e34e65` también finalizaron `completed/success`: push `50913878943`, `50913879032`; pull request `50913885394`, `50913885222`, `50913885194`, `50913885215`, `50913885216`, `50913885211`. Se consultaron jobs y pasos.
- En la suite principal de aplicación pasaron 262 pruebas: 262 aprobadas, 0 fallidas, 0 omitidas. TypeScript estricto pasó. ESLint terminó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en la vista previa, AnonymousPreview y EditMemorialForm.
- Los workflows de migraciones y PostgreSQL ejecutaron pruebas únicamente sobre infraestructura desechable de CI; el workflow Docker verificó contratos estáticos y no ejecutó contenedores. Esto no equivale a migrar Supabase remoto ni a desplegar el producto.
- No se desplegó, no se mergeó PR #1, no se aplicaron migraciones ni se realizaron escrituras remotas Supabase/Storage. Render y AutoDeploy no se modificaron. PR #1 permanece abierto, Draft y sin merge; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. El Prompt Maestro de Mejoras Futuras sigue intacto y fuera de ejecución.


## Hito 086 — acceso del titular a los archivos de fabricación de su placa QR 3D (21/12/2026)

- Se retoma desde HEAD documental `5edbeddc741c1b7b443695f4fb256ecda0dd84d9` en `chore/reproducible-npm-lock`. Se consultan los documentos maestros, HEAD, main, PR #1 y CI automática; el Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Se identifica una discontinuidad en el recorrido de compra/producción: la placa QR STL/SVG ya podía generarse y descargarse desde el panel administrativo, pero el titular no tenía una acción en «Mi espacio» para obtener sus propios archivos. La experiencia dependía de una intervención administrativa.
- Se agrega `GET/POST /api/memorials/[memorialId]/qr-plate`, con sesión Supabase obligatoria. El servidor deriva el usuario desde Auth y filtra el memorial y la orden por ese titular; vuelve a verificar evidencia de pago (estado permitido, paid_at, mp_payment_id y mp_provider_status approved) y plan/importe/cantidad de placas mediante `qrPlateEligibility`. No confía en IDs de usuario, orden ni elegibilidad del cliente.
- El endpoint reutiliza el generador QR 3D existente, valida límites, geometría watertight/manifold, dimensiones 80×80×3,2 mm, pausa 2,2 mm y corrección QR H. Conserva artefactos privados en `memorial-plates` y metadatos en `memorial_qr_plates`; las descargas se emiten como signed URLs de 60 segundos, con `private, no-store`. Antes de firmar compara bucket y paths con las rutas deterministas derivadas de order_id + memorial_id; no devuelve rutas ni metadatos internos de Storage.
- Se incorpora `OwnerQrPlatePanel` en las tarjetas de «Mis homenajes» para registros no borrador vinculados a órdenes con pago verificado. Ofrece consultar una placa existente, generarla si falta, descargar STL/SVG y renovar enlaces vencidos. Los links se limpian automáticamente a los 60 segundos. Interfaz mobile-first con controles táctiles y estados de carga/error.
- Se incorpora `tests/owner-qr-plate.test.ts` al script `test:preview`; cubre autenticación/ownership, pago y elegibilidad, signed URLs privadas, no-store, paths cercados, ubicación del componente y vencimiento de links. Se actualiza el inventario de rutas y ambas matrices de seguridad para incluir el nuevo handler. La suite principal no constituye E2E de navegador ni prueba Storage remoto.
- En una primera validación automática, CI detectó que la matriz canónica con guion bajo no había recibido la nueva ruta y que una aserción del test esperaba un marcador de helper que no aparece literalmente en el handler. Se corrigieron ambos contratos; no se reintentaron workflows manualmente. Los runs anteriores de CI permanecen como historial de esas iteraciones, y el commit final quedó verde.
- Commit funcional final validado: `2c80f6f1aa629fd32a2fca6a8ade3eabbdb211d7`. Ocho workflows automáticos del PR/push finalizaron `completed/success`: `50917229389` (Prepare reproducible npm lockfile), `50917229510` (Reproducible npm and Dockerfile contract), `50917236679` (Anonymous preview, commercial landing and partner portal checks), `50917236755` (Render queue, supervisor and PostgreSQL integration tests), `50917236741` (migration-chain), `50917236779` (Private memorial audio validation helpers), `50917236799` (Read-only memorial video inventory tests) y `50917236795` (Docker runtime contract checks, no container execution). Se consultaron jobs y pasos.
- La suite principal ejecutó 266 pruebas: 266 aprobadas, 0 fallidas. TypeScript estricto pasó; ESLint terminó con 0 errores y 3 advertencias preexistentes de elementos `<img>`. La suite de PostgreSQL/cola y la cadena de migraciones usaron infraestructura desechable de CI; el contrato Docker no ejecutó contenedores. No se aplicó ninguna migración remota ni se accedió a Storage remoto.
- Estado de rama en el cierre funcional: `2c80f6f1aa629fd32a2fca6a8ade3eabbdb211d7`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin merge y mergeable; compare 842 ahead / 2 behind. No se desplegó, no se mergeó, no se aplicaron migraciones ni escrituras remotas Supabase/Storage; Render y AutoDeploy no se modificaron. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


## Hito 087 — biblioteca local de homenajes para acceso sin conexión (21/12/2026)

- Se retoma desde HEAD documental `5ad7bbedff8f6b0a4d68b46a8a96e93267e59e23` en `chore/reproducible-npm-lock`. Se verifican HEAD, `main`, PR #1 y los ocho workflows automáticos pendientes del cierre anterior; estos runs y sus jobs/pasos terminaron `completed/success`. Se consultan Prompt Maestro V6 e Historiales Maestros antes de construir. El Prompt Maestro de Mejoras Futuras permanece fuera de ejecución y sin modificaciones.
- Se identifica una discontinuidad de uso en el PWA existente: el titular/visitante podía guardar un homenaje público y gestionar copias desde la página de ese homenaje, pero no disponía de una biblioteca central para encontrar sus copias cuando abría InMemori sin señal.
- Se agrega la ruta `/offline` y el componente `OfflineLibrary`, con listado de copias locales, nombre público, slug, cantidad de fotos, fecha de vencimiento, apertura del homenaje y eliminación local con confirmación. La UI es mobile-first y solo intercambia mensajes con el Service Worker; no consulta ni persiste datos remotos.
- Se amplía `public/sw.js` para responder a `/offline`: en línea sirve la página normal; si no hay conexión, genera un HTML autónomo y responsive desde los metadatos locales de Cache Storage. La biblioteca presenta únicamente nombre público, slug, cantidad de fotos y vencimiento; no almacena biografía, ubicación, PIN, datos privados ni credenciales. Los slugs se validan antes de generar enlaces y los nombres se escapan antes de insertarlos en HTML.
- Las copias guardan ahora el nombre de presentación derivado del título público. Se mantiene el TTL de siete días, la verificación de publicación y revisiones de contenido/cápsulas/condolencias/fotos/árbol familiar, el guardado por generaciones y la exclusión de rutas privadas, API, dashboard, vídeos y buckets privados.
- La eliminación desde la biblioteca sin conexión requiere una segunda confirmación y solo borra entradas de Cache Storage del dispositivo. No elimina ni modifica el homenaje original. Se agrega acceso «Ver biblioteca sin conexión» desde el panel de guardado del homenaje.
- Se amplían las pruebas PWA para verificar el fallback `/offline`, listado, escaping, apertura y eliminación confirmada; se agrega `tests/offline-library.test.ts` a `test:preview`. Estas son pruebas de contrato/código; no equivalen a una prueba física de navegador en modo avión ni a una validación en dispositivos reales.
- No se añade migración, endpoint de escritura, dependencia, servicio externo ni almacenamiento remoto. No se modifica la política de publicación, consentimiento, propiedad ni acceso de los homenajes.
- Restricciones respetadas: sin deploy, merge, migraciones ni escrituras remotas Supabase/Storage; Render y AutoDeploy sin cambios; no se ejecutan workflows manuales ni reintentos. La CI automática posterior al push queda pendiente de consulta.


### Hito 087 — ajuste de entrada de la PWA instalada (21/12/2026)

- Se completa el acceso desde el ícono instalado: `start_url` del manifiesto pasa a `/offline`, de modo que InMemori abre la biblioteca local al iniciar la PWA, incluso cuando el dispositivo no tiene conexión.
- Se amplía el contrato del manifiesto para comprobar que la entrada instalada apunta a la biblioteca sin conexión. El inicio web normal de la landing page no cambia.
- Este ajuste no cambia el alcance de datos, la política de caché ni el vencimiento de copias; no requiere migración ni servicios externos.


### Hito 087 — corrección detectada por ESLint (21/12/2026)

- La primera CI del Hito 087 ejecutó 270 pruebas de aplicación aprobadas y TypeScript estricto sin errores; ESLint detectó una expresión regular con escapes duplicados en la extracción del título público del homenaje desde el Service Worker.
- Se corrige el patrón para reconocer correctamente espacios y el cierre de `</title>`. La corrección no modifica los datos almacenados ni el alcance de la biblioteca.
- Los workflows automáticos posteriores al commit correctivo quedan pendientes de consulta; no se reintenta ningún workflow manualmente.


### Hito 087 — cierre de validación CI automática (21/12/2026)

- Commit funcional y correctivo validado: `7703d2732a7ed665a6f9ad4a7e231e31cef20cfa`. Los ocho workflows automáticos asociados finalizaron `completed/success`, con jobs completados correctamente:
  - `50926200072` — Prepare reproducible npm lockfile.
  - `50926200105` — Reproducible npm and Dockerfile contract.
  - `50926208385` — Anonymous preview, commercial landing and partner portal checks.
  - `50926208433` — Docker runtime contract checks (no container execution).
  - `50926208462` — Migration-chain (PostgreSQL desechable; migración 043 excluida según contrato).
  - `50926208260` — Render queue, supervisor and PostgreSQL integration tests (infraestructura desechable).
  - `50926208273` — Private memorial audio validation helpers.
  - `50926208491` — Read-only memorial video inventory tests.
- En el workflow de aplicación pasaron TypeScript estricto y 270 pruebas: 270 aprobadas, 0 fallidas y 0 omitidas. ESLint terminó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al Hito 087.
- La primera ejecución de CI para el cambio intermedio detectó el patrón de expresión regular inválido; se corrigió en el commit funcional/correctivo citado. No se iniciaron ni reintentaron workflows manualmente. La validación verde corresponde al commit correctivo, no al commit intermedio.
- Los workflows de PostgreSQL/migraciones utilizaron únicamente infraestructura desechable de CI; el workflow Docker verificó contratos estáticos sin ejecutar contenedores. No se aplicaron migraciones ni escrituras remotas Supabase/Storage, no se desplegó y no se modificó Render/AutoDeploy.
- La verificación final de la rama antes de este cierre documental mostró `chore/reproducible-npm-lock` en `7703d2732a7ed665a6f9ad4a7e231e31cef20cfa`, `main` intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`, y PR #1 abierto, Draft, sin merge y mergeable. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.


## Hito 088 — edición segura de los datos básicos de homenajes publicados (21/12/2026)

- Se retoma desde HEAD documental `7272cd2b29e1121cadbe2fc124481371f034bc83` en `chore/reproducible-npm-lock`. Se leen Prompt Maestro V6 y ambos Historiales Maestros completos y se verifican HEAD, `main`, PR #1 y CI. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- Se detecta que el formulario de identidad/ubicación del asistente seguía enviando PATCH al endpoint de borradores aun después de publicar. El endpoint rechazaba correctamente los registros publicados, pero el titular quedaba sin un recorrido para corregir nombre, fechas, epígrafe, cementerio y coordenadas después de la publicación.
- Se agrega `PATCH /api/memorials/[id]/details`. El handler exige sesión SSR, deriva el titular de Auth, valida UUID y JSON acotado, exige memorial propio publicado (no borrador y con published_at), orden propia, evidencia de pago aprobada y coincidencia de catálogo/importe. Solo actualiza los campos básicos permitidos. No acepta ni modifica slug QR, categoría, user_id, order_id, visibilidad ni consentimientos.
- Se incorpora `publishedMemorialDetailsSchema`, con límites de texto, fechas cronológicamente coherentes y coordenadas GPS completas dentro de rango. El formulario reutilizado detecta el estado publicado, conserva el slug QR como solo lectura, impide cambiar la categoría y dirige el guardado al nuevo endpoint. El borrador mantiene su ruta y contrato anteriores.
- El formulario informa que los cambios se reflejan según los permisos de publicación existentes. No amplía el consentimiento ni expone campos ocultos: los flags actuales de publicación siguen gobernando la vista pública. La revisión de estado del PWA ya calcula fingerprint del contenido; por eso una copia local se invalidará al reconectar si el titular cambió datos visibles.
- Se agrega `tests/published-memorial-edit.test.ts` a `test:preview`, cubriendo schema, validación cronológica/GPS, contrato de sesión/titularidad/pago/publicación, campos no modificables e integración de UI. Se actualizan las matrices de seguridad con la ruta nueva. Son contratos automatizados; no equivalen a E2E de navegador ni a validación de Supabase remoto.
- No se añade migración ni dependencia. No se ejecutan escrituras remotas Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy ni se inician/reintentan workflows manuales.


### Hito 088 — ajuste de contrato de prueba

- Se afinó la prueba de campos inmutables para inspeccionar el esquema estricto de edición y verificar que no acepta `slug` ni `category`; el handler también debe persistir exclusivamente el payload validado. La respuesta SELECT del handler incluye el slug para devolver identidad al cliente, por lo que la aserción anterior no debía confundir la proyección de lectura con los campos de escritura.
- La primera CI automática del commit funcional sigue su curso; la corrección se publica como commit adicional y se validará con sus propios workflows automáticos, sin reintentos manuales.


### Hito 088 — actualización de regresión del asistente

- La CI del commit inicial confirmó que TypeScript estricto pasó y que los tests nuevos de edición publicada pasaron; una regresión histórica de `tests/memorial-wizard.test.ts` aún esperaba el SELECT anterior del asistente. El SELECT ahora incluye `is_preview_draft` para distinguir de forma segura el estado publicado, por lo que se actualizó la expectativa del test sin cambiar el comportamiento de los borradores.
- Se deja que la CI automática del commit siguiente valide el conjunto completo; no se ejecutan workflows manuales ni reintentos.


### Hito 088 — cierre de compatibilidad del test de estado publicado

- La segunda CI automática señaló una segunda expectativa histórica en `tests/memorial-wizard.test.ts`: el test debía comprobar también `!is_preview_draft` al derivar el estado publicado. Se actualizó la expectativa para exigir explícitamente la condición más estricta. Los nuevos tests del Hito 088 habían pasado en esa ejecución; la suite completa se volverá a validar en la CI automática del commit siguiente.


### Hito 088 — cierre de CI automática (21/12/2026)

- Commit funcional/correctivo validado: `1c66667cd2326abb5c47792ced2290e3b9b33e8d`. Los ocho workflows automáticos asociados finalizaron `completed/success`, con jobs completos y sin pasos fallidos:
  - `50928659966` — Prepare reproducible npm lockfile.
  - `50928660005` — Reproducible npm and Dockerfile contract.
  - `50928670172` — Anonymous preview, commercial landing and partner portal checks.
  - `50928670147` — Render queue, supervisor and PostgreSQL integration tests.
  - `50928670151` — Migration-chain (migraciones 001–042 y 044–049; 043 excluida según contrato).
  - `50928670099` — Private memorial audio validation helpers.
  - `50928670045` — Read-only memorial video inventory tests.
  - `50928670136` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó 274 pruebas: 274 aprobadas, 0 fallidas y 0 omitidas. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al Hito 088.
- El workflow PostgreSQL/cola ejecutó pruebas sobre infraestructura desechable de CI. La cadena de migraciones también se verificó en PostgreSQL desechable; no se aplicaron migraciones remotas. El contrato Docker fue estático y no ejecutó contenedores.
- Las primeras CI intermedias señalaron expectativas estáticas históricas que debían reflejar el nuevo SELECT del estado publicado; se actualizaron las pruebas y la suite final quedó verde. No se iniciaron ni reintentaron workflows manualmente.
- Estado final verificado: rama `chore/reproducible-npm-lock` en `1c66667cd2326abb5c47792ced2290e3b9b33e8d`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin merge y mergeable. Compare: 853 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin deploy, merge, migraciones remotas ni escrituras remotas Supabase/Storage. Render y AutoDeploy sin cambios. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.



## Hito 089 — edición de biografía en homenajes publicados (21/12/2026)

- **Discontinuidad corregida:** el asistente de una orden paga seguía mostrando el editor IA de biografía para homenajes ya publicados, pero el endpoint `/api/memorials/[id]/biography-ai` acepta exclusivamente borradores privados. El titular podía corregir los datos básicos desde Hito 088, pero no guardar una actualización de la historia desde el mismo espacio.
- **Contrato de datos:** `publishedMemorialDetailsSchema` incorpora `biography` nullable, con máximo de 6.000 caracteres y mínimo de 30 cuando no está vacía. La ruta existente `PATCH /api/memorials/[id]/details` vuelve a verificar sesión, titularidad, estado publicado no-borrador, pago aprobado y coincidencia del plan/importe. Obtiene los campos de biografía actuales y utiliza `buildMemorialBiographyUpdate` para actualizar la versión mejorada si existe o el texto fuente en caso contrario; al vaciarla, limpia ambas variantes para que el perfil público no recupere el texto anterior por fallback.
- **Integridad y privacidad:** no se agrega una ruta nueva ni una migración. El endpoint mantiene la allowlist de datos editables y no acepta cambios de slug/QR, categoría, titular, orden, estado de publicación ni consentimientos. No se generan textos con IA durante la edición publicada ni se envían datos a proveedores externos.
- **Interfaz:** `MemorialWizardForm` muestra una sección mobile-first «Actualizar la biografía» únicamente cuando el memorial ya está publicado. Precarga la versión visible (`biography_ai_enhanced` o `biography_raw`) y envía la biografía junto con los datos básicos al PATCH existente. En el recorrido publicado se oculta el generador IA; los borradores conservan intacto el editor IA y su consentimiento explícito. El enlace QR continúa de solo lectura.
- **Pruebas:** se amplía `tests/published-memorial-edit.test.ts` para cubrir validación de biografía, rechazo de texto no vacío demasiado corto, limpieza nullable, autorización existente, actualización mediante el helper y la integración de la interfaz. El test ya forma parte de `npm run test:preview`.
- **CI automática del commit funcional `8559e6793939a644406dd618920aeb7693436b38`:** los ocho workflows terminaron `completed/success`, con todos sus jobs sin pasos fallidos:
  - `50930703885` — Prepare reproducible npm lockfile (push).
  - `50930703941` — Reproducible npm and Dockerfile contract (push).
  - `50930715977` — Anonymous preview, commercial landing and partner portal checks.
  - `50930715930` — Render queue, supervisor and PostgreSQL integration tests.
  - `50930716166` — Migration-chain 001–042 + 044–049 (043 excluida).
  - `50930716168` — Private memorial audio validation helpers.
  - `50930715970` — Read-only memorial video inventory tests.
  - `50930716187` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó **274 pruebas: 274 aprobadas, 0 fallidas y 0 omitidas**. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al hito. Las pruebas PostgreSQL y de migraciones usaron bases desechables de CI; el contrato Docker fue estático y no ejecutó contenedores. Esto no equivale a E2E de navegador ni a validar Supabase/Storage remoto.
- No se añadieron dependencias ni migraciones. No se hicieron escrituras ni migraciones remotas Supabase/Storage, no se desplegó, no se mergeó PR #1, no se modificó Render/AutoDeploy ni se iniciaron/reintentaron workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- Estado de Git tras el commit funcional: rama `chore/reproducible-npm-lock` en `8559e6793939a644406dd618920aeb7693436b38`; `main` en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft, sin merge y mergeable. Compare: 855 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.




## Hito 090 — consulta segura de la galería del titular después de publicar (21/12/2026)

- Se retoma desde HEAD documental `87d81b5aef29e01b998dfbf6196a001a62f7af8e` en `chore/reproducible-npm-lock`. Se consultan Prompt Maestro V6 e Historiales Maestros, se verifican HEAD, `main`, PR #1 y CI existente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- **Discontinuidad corregida:** el asistente del titular conserva la sección de galería después de publicar, pero `GET /api/memorials/[id]/photos` reutilizaba un guard que solo acepta borradores privados. La galería aparecía en pantalla y respondía 404 aunque el titular autenticado y propietario del homenaje intentara consultar sus fotos.
- El contexto de titularidad ahora distingue expresamente borrador privado y homenaje publicado. El GET permite ambas situaciones únicamente para el titular autenticado, con orden propia, pago aprobado y plan/importe coincidentes. Devuelve metadatos mínimos y signed URLs de 15 minutos de los originales del bucket privado, con `private, no-store` y `Vary: Cookie`. No devuelve rutas de Storage.
- POST, PATCH y DELETE conservan el guard por defecto de borrador privado: no se habilitan cargas, reemplazos, ordenamientos ni retiros mientras el perfil esté publicado. No se altera la copia pública, el consentimiento ni el estado de publicación.
- `PaidMemorialPhotoGallery` recibe el estado publicado desde el servidor y también lo confirma con la respuesta GET. En modo publicado muestra las fotos y permite descargar los originales privados; oculta restauración IA, agregar, reemplazar, ordenar y eliminar. Informa que para cambiar la selección el titular debe retirar la publicación, editar la galería y confirmar nuevamente los consentimientos/fotos en el paso Publicación.
- Se agrega una regresión a `tests/paid-photo-validation.test.ts`, ya incluido en `test:preview`, para verificar GET de lectura publicada, rechazo de mutaciones fuera de borrador, signed URLs privadas, modo de solo lectura y paso del estado publicado desde la página del asistente.
- No se añade migración, dependencia, endpoint nuevo ni cambio de Storage. No se ejecutan escrituras ni migraciones remotas Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy ni se inician/reintentan workflows manuales. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- La validación de CI automática del commit funcional/documental queda sujeta a los workflows que se disparen por el push; no se anticipa un resultado hasta consultarlos.


### Hito 090 — cierre de CI automática (21/12/2026)

- Commit funcional/documental validado: `22b4103163208f3fd596e067d7a0188d4bd64fb9`. Los ocho workflows automáticos asociados finalizaron `completed/success`; se consultaron sus jobs y pasos:
  - `50933342746` — Prepare reproducible npm lockfile (push).
  - `50933342748` — Reproducible npm and Dockerfile contract (push).
  - `50933351300` — Anonymous preview, commercial landing and partner portal checks.
  - `50933351333` — Render queue, supervisor and PostgreSQL integration tests.
  - `50933351298` — Migration-chain 001–042 + 044–049 (043 excluida).
  - `50933351306` — Private memorial audio validation helpers.
  - `50933351296` — Read-only memorial video inventory tests.
  - `50933351321` — Docker runtime contract checks (sin ejecución de contenedores).
- La suite principal ejecutó **275 pruebas: 275 aprobadas, 0 fallidas y 0 omitidas**. TypeScript estricto pasó. ESLint finalizó con 0 errores y 3 advertencias preexistentes por elementos `<img>` en componentes ajenos al cambio.
- El workflow de PostgreSQL/cola ejecutó integración sobre infraestructura desechable; la cadena de migraciones se aplicó y verificó en PostgreSQL desechable, no en Supabase remoto. El contrato Docker fue estático y no ejecutó contenedores. Los tests de fuente/UI no equivalen a E2E de navegador ni a una prueba de signed URLs contra Storage remoto.
- Estado final: rama `chore/reproducible-npm-lock` en `22b4103163208f3fd596e067d7a0188d4bd64fb9`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft, sin merge y mergeable. Compare: 857 commits adelante / 2 atrás; merge base `87d1da1f2020076445e424382187ba60b87caac8`.
- Sin deploy, merge, migraciones remotas ni escrituras remotas Supabase/Storage. Render y AutoDeploy sin cambios. No se iniciaron ni reintentaron workflows manualmente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.

## Hito 091 — administración de video publicado desde el espacio del titular

- Se cierra la discontinuidad del panel de video en el asistente de una orden paga: después de publicar, el panel seguía ofreciendo controles de configuración/carga de pistas y generación que las APIs de render/audio rechazan para un homenaje publicado. El estado del video se podía consultar, pero no se ofrecía la reproducción privada desde el espacio del titular.
- El panel ahora recibe el estado de publicación y el slug verificado del homenaje. En publicaciones oculta las opciones de voz/música, la gestión de pistas privadas y el botón de generar/reintentar render; también evita consultas de pistas de audio y protege las funciones de carga/retiro ante llamadas accidentales.
- El estado de la cola y la reconciliación Realtime se mantienen visibles. Cuando el trabajo está completado, el titular dispone del reproductor MP4 privado ya existente, que solicita una URL firmada temporal al endpoint por slug. Se conserva la comprobación de sesión, titularidad, pago y plan; la URL continúa fuera de SSR, caché PWA y almacenamiento persistente. El reintento de la subida privada a YouTube se mantiene como acción de recuperación de entrega, no como edición del contenido.
- Se agrega una prueba de contrato para el modo publicado, el paso de identidad/estado desde la página del dashboard, el ocultamiento de mutaciones de audio/render y la reproducción privada.
- Alcance sin migraciones ni dependencias nuevas. No se aplican cambios remotos Supabase/Storage, no se despliega, no se mergea PR #1, no se modifica Render/AutoDeploy y no se inicia ni reintenta CI manualmente. El Prompt Maestro de Mejoras Futuras permanece intacto y fuera de ejecución.
- La validación CI automática de este commit queda pendiente de consulta; no se anticipan resultados.

### Hito 091 — corrección de compatibilidad del editor de borradores

- La primera CI automática del Hito 091 señaló que RenderMemorialPanel también se monta desde EditMemorialForm, además de la página de la orden paga. Al incorporar el slug como dato necesario para el reproductor privado, esa llamada secundaria quedó sin la propiedad y TypeScript estricto la rechazó.
- Se corrige la llamada del editor privado para pasar memorial.slug; se amplía la prueba de contrato para cubrir ambos puntos de montaje (editor de borrador y asistente de orden). No cambia el acceso: los borradores mantienen published=false por defecto y el endpoint de reproducción sigue exigiendo homenaje publicado y titular autenticado.
- Los workflows automáticos iniciales 50939561646 (Render audio mix tests) y 50939561661 (Private memorial audio validation helpers) fallaron únicamente en el paso TypeScript por esta propiedad faltante; sus pruebas posteriores quedaron omitidas por el fallo temprano. Se deja que el nuevo commit active la validación automática completa, sin iniciar ni reintentar workflows manuales.

### Hito 091 — alineación de privacidad y cierre de CI (21/12/2026)

- Se alinea el enlace firmado del MP4 privado con el Blueprint V6.1: TTL de **60 segundos**, en lugar de 15 minutos. La URL solo se solicita por acción del titular, permanece en memoria del componente, se renueva a demanda y se entrega con `private, no-store` y `Vary: Cookie`; no se persiste en SSR, caché PWA, localStorage ni Service Worker.
- Se reemplaza la prueba que exigía un enlace más largo que el render (incompatible con el TTL de seguridad especificado) por una regresión que exige 60 segundos y renovación manual. Se conserva la verificación de titularidad, pago, plan, publicación y path exacto del job.
- Se actualiza el contrato de UI de audio para reflejar el comportamiento implementado: sin catálogo si el latch está cerrado o el homenaje está publicado; sin upload ni retiro en modo publicado. El editor secundario recibe el slug y el panel permanece de solo lectura después de publicar.
- La CI automática del commit previo había fallado únicamente en `Private memorial audio validation helpers`, en la aserción de UI obsoleta; TypeScript, contratos de audio API/handler, pruebas de validación y los otros workflows asociados habían pasado. Se actualizan ambos contratos y se espera la nueva CI automática.
- No se agregan dependencias ni migraciones. No se aplican migraciones ni se realizan escrituras remotas Supabase/Storage, no se crean buckets ni se cargan archivos, no se activan release latches, no se despliega ni se mergea PR #1. Render AutoDeploy permanece OFF. El Prompt Maestro de Mejoras Futuras no se lee, ejecuta ni modifica.
- Validación pendiente de la CI automática del nuevo commit; no se declara verde antes de consultar workflows, jobs y pasos.

### Hito 091 — corrección final de contrato de TTL (21/12/2026)

- La revisión de la nueva suite detectó que una segunda aserción histórica todavía exigía `15 * 60`, aunque el helper y la prueba de renovación ya se habían alineado a 60 segundos. Se actualiza esa expectativa restante a 60 segundos para que todas las regresiones coincidan con Blueprint V6.1.
- No cambia código de acceso ni se amplía la duración del enlace. La corrección es exclusivamente de contrato automatizado y documentación append-only; CI automática pendiente.

### Hito 091 — cierre de CI automática (21/12/2026)

- Commit funcional y contractual validado: `ae8677352a6527333f45e6e49bfee7bbfb607544`. Los ocho workflows automáticos asociados finalizaron `completed/success` y se consultaron jobs/pasos:
  - `50940504026` — Prepare reproducible npm lockfile (push).
  - `50940504080` — Reproducible npm and Dockerfile contract (push).
  - `50940511557` — InMemori migrations 001–042 + 044–049, excluyendo 043 (PostgreSQL desechable).
  - `50940511621` — Render queue, supervisor and PostgreSQL integration tests.
  - `50940511669` — Private memorial audio validation helpers; TypeScript, validación, API, handler inyectado y contratos UI todos SUCCESS.
  - `50940511709` — Read-only memorial video inventory tests.
  - `50940511563` — Docker runtime contract checks, sin ejecución de contenedores.
  - `50940512350` — Anonymous preview, commercial landing and partner portal checks; TypeScript, suite de aplicación y ESLint SUCCESS.
- La CI confirmó el TTL de 60 segundos y las aserciones corregidas para el catálogo de audio. Las pruebas PostgreSQL se ejecutaron en contenedores/base desechables; no equivalen a migraciones ni Storage remoto. No hubo E2E con proveedor Storage real.
- Estado Git: `chore/reproducible-npm-lock` en `ae8677352a6527333f45e6e49bfee7bbfb607544`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. PR #1 sigue abierto, Draft y sin merge.
- Hallazgo de configuración: la API de ramas reporta `main.protected=false` y la colección de rulesets del repositorio está vacía. No se modificó `main`; la integración GitHub disponible no permite administrar branch protection. Requiere corrección desde Settings de GitHub antes de considerar cumplida la protección exigida.
- Sin despliegues, merge, migraciones ni escrituras remotas Supabase/Storage, creación de buckets, cargas de archivos, activación de release latches ni cambios Render. Render AutoDeploy permanece OFF. El Prompt Maestro de Mejoras Futuras no fue ejecutado ni modificado.


## Hito 092 — administración global de planes y precios (22/12/2026)

- Se construye el módulo Planes y precios en el Centro de Administración global. Permite consultar el catálogo y modificar únicamente `price_ars` de un plan, con confirmación de impacto limitada a nuevas órdenes.
- Se incorpora `GET/PATCH /api/admin/plans`, validación Zod, permiso global en servidor y RPC transaccional `admin_update_plan_price`. La RPC vuelve a validar el grant global activo, bloquea la fila del plan, limita el precio y registra auditoría append-only con precio anterior y nuevo.
- Las órdenes existentes conservan su importe y snapshots; no se modifican pagos, comisiones, features ni condiciones de elegibilidad.
- Se añade migración 055 pendiente de revisión (sin aplicación remota) y prueba contractual dentro de `test:preview`. Validación CI pendiente al momento de este registro.
- Sin dependencias nuevas, escrituras remotas Supabase/Storage, migraciones remotas, despliegue, merge ni cambios Render/AutoDeploy. No se ejecuta ni modifica el Prompt Maestro de Mejoras Futuras.


### Hito 092 — cierre de CI automática (22/12/2026)

- Commit final validado: `bbb2e6f8188a5e0b70e5dfce5c000166ed6fca9f`. Los ocho workflows distintos finalizaron `completed/success`:
  - `50942691654` — Prepare reproducible npm lockfile.
  - `50942691702` — Reproducible npm and Dockerfile contract.
  - `50942708678` — InMemori migrations 001–042 + 044 + 055; la migración 055 se aplicó en PostgreSQL desechable y se verificaron existencia y permisos server-only de la RPC.
  - `50942708765` — Render queue, supervisor and PostgreSQL integration tests.
  - `50942708692` — Private memorial audio validation helpers.
  - `50942708801` — Anonymous preview, commercial landing and partner portal checks: **278 pruebas aprobadas, 0 fallidas**, TypeScript estricto y ESLint SUCCESS.
  - `50942708796` — Docker runtime contract checks, sin construir ni ejecutar contenedores.
  - `50942708685` — Read-only memorial video inventory tests.
- El workflow de migraciones se disparó también como ejecución duplicada por los eventos de la rama/PR: `50942691697` terminó igualmente `completed/success`; no se reintentó manualmente.
- La primera ejecución del contrato Docker había señalado que la nueva API faltaba en la matriz de seguridad (47 filas frente a 48 handlers). Se incorporó la ruta `/api/admin/plans` y se extendió la prueba de autorización; el contrato Docker posterior terminó SUCCESS.
- La primera ejecución de la comprobación SQL de 055 falló por el delimitador dollar-quoted truncado en el bloque de shell. Se corrigió a delimitador explícito `$plancheck$`; la nueva ejecución aplicó la migración y validó permisos correctamente.
- Estado Git final de este hito: `chore/reproducible-npm-lock` en `bbb2e6f8188a5e0b70e5dfce5c000166ed6fca9f`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- No se desplegó, no se fusionó PR, no se ejecutaron migraciones ni escrituras remotas Supabase/Storage, no se crearon buckets ni se cargaron archivos. Render/AutoDeploy permanecen sin cambios. El Prompt Maestro de Mejoras Futuras no fue leído, ejecutado ni modificado.


## Hito 093 — galería pública ampliable con visor accesible (22/12/2026)

- **Requisito Blueprint retomado:** la experiencia pública del memorial contempla galería fotográfica con Lightbox. La página pública ya mostraba la selección de fotos autorizadas en una grilla, pero no permitía ampliarlas ni recorrerlas sin salir del perfil.
- Se incorpora `PublicMemorialGallery`, conectada a `/m/[slug]`, que conserva la grilla de fotografías autorizadas y abre un visor modal sobre la misma página. Incluye navegación anterior/siguiente circular, contador visible, cierre por botón, clic en el fondo y tecla Escape, además de flechas izquierda/derecha.
- **Accesibilidad y responsive:** el visor expone `role=dialog`, `aria-modal`, nombres accesibles para sus controles, estado anunciado con `aria-live`, foco inicial en cerrar y controles táctiles de al menos 44 px. La imagen se adapta al alto disponible en móvil y escritorio.
- El componente recibe exclusivamente las URLs públicas ya derivadas de los paths presentes en la vista autorizada del memorial; no agrega consultas, endpoints, permisos, copias de Storage ni cambios de privacidad. La galería permanece vacía si el perfil no tiene fotografías autorizadas.
- Se agrega `tests/public-memorial-gallery.test.ts` a `test:preview`, verificando el montaje desde la página pública, el diálogo accesible, controles, teclado, contador y navegación.
- **CI pendiente** al registrar esta entrada; no se declara validado hasta comprobar los workflows del commit.
- Sin dependencias ni migraciones nuevas, sin escrituras/migraciones remotas Supabase/Storage, sin despliegue, merge, cambios Render/AutoDeploy ni ejecución/modificación del Prompt Maestro de Mejoras Futuras.


### Hito 093 — cierre de CI automática (22/12/2026)

- Commit funcional validado: `a5a5d045d7a7506536eeaebca369378b884ddfb9`. **11 ejecuciones automáticas** asociadas finalizaron `completed/success`:
  - `50944309833` — Prepare reproducible npm lockfile.
  - `50944309733` — Reproducible npm and Dockerfile contract.
  - `50944315539` — Anonymous preview, commercial landing and partner portal checks.
  - `50944315502` — Render queue, supervisor and PostgreSQL integration tests.
  - `50944315451` — Migrations 001–042 + 044 + 055, con 043 excluida.
  - `50944315430` y `50944309908` — Private memorial audio validation helpers (ejecuciones asociadas a eventos distintos).
  - `50944315459` — Docker runtime contract checks, sin ejecución de contenedores.
  - `50944315750` — Read-only memorial video inventory tests.
  - `50944309834` — Render audio mix tests.
  - `50944309721` — Private memorial audio SQL contract.
- El workflow principal de aplicación ejecutó **279 pruebas: 279 aprobadas, 0 fallidas**; TypeScript estricto y ESLint terminaron SUCCESS.
- PostgreSQL desechable aplicó las migraciones incluidas en la cadena y ejecutó **25 pruebas** de integración B2B, YouTube retry, condolencias públicas idempotentes, mutaciones atómicas de cápsulas y leases de recuperación de borradores. No se ejecutaron migraciones remotas.
- La CI del commit documental `c89e592b463cce8d7039d8867fbfc35922d61516` también terminó con sus ocho workflows `completed/success`: `50944378322`, `50944378204`, `50944378247`, `50944378361`, `50944378245`, `50944378184`, `50944371627` y `50944372429`.
- La suite de aplicación del commit funcional confirmó el nuevo test de galería dentro de las 279 pruebas. No se ejecutó E2E de navegador ni se verificó una sesión real de visitante; la validación es automatizada de aplicación/contrato.
- Estado final Git al registrar este cierre: rama `chore/reproducible-npm-lock` en `c89e592b463cce8d7039d8867fbfc35922d61516`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- Sin despliegue, merge, cambios en `main`, escrituras/migraciones remotas Supabase/Storage, cambios Render/AutoDeploy ni activación de release latches. El Prompt Maestro de Mejoras Futuras no fue leído, ejecutado ni modificado.


## Hito 094 — propósito explícito y estado vital en nuevos borradores (21/12/2026)

- Se inicia el corte vertical de la ampliación aprobada del Blueprint: InMemori debe admitir historias de personas y mascotas vivas, celebraciones, álbumes y legados, además de homenajes. La creación ya no presenta la muerte como requisito implícito.
- El formulario de creación incorpora selección explícita de propósito (homenaje, historia personal, perfil de mascota, álbum familiar, celebración o legado) y estado vital (vivo/a, fallecido/a o no especificado). La API valida ambos campos y los persiste al crear el borrador. No se infiere el estado desde las fechas ni se modifica mediante IA.
- La migración aditiva 056_story_purpose_and_life_status.sql agrega columnas con valores predeterminados compatibles con los registros existentes, restricciones CHECK e índice por titular/propósito/estado. Los nuevos borradores continúan privados (is_public=false, is_preview_draft=true); crear una historia no publica ni cambia permisos.
- La consulta del espacio del titular incorpora los dos atributos y se agrega una regresión de contrato para creación explícita y conservación del borrador privado.
- Alcance de este corte: la clasificación queda persistida al crear el borrador. La edición posterior de esos dos atributos y la adaptación de la vista pública /m/[slug] para presentar cada propósito con semántica adecuada quedan como continuación funcional; no se afirma completado el ciclo público de historias vivas.
- La migración 056 queda versionada, no aplicada a Supabase remoto. Sin escrituras remotas, Storage, despliegues, cambios Render/AutoDeploy ni merge. main permanece intacta; PR #1 sigue Draft. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- CI automática del commit funcional pendiente de cierre; no se anticipan resultados.


### Hito 094 — cierre de CI automática (21/12/2026)

- Commit funcional `8faa1033c1fe259cf8fc92144c62c4bbcb1fa717`: suite de aplicación **280/280 aprobadas, 0 fallidas**, TypeScript estricto y ESLint SUCCESS (3 advertencias preexistentes de imágenes, sin errores).
- La migración 056 se aplicó en PostgreSQL desechable en ambas ejecuciones del workflow de migraciones (`50945475197` y `50945482603`) y la comprobación verificó columnas `story_purpose` / `life_status` y sus restricciones CHECK. No se aplicó en Supabase remoto.
- Las nueve ejecuciones automáticas del commit final `e25ccd8c3770d55dafef900156a24ecc88574ee2` finalizaron `completed/success`: `50945475197`, `50945475263`, `50945475196`, `50945482633`, `50945482620`, `50945482618`, `50945482603`, `50945482587` y `50945482575`. Se incluyen eventos push y pull_request; las dos ejecuciones de migraciones son duplicadas por eventos y ambas pasaron.
- El workflow de migraciones incorpora desde este hito la aplicación y aserción de 056 en PostgreSQL desechable; migration 043 continúa excluida. El workflow Docker sigue siendo contractual/estático y no ejecuta contenedores.
- La validación cubre la persistencia del propósito/estado en el borrador privado. No cubre todavía edición de esos campos, proyección pública por propósito ni experiencia pública completa de perfiles vivos; quedan expresamente como continuación del recorrido.
- Estado Git al cierre documental: rama `chore/reproducible-npm-lock` en `e25ccd8c3770d55dafef900156a24ecc88574ee2`; `main` sin cambios en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge. Sin deploy ni escrituras remotas. El Prompt Maestro de Mejoras Futuras no se ejecutó ni modificó.


## Hito 095 — edición de historias y proyección pública por propósito (22/12/2026)

- Se completa el tramo de edición para borradores gratuitos privados: el editor carga y permite modificar story_purpose y life_status; la API valida ambos valores y actualiza exclusivamente registros del titular que continúan con is_preview_draft=true e is_public=false. El selector conserva los seis propósitos y tres estados vitales.
- La identidad de reintento idempotente de creación incorpora también propósito y estado vital. Un mismo slug con clasificación diferente ya no se confunde con una repetición idéntica; no se sobrescribe un borrador previo.
- La migración 057_public_story_purpose_projection.sql agrega el propósito explícito a las vistas pública interna y SECURITY INVOKER, solo para perfiles ya publicados y no revocados. La página /m/[slug] adapta etiqueta, metadata y apartados según el propósito; los datos del lugar de descanso y el libro de condolencias se reservan para homenajes, y las cápsulas se presentan en historias de legado.
- Privacidad por diseño: life_status no se incorpora a la proyección pública ni al HTML público. Permanece en la consulta autenticada del titular. La comprobación PostgreSQL falla si aparece en public.public_memorial_profiles. No se habilita publicación automática ni se cambian consentimientos o visibilidad.
- Se amplían las regresiones de edición e idempotencia y se agrega comprobación de migración 057 en el workflow PostgreSQL desechable. El flujo de publicación sigue usando los controles y consentimientos existentes; esta entrega solo añade el propósito público explícitamente seleccionado.
- No se aplicó ninguna migración a Supabase remoto, ni se hicieron escrituras remotas, cambios Storage, despliegues o cambios Render/AutoDeploy. main no se modifica; PR #1 permanece Draft y sin merge. El Prompt Maestro de Mejoras Futuras no se ejecuta ni modifica.
- Commit funcional de cierre: 0351efd8b358e547c5ce2c1dbc95c3c42663345a. La primera ejecución encontró dos fixtures de edición que aún no incluían los nuevos campos; se corrigieron y el comparador de idempotencia quedó reforzado antes del cierre CI.

### Hito 095 — cierre de CI automática

- Las ocho ejecuciones del commit funcional 0351efd8b358e547c5ce2c1dbc95c3c42663345a terminaron completed/success: 50949358805 (aplicación), 50949358822 (Render/PostgreSQL), 50949358836 (inventario de video), 50949358847 (contrato Docker), 50949358878 (cadena PostgreSQL y migraciones), 50949358881 (audio), 50949347631 (lockfile) y 50949347629 (npm/Docker contract).
- Suite de aplicación: 282 pruebas aprobadas, 0 fallidas. TypeScript estricto y ESLint terminaron SUCCESS.
- La migración 057 se aplicó en PostgreSQL desechable; se verificó que la vista pública expone story_purpose y no expone life_status. No se conectó ni escribió en Supabase remoto.
- Estado Git al registrar el cierre funcional: rama chore/reproducible-npm-lock en 0351efd8b358e547c5ce2c1dbc95c3c42663345a; main permanece en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 abierto, Draft y sin merge.


## Hito 096 — consentimiento independiente y revocable del estado vital (22/12/2026)

- Se incorpora una autorización separada del consentimiento general de publicación para exponer `life_status` (`alive` / `deceased`). El valor `not_specified` no se publica.
- La migración aditiva 058 agrega a `memorial_publications` un indicador desactivado por defecto, versión y fecha de consentimiento. La vista pública solo proyecta el estado vital cuando existe consentimiento específico vigente `inmemori-life-status-v1`; sin ese permiso el campo se devuelve como NULL.
- Se agregan RPCs SECURITY DEFINER limitadas a service_role. La activación bloquea la fila de la historia y exige titularidad, publicación activa y estado vital publicable. La revocación bloquea la fila, registra evento de auditoría y desactiva la proyección de forma transaccional.
- Se agrega API autenticada y acotada al titular para consultar, conceder y revocar el permiso. La UI del titular presenta el control independiente en historias ya publicadas y requiere confirmación antes de conceder o revocar. La página pública solo muestra la etiqueta de estado cuando la vista la autoriza.
- La migración 058 se incorpora al workflow de PostgreSQL desechable, con aserciones de columnas, proyección y privilegios de RPC. Se añade suite contractual de API, UI y vista pública.
- Alcance pendiente de validar por CI: compilación TypeScript/Next, tests de aplicación y aplicación secuencial de migración 058 en PostgreSQL desechable. No se considera cerrado hasta revisar todas las ejecuciones automáticas.
- No se aplicó migración a Supabase remoto, no hubo escrituras remotas ni cambios en Storage, Render o AutoDeploy. No se desplegó producción ni demo. `main` permanece intacta; PR #1 continúa Draft y sin merge. El Prompt Maestro de Mejoras Futuras no fue consultado, ejecutado ni modificado.
- Commit funcional inicial del Hito 096: `6daa77c81a473feab2de254ff2a34f5a53f8e77a`.


### Hito 096 — cierre de validación CI (22/12/2026)

- Suite de aplicación: **282/282 aprobadas, 0 fallidas**; TypeScript estricto y ESLint SUCCESS en workflow `50952892681`.
- Migración 058 aplicada secuencialmente en PostgreSQL desechable; las aserciones de proyección pública y privilegios service_role finalizaron SUCCESS en workflow `50952892692`. La vista solo entrega `life_status` cuando el consentimiento separado está activo y versionado.
- También finalizaron SUCCESS los workflows: `50952892617` (validación de audio), `50952892645` (Render queue/PostgreSQL), `50952892720` (inventario de video), `50952886179` (contrato npm/Docker), `50952886282` (lockfile reproducible), `50953062487` (contrato estático Docker) y `50953062439` (inventario de video sobre commit documental).
- Se corrigieron dos regresiones de contrato durante la validación: inclusión de la nueva ruta en ambas matrices de seguridad API y expectativa pública actualizada para permitir el estado vital únicamente con consentimiento separado. Las ejecuciones finales correspondientes terminaron SUCCESS.
- HEAD funcional/documental de cierre: `28afdc5039fbd56300803b6b9777271a02638675` en `chore/reproducible-npm-lock`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 continúa abierto, Draft y sin merge.
- La migración 058 queda versionada y probada solo en PostgreSQL desechable. No se aplicó a Supabase remoto; no hubo escrituras remotas, cambios de Storage, deploys ni cambios Render/AutoDeploy. El Prompt Maestro de Mejoras Futuras no fue consultado, ejecutado ni modificado.


### Hito 097 — consolidación de rutas dinámicas para habilitar el build de la plataforma — 21/12/2026

- Base verificada: HEAD `chore/reproducible-npm-lock` en `chore/reproducible-npm-lock`; main permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto y sin merge. Los workflows automáticos asociados al HEAD previo finalizaron SUCCESS.
- Se detectó un bloqueo concreto de compilación: Next.js no admite dos segmentos dinámicos hermanos con nombres distintos (`[id]` y `[memorialId]`) bajo `src/app/api/memorials`. El endpoint de placa QR del titular estaba aislado bajo el segundo segmento.
- Se consolida el endpoint en `src/app/api/memorials/[id]/qr-plate/route.ts`, reutilizando el segmento dinámico ya existente. Se conserva la autenticación del titular, comprobación de pago/plan, validación geométrica, almacenamiento privado y enlaces firmados de corta duración; solo se alinea el nombre del parámetro de ruta.
- Se actualiza el contrato de `tests/owner-qr-plate.test.ts` para leer la nueva ubicación. No se cambia la autorización ni se relajan las aserciones de titularidad, pago, privacidad o descarga.
- Se eliminó la ruta duplicada `src/app/api/memorials/[memorialId]/qr-plate/route.ts` al moverla a la ruta consolidada.
- Validación pendiente: CI automática sobre este commit. No se declara build exitoso hasta que GitHub Actions lo confirme.
- No se ejecutaron migraciones, escrituras remotas Supabase/Storage, Render, despliegues ni cambios AutoDeploy. No se modificó main ni se fusionó PR #1. El Prompt Maestro de Mejoras Futuras no se ejecutó ni se modificó.


## HITO 098 — Centro de Administración responsive y reconciliación del contrato QR — 22/12/2026

- Se revisaron Prompt Maestro V6 e Historiales Maestros antes de elegir el recorrido. La prioridad de interfaz se aplica al Centro de Administración, reutilizando sus secciones y operaciones reales sin introducir acciones simuladas ni ampliar privilegios.
- src/components/admin/AdminConsole.tsx sustituye la fila de pestañas que se envolvía en varias líneas por una composición de espacio de trabajo: navegación lateral persistente en escritorio, navegación horizontal desplazable y táctil en móvil, sección activa identificada mediante aria-current, y panel de contenido flexible. Se mantiene la paleta oficial, los componentes operativos y el filtrado por accessScope.
- Se añade una prueba contractual en tests/admin-console.test.ts para la distribución responsive, accesibilidad de navegación y adaptación móvil.
- Se cierra además la regresión de contrato detectada tras Hito 097: workers/tests/test_api_authorization_contract.py ahora verifica la ruta consolidada src/app/api/memorials/[id]/qr-plate/route.ts y el parámetro id; las matrices docs/API_SECURITY_MATRIX_HITO036.md y docs/API_SECURITY_MATRIX_HITO_036.md reflejan /api/memorials/[id]/qr-plate. No se cambian las comprobaciones de sesión, titularidad, pago, elegibilidad, Storage privado ni enlaces firmados.
- CI del HEAD final 23a913a7b95e03c3d82c8dc0766fb60409a173ac: ocho workflows automáticos completed/success: 51080002877 (contrato Docker estático, sin contenedores), 51080002961 (inventario de video read-only), 51080002985 (cadena PostgreSQL/migraciones), 51080003054 (aplicación), 51080003037 (validación de audio), 51080003089 (Render queue/PostgreSQL y geometría QR), 51079984013 (npm/Docker contract) y 51079983824 (lockfile reproducible).
- Suite de aplicación: 283/283 pruebas aprobadas, 0 fallidas; TypeScript estricto SUCCESS y ESLint SUCCESS (4 advertencias, 0 errores). PostgreSQL desechable aplicó la cadena de migraciones incluida y completó las aserciones; no se aplicó ninguna migración a Supabase remoto.
- La primera ejecución Docker del corte UI/contrato detectó la matriz de seguridad desactualizada. Se corrigió la expectativa de ruta y se actualizaron ambas copias de la matriz; la ejecución Docker final 51080002877 terminó SUCCESS. Las ejecuciones anteriores fallidas no se consideran validación final.
- Estado Git al cierre: chore/reproducible-npm-lock en 23a913a7b95e03c3d82c8dc0766fb60409a173ac; main permanece intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 sigue abierto, Draft y sin merge.
- Límite de entrega: la composición responsive está implementada en el repositorio y validada por CI, pero no está desplegada ni disponible todavía en la URL demo/producción. No se hicieron deploys, cambios Render/AutoDeploy, escrituras remotas Supabase/Storage, migraciones remotas ni cambios de main; no se inició manualmente ningún workflow. No se activaron release latches. El Prompt Maestro de Mejoras Futuras no se consultó, ejecutó ni modificó.


## HITO 099 — biblioteca personal de historias con búsqueda y filtros (22/12/2026)

- Se releen el Prompt Maestro V6 y los Historiales Maestros antes de seleccionar el siguiente corte. Se continúa el recorrido del espacio personal del usuario y se aplica la directiva de trabajo coordinado GitHub/Supabase/Render.
- GitHub: se incorpora `src/components/dashboard/StoryCollection.tsx`, componente cliente para la biblioteca personal. Añade búsqueda inmediata por nombre, propósito o slug; filtros por todas, borradores, publicadas y privadas; contador de resultados; estado vacío y acción para limpiar filtros. Cada tarjeta identifica el propósito de la historia (homenaje, historia personal, perfil de mascota, álbum familiar, celebración o legado), su categoría y estado de visibilidad.
- Se integra la biblioteca en `src/app/dashboard/page.tsx`: la navegación y la sección pasan de “Mis homenajes” a “Mis historias”, y se conserva el acceso a creación, vista previa privada, edición, perfil público y administración de historias.
- Se trasladan las tarjetas y controles asociados al componente de biblioteca sin cambiar los contratos existentes: gestión familiar, cápsulas del tiempo, condolencias y placas QR continúan condicionadas por publicación, orden pagada verificada y elegibilidad del plan. No se habilitan acciones nuevas de publicación ni se modifica la visibilidad de registros.
- `tests/dashboard-workspace.test.ts` amplía la cobertura contractual para navegación, búsqueda, filtros, propósitos y conservación de los controles existentes.
- Supabase: se reutilizan `story_purpose`, `life_status`, `is_preview_draft`, `is_public`, `published_at` y las consultas autenticadas ya existentes. Este corte no requiere columnas, RPC, políticas RLS ni migraciones nuevas; por ello no se prepara una migración redundante ni se realizan escrituras remotas.
- Render: se revisa `render.yaml`; el corte es una mejora del dashboard Next.js y no requiere alterar workers, health checks, variables, procesos ni infraestructura. No se modifica el servicio remoto, AutoDeploy ni se despliega.
- Commits de implementación: `8388cfdccfe0c79f6d597daac01d2effe725f697` (biblioteca), `f9940fd998fafc0f97699775c2be007e980a4ed9` (integración) y `211639ebf3f620230b39dc4c8fdb156c4a1ecc40` (prueba contractual). CI automática observada al registrar el hito: en cola/en curso; no se declara aprobada hasta consultar sus resultados finales.
- Restricciones respetadas: rama `chore/reproducible-npm-lock`; `main` sin cambios; PR #1 abierto, Draft y sin merge. Sin deploy, cambios Render/AutoDeploy, escrituras/migraciones remotas Supabase/Storage, secretos, recursos pagos ni ejecución manual de workflows. No se consulta, ejecuta ni modifica el Prompt Maestro de Mejoras Futuras.
- Estado de entrega: interfaz y comportamiento de búsqueda/filtro implementados en GitHub; validación automática pendiente; no desplegado ni visible todavía en demo/producción.


### Hito 099 — ajuste de compatibilidad TypeScript y CI en curso

- La CI automática sobre el primer corte del Hito 099 detectó un error TS2802: el target TypeScript del proyecto no admite iteración directa de `Set` en JSX. Se reemplazó el spread de ambos conjuntos de IDs por `Array.from(...)` al pasar las propiedades a `StoryCollection`; se añadió una aserción contractual para evitar la regresión.
- Corrección de implementación: `91c4b5da4bc40edd225730e0a94f2859c5b1fd12`. Prueba contractual: `f35eba9dffbb3b72e102ba4c7dc4e6a0301a68e6`.
- La ejecución que detectó TS2802 corresponde al commit anterior a la corrección; no debe usarse como resultado de validación del estado corregido. Las ejecuciones automáticas posteriores al último commit deben finalizar antes de declarar el hito validado. No se ejecutaron pruebas ni workflows manualmente.


### Hito 099 — adaptación de prueba de placa QR tras extraer las tarjetas

- La CI de aplicación confirmó que TypeScript estricto pasó después de reemplazar la iteración de `Set`; la suite encontró una prueba previa de placa QR que inspeccionaba exclusivamente el dashboard y asumía que `OwnerQrPlatePanel` seguía montado directamente allí.
- Se actualizó `tests/owner-qr-plate.test.ts` para verificar el montaje y la condición de pago dentro de `StoryCollection`, donde ahora residen las tarjetas. Se conserva la comprobación de titularidad, pago verificado y borrador no publicado; no se alteró la API ni el control de acceso.
- Commit correctivo: `48bf25b725fde942c32d6c244a8a3e04392ea4a8`. La validación del commit corregido queda pendiente de las ejecuciones automáticas; no se reintentó ningún workflow manualmente.


### Hito 099 — cierre de validación automática (22/12/2026)

- Las **ocho ejecuciones automáticas** del estado final `9c996ee27cf2af9021b5f6feb0b9e14ff27d8f74` finalizaron `completed/success`: `51083066738` (aplicación), `51083066778` (Render queue/supervisor/PostgreSQL), `51083066854` (cadena de migraciones en PostgreSQL desechable), `51083066903` (contrato Docker estático, sin ejecución de contenedores), `51083066819` (audio privado), `51083066895` (inventario MP4 read-only), `51083048774` (npm/Docker contract) y `51083048792` (lockfile reproducible).
- Suite de aplicación: **283/283 pruebas aprobadas, 0 fallidas**. TypeScript estricto SUCCESS. ESLint SUCCESS con **4 advertencias y 0 errores**; las advertencias corresponden a reglas/archivos preexistentes ajenos al componente nuevo.
- La cadena PostgreSQL desechable aplicó las migraciones versionadas y completó las aserciones de RLS, Storage, proyección pública y consentimiento; el workflow Render/PostgreSQL completó integración de cola, supervisor, concurrencia y geometría QR. Estas pruebas no se conectaron a Supabase remoto.
- El primer corte tuvo dos regresiones detectadas por CI y corregidas antes del cierre: iteración directa de `Set` incompatible con el target TypeScript, y una prueba QR que aún buscaba el panel en la página anterior en lugar de la nueva biblioteca. Los resultados fallidos intermedios no se contabilizan como validación final.
- Estado Git final: `chore/reproducible-npm-lock` en `9c996ee27cf2af9021b5f6feb0b9e14ff27d8f74`; `main` permanece intacta en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge.
- La biblioteca está implementada y validada en CI, pero no desplegada ni visible en la URL demo/producción. Sin cambios remotos Supabase/Storage, sin modificaciones Render/AutoDeploy, sin despliegue, sin merge y sin workflows manuales.


### Decisión de autorización operativa — Supabase y Render reales — 22/12/2026

El usuario otorgó autorización expresa para ejecutar los cambios necesarios en los recursos reales existentes de Supabase y Render a fin de entregar InMemori 1.0 funcional y completa. Esto habilita, cuando sea necesario, aplicar migraciones y realizar escrituras/configuraciones en Supabase (incluidos Auth, RLS, Storage, Realtime, RPC y Edge Functions), y modificar configuración, servicios, workers, variables/secretos seguros y desplegar en Render. Esta decisión sustituye las prohibiciones remotas anteriores de esos proveedores. Continúan vigentes el costo cero/planes gratuitos, la prohibición de crear infraestructura alternativa o incurrir en cargos, la protección de datos y los controles de seguridad. Si una operación no puede demostrarse segura y gratuita, se pausa únicamente esa operación. La autorización no incluye modificar main ni fusionar PR #1, que siguen requiriendo permiso específico.


## Hito 100 — Integración remota y publicación de vista previa (22/12/2026)

- Supabase remoto `sxarcjyqrvxbpudgahat`: aplicadas en secuencia las migraciones versionadas 045–058. La tabla de historial confirma 14 nuevas migraciones; verificados columnas de propósito/estado vital, consentimiento revocable, tablas de liquidación B2B y RPC de administración. Cero publicaciones activas al verificar; no se modificaron registros de historias.
- Render workspace `InMemori`: servicio existente `inmemori-demo-preview`, plan Free, rama `chore/reproducible-npm-lock`. Deploy del HEAD `c934333862326e723abbf99292f7fea64937d8c3` compiló correctamente y Next.js inició. Se configuraron variables públicas de Supabase y URL de aplicación; AutoDeploy permanece OFF.
- Falta verificación HTTP del deploy actualizado y provisión privada de `SUPABASE_SERVICE_ROLE_KEY`, no recuperable mediante las herramientas de conexión actuales. No se imprime ni se sustituye por una clave pública.
- Servicio Render principal en `main` intacto; `main` de GitHub intacta; PR #1 abierto/Draft/sin merge. Sin infraestructura nueva ni costos adicionales.


### Cierre de despliegue — Hito 100

Render informó `dep-dcl90ec0916s73d8r3h0` en estado `live`; los logs del servicio muestran Next.js `Ready` tras `npm start`. No fue posible confirmar respuesta HTTP desde el lector externo, por lo que queda pendiente la prueba manual desde navegador. Falta configurar en Render el secreto privado `SUPABASE_SERVICE_ROLE_KEY` para operaciones server-side privilegiadas.


## HITO 101 — verificación de acceso, Auth y mínimo privilegio (22/12/2026)

- Estado Git verificado antes de actuar: rama `chore/reproducible-npm-lock` en `3f5f84dbded116cb7e211af2c3307d23eaea2024`; `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft y sin merge, con head `3f5f84dbded116cb7e211af2c3307d23eaea2024`. No se modificó `main`, no se fusionó el PR.
- Relectura de Prompt Maestro V6 e Historiales Maestros realizada sobre la rama antes de continuar. Se mantuvieron fuera de alcance el Prompt Maestro de Mejoras Futuras y sus iniciativas.
- Auth en GitHub: las pantallas `/login`, `/register`, `/forgot-password` y `/reset-password` comparten `AuthExperienceShell`. `AuthForm` ejecuta `signUp` y `signInWithPassword` desde el cliente Supabase público; recuperación ejecuta `resetPasswordForEmail` y `updateUser`; `/auth/callback` intercambia el código por sesión y aplica `safeAuthNextPath` para limitar redirecciones. El registro no permite seleccionar privilegios administrativos.
- Mínimo privilegio: `middleware.ts` valida la sesión con `auth.getUser()` y el cliente anónimo/publicable; `src/lib/supabase/server.ts` usa sesión/cookies y clave publicable; el dashboard consulta perfil, historias y órdenes con el cliente autenticado y filtros por `auth.uid()`. No se incorporó `SUPABASE_SERVICE_ROLE_KEY` a pantallas ni al flujo ordinario de login/registro/recuperación/dashboard.
- Supabase real `sxarcjyqrvxbpudgahat`: estado `ACTIVE_HEALTHY`; historial remoto confirmado hasta `20261222145721` (migración de consentimiento explícito de estado vital). Se consultaron las políticas RLS activas: perfiles se leen/actualizan por `id = auth.uid()`; órdenes se leen por titular y solo permiten insertar borradores propios; historias permiten lectura pública únicamente para historias publicadas y lectura/edición del titular, con inserción restringida a borradores privados. El trigger `profiles_account_type_guard` bloquea cambios de rol por usuarios no propietarios; `handle_new_user` crea el perfil desde el alta de Auth con rol `user` por defecto (administrador solo mediante configuración interna).
- La clave de servicio se conserva únicamente para operaciones que no tienen una sesión autenticada equivalente: borradores anónimos con token propio y Storage privado, limpieza/reconciliación de esos borradores, transferencias privilegiadas y operaciones administrativas globales. Esas rutas fallan cerradas si falta la clave; no se debilitaron RLS ni se sustituyó el secreto por la clave pública. No se creó una migración redundante ni se hicieron escrituras de datos remotos.
- Render real: servicio existente `inmemori-demo-preview`, workspace `InMemori`, plan `free`, una instancia, rama `chore/reproducible-npm-lock`, AutoDeploy `off`. El deploy `dep-dcl90ec0916s73d8r3h0` permanece `live` sobre el código de `c934333862326e723abbf99292f7fea64937d8c3`; logs confirman `npm start` y Next.js `Ready`. Las variables de entorno expuestas por el listado incluyen URL y claves publicables de Supabase, pero no `SUPABASE_SERVICE_ROLE_KEY`; el conector no permite recuperar ni provisionar ese secreto desde Supabase. No se imprimieron secretos ni se alteró el servicio.
- CI automática observada sobre el HEAD `3f5f84dbded116cb7e211af2c3307d23eaea2024`: seis workflows completados con `success`, incluidos `Anonymous preview, commercial landing and partner portal checks`, validación de migraciones/seguridad, integración Render/cola/PostgreSQL, contratos Docker estáticos, audio privado e inventario de video. Existen pruebas contractuales `tests/auth-experience.test.ts` y `tests/auth-recovery.test.ts`; la suite preview incluye la segunda. Estas pruebas son estáticas/contractuales y no equivalen a un alta real con correo, login real ni recuperación real.
- Límite de verificación: el lector HTTP no pudo acceder a la URL Render desde las herramientas disponibles y no se creó ni eliminó una cuenta de prueba real ni se envió un correo de recuperación. Por ello no se declara completada la prueba E2E real de Auth ni el smoke test HTTP. El despliegue está `live`, pero la operatividad integral de los recorridos no queda certificada por el estado del proceso.
- Resultado Hito 101: el recorrido Auth ordinario ya está implementado con cliente publicable y RLS; las comprobaciones estáticas automáticas pasan y las políticas reales fueron inspeccionadas. Pendientes operativos: smoke test HTTP desde navegador y prueba real de Auth con una cuenta/correo de prueba controlado; provisionar `SUPABASE_SERVICE_ROLE_KEY` privadamente en el servicio Render solo para habilitar los recorridos anónimos/admin que sí requieren privilegios. Sin cambios de código, migraciones, datos, secretos, costos ni recursos en este hito.


## HITO 102 — creación de historia y apertura inmediata de vista previa privada (22/12/2026)

- Estado inicial verificado: rama `chore/reproducible-npm-lock` en `4852be20b63ca83c82e04ace2d9f591f828a3f20`; `main` en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 abierto, Draft y sin merge. Se releen primero Prompt Maestro V6 e Historiales Maestros. No se consultó ni modificó el Prompt Maestro de Mejoras Futuras.
- Corte P0 seleccionado: completar el último paso visible del alta de historia gratuita autenticada. Antes, el formulario creaba el borrador, refrescaba el dashboard y lo dejaba al usuario localizar la tarjeta y abrir la vista previa manualmente. Ahora valida que el POST devuelva `memorial.id`, muestra confirmación y navega directamente a `/dashboard/memorials/[id]/preview`. Si el servidor no confirma el ID, informa que debe revisar “Mis historias” antes de reenviar, para evitar duplicados.
- Privacidad y autorización: el endpoint existente `POST /api/memorials` mantiene sesión Supabase autenticada, inserción con `user_id` del usuario, `is_public=false` y `is_preview_draft=true`; conserva la reconciliación idempotente ante reintento por respuesta perdida. No se modificaron RLS, roles, publicación, pagos ni permisos. No se requiere `SUPABASE_SERVICE_ROLE_KEY` para este recorrido.
- Prueba contractual añadida en `tests/dashboard-workspace.test.ts`: verifica la navegación a la vista previa, la confirmación del ID, los flags de borrador privado/no publicado y la reconciliación idempotente existente. Commits de código: `b62e4bba3ae68ba463c0c101b3282e91590e839a`; prueba: `5c0d6a99a56b22bce896086440c9b079fa2d099c`.
- CI automática sobre el commit final de código `5c0d6a99a56b22bce896086440c9b079fa2d099c`: ocho workflows `completed/success`: `51092189824` (aplicación, Wizard, comercial y biografía IA; TypeScript estricto y ESLint incluidos), `51092189715` (Render queue/supervisor/PostgreSQL), `51092189651` (migraciones y seguridad en PostgreSQL desechable), `51092189701` (validación de audio privado), `51092189836` (inventario de video read-only), `51092189864` (contratos Docker estáticos, sin ejecución de contenedores), `51092174000` (contrato npm/Docker) y `51092174029` (lockfile reproducible). No se inició manualmente ningún workflow.
- Supabase real `sxarcjyqrvxbpudgahat`: verificado `ACTIVE_HEALTHY`; historial de migraciones hasta `20261222145721`, incluida la proyección de propósito y consentimiento de estado vital. No se requiere DDL, migración ni escritura remota para este corte: se reutiliza la inserción autenticada y RLS existente. No se cambiaron datos, Auth, Storage ni secretos.
- Render real: servicio existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), workspace InMemori, plan Free, una instancia, AutoDeploy OFF, URL `https://inmemori-demo-preview.onrender.com`. Deploy manual autorizado `dep-dcl96r4s728c73ehrtfg` sobre commit `5c0d6a99a56b22bce896086440c9b079fa2d099c`; evento `deploy_ended` confirmó `succeeded`, y logs confirman `npm start` y Next.js `Ready`. No se cambió AutoDeploy, variables ni servicio principal.
- El build reportó cuatro advertencias ESLint (uso de `img` y dependencia de `useEffect` en archivos existentes) y el resumen de `npm ci` señaló 7 vulnerabilidades de dependencias (1 moderada, 5 altas y 1 crítica). No se ejecutó `npm audit fix` ni se actualizaron dependencias automáticamente; se registra como trabajo de seguridad separado para identificar paquetes/rutas afectadas sin introducir cambios incompatibles.
- Límite de prueba: el lector HTTP disponible no pudo acceder a la URL pública ni a `/api/health`. Por tanto, no se declara smoke test HTTP ni E2E real de registro/creación/preview. Render confirmó deploy exitoso y proceso Ready, pero no se ha observado aún una creación real desde navegador autenticado.
- La ausencia de `SUPABASE_SERVICE_ROLE_KEY` continúa afectando únicamente rutas anónimas/privilegiadas que la requieren; no bloquea este recorrido autenticado ni se sustituyó el secreto por la clave pública.
- Restricciones: `main` intacta; PR #1 abierto, Draft y sin merge; sin nuevos recursos, planes pagos, costos, cambios destructivos ni secretos expuestos. El servicio principal Render no se modificó.


## HITO 103 — UI guiada de creación de historias y saneamiento de dependencias Next.js (22/12/2026)

- Estado inicial: se releyeron Prompt Maestro V6 e Historiales Maestros en la rama `chore/reproducible-npm-lock`, partiendo del HEAD solicitado `f6981bfe49b4826c5399dd076ad7f8748f7c8df4`. `main` permaneció en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 siguió abierto, Draft y sin fusionar. No se consultó ni modificó el Prompt Maestro de Mejoras Futuras.
- Recorrido UI-first: el formulario autenticado de creación ahora presenta una cabecera guiada, progreso reactivo de datos esenciales, estado explícito de borrador privado, secciones de identidad/enlace/recuerdos y una vista previa viva que refleja nombre, categoría, propósito, epitafio y slug. Se conserva la navegación automática del Hito 102 hacia la vista previa privada tras guardar con éxito. No se altera publicación ni visibilidad.
- Seguridad de dependencias: `next` y `eslint-config-next` pasan de 14.2.35 a 15.5.31; `zod` pasa a 4.6.7; PostCSS se fija a `^8.5.23` con override coherente y rango directo actualizado. El lockfile se regeneró mediante el workflow automático existente. No se usó `npm audit fix --force`.
- Auditoría: el baseline de npm ci reportaba 7 vulnerabilidades (1 crítica, 5 altas, 1 moderada). La actualización de Next redujo el resultado a 3; el parche de PostCSS y la actualización mayor de Zod eliminaron los avisos restantes. El informe automático `npm audit --json` en CI terminó con `info=0, low=0, moderate=0, high=0, critical=0, total=0`; el build final de Render también informó `found 0 vulnerabilities`.
- Compatibilidad Next.js 15: se migraron los accesos a `cookies()` a `await cookies()`; los 26 handlers API con segmentos dinámicos ahora reciben `params: Promise` y esperan los valores; las seis páginas dinámicas esperan `params`; y las cinco páginas que reciben `searchParams` esperan esa promesa. Se ajustó el adaptador del handler de audio para mantener el contrato interno existente. Se actualizaron pruebas estáticas de contratos sin reducir las comprobaciones de propiedad/autorización.
- Compatibilidad Zod 4: se reemplazó la configuración antigua `errorMap` en los dos esquemas de consentimiento por la opción `error`; no se modificaron reglas de validación ni textos de consentimiento.
- CI automática final sobre el commit de código `c736f42997a0c41f146aba53d9451f96ad706bce`: 8/8 workflows `completed/success`: `51097743813` (TypeScript estricto, 289 pruebas y ESLint), `51097743622` (Render queue/supervisor/PostgreSQL), `51097744040` (migraciones/seguridad/precios), `51097743589` (audio privado), `51097743635` (inventario de video read-only), `51097743605` (contratos Docker estáticos, sin ejecutar contenedores), `51097723759` (contrato npm/Docker) y `51097723788` (lockfile reproducible). Resultado de la suite de aplicación: 289 pass, 0 fail. ESLint: 0 errores y 4 advertencias.
- Render real: servicio existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), plan Free, AutoDeploy OFF, sin cambios de variables ni recursos. Deploy final `dep-dcl9i5navr4c73f1an10` en estado `live`, sobre commit `c736f42997a0c41f146aba53d9451f96ad706bce`; build `bld-dcl9i5navr4c73f1an1g` completó con Next.js 15.5.31, compilación y chequeo de tipos correctos; logs confirman `npm start`, `Ready in 3.2s` y servicio live.
- Supabase real `sxarcjyqrvxbpudgahat`: estado `ACTIVE_HEALTHY`. No se ejecutaron migraciones ni escrituras remotas: este hito cambia dependencias, UI y compatibilidad Next; conserva la sesión autenticada, RLS y esquema existente. No se sustituyó ni se expuso `SUPABASE_SERVICE_ROLE_KEY`; continúa pendiente para las operaciones anónimas/privilegiadas que realmente requieren ese secreto.
- Límite de verificación: el lector HTTP externo no pudo acceder a la URL pública de Render. Por ello no se declara smoke test HTTP ni E2E de registro, creación y vista previa con una cuenta real. La evidencia de producción disponible es build/deploy exitoso, proceso Next.js Ready y auditoría npm en cero; falta observación de un recorrido real desde navegador autenticado.
- Estado final: HEAD de código `c736f42997a0c41f146aba53d9451f96ad706bce`; `main` intacta; PR #1 abierto/Draft/no merge. No se crearon recursos, no hubo costos ni se modificó el servicio principal.


## HITO 104 — Rediseño B2B, contraste y sistema visual responsive (22/12/2026)

- Solicitud: corregir el texto blanco casi invisible sobre fondo alabastro observado por el usuario en la sección «Programa de aliados · B2B» desde móvil; modernizar el diseño con referencias del sector y aplicar el cambio en la plataforma real.
- Investigación comparativa externa:
  - Everlum (https://www.dominaire.com/projects/everlum/everlum-app): dirección editorial, narrativa de vida y composición visual emocional.
  - Online-Tribute (https://www.online-tribute.com/overview): jerarquía clara, módulos configurables, dashboard responsive y acceso sencillo para familiares.
  - Keeper Memorials (https://www.mykeeper.com/): relación explícita entre homenaje online y placas QR físicas.
  - HonouredPages (https://www.honouredpages.com/): presentación cinematográfica y cuidada de historias y tributos.
  - La investigación se utilizó como referencia de patrones de diseño, no para copiar marca, textos ni activos protegidos.
- Diagnóstico raíz: tailwind.config.ts definía slate como un único color hexadecimal. Esa extensión reemplazaba la escala estándar y dejaba sin resolver utilidades usadas por la interfaz como bg-slate-950, text-slate-500, border-slate-200 y variantes con opacidad. En la sección B2B esto podía quitar el fondo oscuro y mantener el texto blanco, reproduciendo el contraste defectuoso de la captura.
- Corrección global: slate ahora conserva una escala completa 50–950 y un valor DEFAULT de marca #0F172A; se mantienen Alabastro #FAF9F6 y Dorado #D97706. Se restauran las utilidades Tailwind utilizadas por componentes y páginas existentes, incluidas variantes de opacidad.
- Rediseño de aliados en src/components/marketing/ModernLandingShell.tsx: hero oscuro de alto contraste con acentos dorados, composición editorial responsive, mensaje B2B jerarquizado, CTA principal/secundario con foco visible, panel visual QR → historia digital y tres tarjetas diferenciadas para marmolerías, funerarias y atribución transparente. Se conserva el flujo existente de navegación y creación de homenaje; no se altera autorización, comisiones ni lógica comercial.
- Commits de código en chore/reproducible-npm-lock: 4aa5ec3161462b3fbeed5c5ad478528c0a71990f (paleta Tailwind) y 88ecec3e629a15fe7d60340568003d0aec3d1d47 (rediseño B2B). main permanece en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc. PR #1 continúa abierto, Draft, sin merge; HEAD de rama a la hora de documentar: 88ecec3e629a15fe7d60340568003d0aec3d1d47.
- Render: servicio existente inmemori-demo-preview (srv-dck6kp61egvs73dm393g), plan Free, AutoDeploy OFF. La variable SUPABASE_SERVICE_ROLE_KEY ya aparece en el inventario de nombres de variables (nunca se leyó ni expuso su valor). Deploy anterior dep-dcla1tuk1f9s73foonm0 del commit documental Hito 103 terminó live. Deploy del rediseño dep-dcla616q1p3s73eloej0, commit 88ecec3e629a15fe7d60340568003d0aec3d1d47, se inició manualmente y su build compiló Next.js 15.5.31 correctamente; completar y verificar el estado final del deploy antes de declarar la interfaz publicada.
- CI GitHub consultada para el commit 88ecec3e629a15fe7d60340568003d0aec3d1d47: en la consulta inicial todavía no había runs ni estados asociados. No declarar CI verde por esta evidencia.
- Supabase: no se realizaron migraciones ni escrituras remotas; el cambio es de interfaz/configuración Tailwind. No se crearon recursos, no se modificó el servicio principal, no hubo costos ni se tocó main.
- Verificación visual pendiente: el lector externo no proporcionó una inspección de navegador de la página desplegada. Se solicita al usuario recargar la sección «Aliados» para confirmar la apariencia en su dispositivo; la compilación no sustituye la inspección visual real.


### Verificación final del Hito 104
- El deploy del código de interfaz dep-dcla616q1p3s73eloej0 terminó en estado live el 22/12/2026; build bld-dcla616q1p3s73eloejg terminó succeeded, npm ci reportó 0 vulnerabilidades, compilación Next.js 15.5.31 exitosa, proceso npm start y Ready in 3.1s.
- GitHub Actions asociadas al commit de código 88ecec3e629a15fe7d60340568003d0aec3d1d47: seis workflows consultados completados con conclusión success, incluyendo pruebas de landing/preview anónimo/portal de aliados, contratos de audio privado, inventario de video, migraciones/seguridad, queue/supervisor/PostgreSQL y contratos de runtime Docker (sin ejecución de contenedores).
- El estado live acredita que Render sirve el nuevo commit; no equivale a inspección visual automatizada del navegador. El usuario debe abrir el menú móvil y seleccionar «Aliados» para ver la sección rediseñada. El lector web externo no pudo abrir la URL, por lo que no se declara screenshot/smoke visual independiente.
- HEAD documental final de rama/PR #1: 69a89f87a45ed45c7c3b9771fed9ab1ab0864ade; main sigue intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc; PR #1 abierto, Draft y sin merge.


## HITO 105 — Dirección artística distintiva para Inicio (22/12/2026)

- Solicitud basada en cuatro capturas móviles del usuario: el Hito 104 mejoró la legibilidad, pero la interfaz seguía pareciendo una plantilla clásica, con colores y módulos poco cohesionados. Se solicita una marca con más personalidad y diseño competitivo.
- Investigación actualizada de plataformas del sector:
  - Keeper Memorials: narrativa del homenaje, contenido multimedia y conexión directa entre memorial digital y placa QR. https://www.mykeeper.com/
  - Online-Tribute: temas personalizables, módulos de historias/fotos/árbol familiar y dashboard móvil. https://www.online-tribute.com/overview
  - Memoreva: biografía, línea de vida, fotos, vídeos, voz, mensajes y QR permanente. https://www.memoreva.com/en/
  - Life's QR: recorrido claro de placa física → creación del tributo → compartir recuerdos. https://lifesqr.com/
  - Legacy in Memoriam: demostración del producto con QR, vista previa y acabados físicos. https://www.legacyinmemoriam.com/
- Decisión de dirección artística: abandonar la combinación anterior de azul-negro + amarillo brillante + beige/gris + tarjetas blancas repetidas. Nueva paleta coherente y cálida: tinta profunda #17232B, marfil #F7F1E7, piedra #F4F0E8, cobre #A66B4B y champagne #D9B88A; verde apagado queda reservado a estados semánticos, no como acento decorativo.
- Rediseño de Inicio en src/components/marketing/ModernLandingShell.tsx: hero editorial asimétrico, tipografía display de gran escala, jerarquía emocional, panel QR enmarcado, detalles concéntricos, CTA redondeados, banda de identidad y secciones editoriales numeradas. Se reemplazó el patrón de tres tarjetas genéricas por una secuencia de tres pasos con separadores y tipografía expresiva. Se agregó bloque visual QR con la misma paleta.
- Cohesión del resto del shell público: fondos del contenedor y cabecera armonizados; se sustituyeron acentos amarillos, rosas y verdes decorativos dispersos por cobre/champagne y tonos tierra para reducir la fragmentación cromática. No se alteraron navegación, rutas, auth, privacidad, cobros, datos ni permisos.
- Commits de código: 59127c2d2fc050bd8ec24634e9fc863df6f5484d (nuevo hero y composición editorial) y 745abc475b6d8708f0b63b7ab8a24d341540667d (unificación de paleta). El commit final se desplegó en Render existente inmemori-demo-preview, deploy dep-dclafacs728c73elnk0g, estado live; build bld-dclafacs728c73elnk10 succeeded, Next.js 15.5.31 y runtime Ready in 3.3s. URL: https://inmemori-demo-preview.onrender.com.
- CI: dos workflows de push consultados para commit 745abc475b6d8708f0b63b7ab8a24d341540667d, ambos success (contrato reproducible npm/Dockerfile y lockfile). No se dispone aún de una suite completa de workflows asociada a este commit; no se declara validación integral de CI.
- PR #1 permanece abierto, Draft, sin merge. main no se modificó. No se realizaron cambios remotos en Supabase, no se crearon recursos ni hubo costos. Render sigue siendo el servicio gratuito existente.
- Verificación visual: despliegue live y proceso iniciado correctamente, pero no se obtuvo una inspección independiente del DOM/screenshot en navegador. Se requiere confirmación del usuario en su móvil para revisar el resultado visual real y ajustar detalles de escala/recorte si corresponde.


## HITO 106 — Reorientación de marca y experiencia «celebrar la vida» (22/12/2026)

- Solicitud del propietario basada en captura móvil: la portada seguía pareciendo un catálogo de placas funerarias, el QR dominaba la identidad y no se veía acceso a cuenta. Se reitera que InMemori no es una página para la muerte: debe valorar la vida presente y futura, incluir personas, mascotas y otros formatos de historias/legado, y mantener los requisitos del Prompt Maestro V6.
- Fuente de verdad releída: Prompt Maestro V6 e Historiales Maestros. Se respetó el alcance ya definido: categorías de memorial person/pet/historical en el modelo; vista previa gratuita privada; fotos, biografía, video/voz, familia, cápsulas, QR, PWA y portal B2B. La implementación visual no anuncia como ya funcional ningún flujo aún no habilitado.
- Investigación externa comparativa: LoveEverTag (celebrar momentos y conectar personas/mascotas), iTombs (historia personal + mascota, QR/NFC y panel privado), EverStory (biografías en vida, mascotas y privacidad por defecto), ScanStory (personas/mascotas/keepsakes), Memorygram (memorial y QR para mascotas) y Relived (recorridos diferenciados para personas y mascotas). Se tomaron patrones de posicionamiento life-first, historias en evolución y opciones por tipo de vínculo, sin copiar marcas ni activos. Fuentes: https://loveevertag.com/ ; https://itombs.net/ ; https://www.everstory.digital/faq ; https://www.scanstory.app/ ; https://checkout.memorygram.com/pages/build-and-share-a-virtual-memorial ; https://relived.com/ .
- Decisión de marca: preservar el sistema cromático y tipográfico oficial del Prompt Maestro (alabastro #FAF9F6, pizarra #0F172A, dorado #D97706, Playfair Display + Inter) pero aplicarlo con una jerarquía más viva y coherente: fondos tinta/alabastro, dorado como acento principal, cobre/terracota y piedra solo en piezas editoriales; no volver a mezclar acentos sin sistema. Se refina el logo vectorial existente, conservando el QR estilizado y la llama dorada exigidos por V6, con mejores proporciones y wordmark más reconocible.
- Nueva portada life-first: reemplaza el hero centrado en la placa por una composición editorial sobre historias que se están viviendo y recuerdos que continúan; panel visual original de marca con módulos diferenciados para personas y mascotas, mensajes de fotografía/voz/historias y QR como puente secundario, no como protagonista único. Se incorporan secciones de universo de historias, experiencia, recuerdos y creación gratuita.
- Acceso de cuenta visible: enlaces persistentes a /login y /register en cabecera y pie; versión móvil incluye acceso visible sin depender de abrir el menú. Se conserva el formulario real FreePreviewForm y ReferralCapture. La vista previa continúa privada y sin tarjeta.
- Archivos de código: nuevo src/components/marketing/LifeFirstLanding.tsx; src/app/page.tsx ahora monta esta experiencia; src/components/brand/InMemoriLogo.tsx actualiza el símbolo vectorial y wordmark manteniendo variantes default/inverted/icon-only. Commits de código: 9043400681ef23500937fafab1176612b2864adc (nueva experiencia), 071b449ecf86663875ef124df5f39cca0efc3ed1 (home switch), bb317c250d77a25e303dc6034d234fb2fdf04c1b (logo). Rama chore/reproducible-npm-lock.
- Verificación: el commit de logo bb317c250d77a25e303dc6034d234fb2fdf04c1b no reportó aún workflows/status en la consulta inicial. No se ha ejecutado un build local, E2E ni una prueba visual de navegador en esta etapa; no declarar compilación/CI/live hasta completar esas comprobaciones.
- Render existente inmemori-demo-preview (srv-dck6kp61egvs73dm393g), plan Free, AutoDeploy OFF, rama chore/reproducible-npm-lock; se verificó configuración y deploy activo anterior 745abc475b6d8708f0b63b7ab8a24d341540667d en estado live. El nuevo código todavía no está desplegado. No modificar main, no fusionar PR #1, no crear recursos ni ejecutar cambios remotos de Supabase.
- Estado de seguridad: sin migraciones, escrituras de base de datos, cambios de roles/RLS, cobros ni alteraciones de privacidad. Se preservan login/registro existentes y la creación gratuita privada.
- Pendiente inmediato: esperar CI automática o validar build de Render en el servicio Free existente; corregir cualquier error antes de desplegar/publicar. Luego comprobar despliegue live y pedir captura móvil para revisión visual real. La compilación no sustituye inspección visual.

## HITO 106 — Identidad life-first y administrador designado (22/12/2026)

- Se continúa desde los documentos maestros y se conserva la dirección de producto: InMemori celebra la vida presente y las historias que continúan; incluye personas, mascotas, historias en vida y legado familiar. El acceso `/login` y `/register` debe estar visible desde Inicio, también en móvil. La vista previa gratuita sigue privada.
- Se refinó el símbolo vectorial de InMemori para que tenga mayor presencia como icono y wordmark, conservando el concepto de marco QR abierto y llama/hoja dorada exigido por V6. Commit `ff2217af5f07d6c98a301041d3a9c9fbbb3aba5e`.
- Se autorizó explícitamente que el correo `Mario.tony.gomez81@gmail.com` identifique al Administrador de la plataforma. La migración `20261222170000_designated_platform_admin.sql` reemplaza el trigger de alta para comparar el correo de `auth.users` normalizado, crea/actualiza perfil admin si la cuenta existe y bloquea cambios de rol desde el cliente autenticado. Migración aplicada con éxito al proyecto Supabase existente. No se crean cuentas ni se exponen secretos.
- La lectura previa no encontró esa cuenta en `auth.users` ni perfil correspondiente; se requiere que el propietario complete el registro y confirmación de correo para que exista la cuenta. El trigger la designará admin al crear el perfil.
- Quedan pendientes las verificaciones posteriores de permisos/trigger, CI de los commits recientes y deploy de Render. No modificar `main` ni fusionar PR #1.

- Endurecimiento adicional aplicado tras verificar los grants reales: `authenticated` aún conservaba privilegio de `INSERT` en `profiles`, lo que podía permitir intentar crear un perfil privilegiado fuera del trigger. Se añadió `supabase/migrations/20261222170100_lock_profile_privileges.sql` y se aplicó en Supabase; ahora se revoca `INSERT` para `anon` y `authenticated`, y se mantienen únicamente `UPDATE(full_name, phone)` para el usuario autenticado. El trigger SECURITY DEFINER conserva la creación de perfiles.

- Verificación adicional de autorización efectiva: `/admin` no se habilita solo con `profiles.role='admin'`; el middleware consulta `get_current_admin_access()`, que requiere una fila vigente en `admin_access_grants` con `access_level='admin'` y `scope='operations'|'global'`. Se añadió y aplicó `supabase/migrations/20261222170200_designated_admin_access_grant.sql`: el trigger ahora crea/renueva el grant `global` de la cuenta designada, y la migración también cubre una cuenta preexistente. La cuenta designada todavía no existe en `auth.users`; el alta y grant se materializarán cuando complete el registro. No se probó un login real ni se creó una cuenta de prueba.


## HITO 107 — Experiencia interior editorial life-first (22/12/2026)

- Continuación desde el HEAD solicitado `fbffd5addeda74c9d97a652de80fdb9b765bc9da`. Se releen Prompt Maestro V6 e Historiales Maestros antes de implementar. No se consulta ni modifica el Prompt Maestro de Mejoras Futuras.
- Se conserva la visión de InMemori como espacio para celebrar la vida presente y las historias que continúan: personas, mascotas, historias personales, álbumes familiares, celebraciones, homenajes y legado. Se mantienen las rutas y las protecciones existentes de sesión, propiedad, borradores privados y publicación explícita.
- Rediseño de dashboard `src/app/dashboard/page.tsx`: fondo piedra, cabecera tinta, tipografía display con jerarquía más marcada, navegación lateral más amplia y superficies marfil; se preservan los datos de cuenta, pedidos, creación, biblioteca, perfil y la comprobación RPC de acceso administrativo.
- Rediseño de biblioteca `src/components/dashboard/StoryCollection.tsx`: cada historia se presenta como pieza editorial con categoría/propósito, estado de privacidad y accesos existentes para editar, revisar, administrar, abrir publicación, QR, árbol familiar, cápsulas y condolencias. Se preservan filtros, búsqueda y condiciones de elegibilidad.
- Rediseño del editor privado `src/app/dashboard/memorials/[id]/page.tsx`: lienzo de trabajo más amplio y coherente con la identidad tinta/piedra/marfil; no se modifican validaciones ni endpoints.
- Rediseño de vista previa privada `src/app/dashboard/memorials/[id]/preview/page.tsx`: superficies, encabezado y composición editorial alineados con la marca; se conserva la consulta autenticada por propietario, borrador privado y fotos con URL firmada.
- Rediseño de historia pública `src/app/m/[slug]/page.tsx`: cabecera y título editorial, mayor espacio para relato y galería; se conservan el projection público, la privacidad de video, los controles de familia/cápsulas/condolencias y la política de ubicación.
- Commits de código consecutivos en `chore/reproducible-npm-lock`: `be39482ee4058eb84f04db3f1c74fabb98a0c2b5` (dashboard), `4adfb7301965d9395ea227daedbc04763a4d62a3` (biblioteca), `a7cd3a593a3782bd23e09ec0506001c1f85a1a1a` (editor), `00ba8425ef36ad2376ad06741e95a490d2aeeb98` (perfil público) y `43fdf35e16e69272983427ce2e0ea45f84d6b7d5` (vista previa privada).
- Supabase `sxarcjyqrvxbpudgahat`: `ACTIVE_HEALTHY`; historial remoto contiene migraciones `20261222165415`, `20261222165454` y `20261222165714` para administrador designado, privilegios de perfiles y grant global. La consulta read-only de `auth.users` para el correo designado no devolvió filas: la cuenta aún no está registrada; por tanto, no existe un grant efectivo que pueda verificarse. No se creó la cuenta ni se modificó la base en este hito.
- Render: servicio Free existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`), AutoDeploy OFF, sigue vinculado a la rama de trabajo. Se confirmó que `SUPABASE_SERVICE_ROLE_KEY` figura en el inventario de nombres de variables (el valor nunca se leyó). Se solicitó despliegue manual del commit `43fdf35e16e69272983427ce2e0ea45f84d6b7d5`; al cierre de esta anotación está en cola. El deploy anterior para `00ba8425ef36ad2376ad06741e95a490d2aeeb98` seguía en build al consultar.
- CI: para el commit `00ba8425ef36ad2376ad06741e95a490d2aeeb98`, las verificaciones asociadas a PR incluyen workflows en progreso y dos éxitos; los dos workflows de push de contrato reproducible también estaban en progreso. Para el último commit `43fdf35e16e69272983427ce2e0ea45f84d6b7d5` todavía no había runs asociados. No declarar CI integral verde.
- `main` verificada sin cambios en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se modificó ni fusionó PR #1. No se ejecutaron pruebas E2E reales ni inspección visual de navegador; build/deploy pendiente no equivale a prueba visual. Sin recursos nuevos ni costos.
- Pendientes de cierre: confirmar que el último deploy de Render termina `live`, esperar los workflows automáticos y revisar el estado del PR #1 con una lectura directa disponible. La cuenta designada requiere registro y confirmación de correo para verificar el rol/grant real.


### Ampliación de alcance visual Hito 107
- Se amplió el trabajo al flujo de creación y galería: `src/components/memorials/CreateMemorialForm.tsx` ahora utiliza superficies marfil/piedra, inputs de mayor tamaño y preview visual coherente; conserva categorías persona/mascota/histórica, propósitos, estado vital, validación y guardado privado.
- `src/components/memorials/PublicMemorialGallery.tsx` adopta una galería fotográfica editorial con recortes verticales, tratamiento de imagen más protagonista y lightbox oscuro de marca; conserva navegación con teclado, controles accesibles y las mismas URLs públicas autorizadas.
- Commits adicionales: `3f9cfc7686f0051a4bd2b7ea92a45130036d03bc` (galería) y `50fbe24489a669957b0ad689c5d94d92bc6fccd8` (creación).
- El último commit de código a desplegar es `50fbe24489a669957b0ad689c5d94d92bc6fccd8`; los commits documentales posteriores no alteran el bundle de la aplicación.


## HITO 108 — Universos de mascotas e historias en vida, navegación móvil y consola administrativa (22/12/2026)

- Se inició desde HEAD solicitado `81b1d6daa9bc7a3c271dd0a72cb931cd08b00d71`. Se releyeron Prompt Maestro V6 e Historiales Maestros antes de implementar. No se consulta ni modifica Prompt Maestro de Mejoras Futuras.
- Se verificó primero el despliegue pendiente de Hito 107: deploy `dep-dclb09ebcd1s73en02rg` terminó `live` con commit `81b1d6daa9bc7a3c271dd0a72cb931cd08b00d71`. No se inició un despliegue duplicado para reemplazarlo.
- Se investigó el fallo del workflow de Hito 107 `Anonymous preview, commercial landing and partner portal checks`: TypeScript/test harness reportó que `tests/dashboard-workspace.test.ts` todavía esperaba una grilla desktop de 220px después de la ampliación de la navegación a 248px. Se corrigió la expectativa, se identificó otro contrato análogo de 230px en `tests/admin-console.test.ts` tras ampliar la consola a 250px y se actualizó la prueba. También se corrigieron saltos de línea escapados que inicialmente impedían parsear el test. En el workflow del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`, TypeScript strict terminó exitoso y la etapa de pruebas identificó el contrato 230px; las expectativas fueron actualizadas en commits de test posteriores.
- Se incorporó `src/components/marketing/StoryUniversePage.tsx` y rutas dedicadas `/mascotas` y `/historias-en-vida`. Son páginas editoriales de entrada, con navegación de cuenta, CTA de registro, presentación de fotos/relatos y mensajes de privacidad; reutilizan el modelo existente de historias y el flujo real de creación, sin inventar una tabla o backend independiente para mascotas.
- Se enlazaron los universos desde la sección principal de `LifeFirstLanding.tsx`; los destinos para mascotas e historias en vida quedan explícitos y navegables.
- Se añadió navegación inferior móvil con áreas seguras del dispositivo en `src/app/dashboard/page.tsx`: Inicio, Crear historia y Biblioteca. Se armonizaron las superficies restantes del dashboard con piedra/marfil y el editor de contenido ya existente; se conserva sesión obligatoria, RLS, propiedad y gating de pago.
- Se armonizó la carcasa de `src/app/admin/page.tsx` y la navegación/superficies de `src/components/admin/AdminConsole.tsx` con tinta profunda, marfil, piedra y cobre. No se cambió el contrato de autorización global ni de operaciones; `getAdminContext()` y las rutas API administrativas siguen siendo el control efectivo.
- Commits de construcción y validación en `chore/reproducible-npm-lock`: `6f82032b9c078438b86a77e0d1766166702e1bc6` (componente de universos), `209f68cde0713957ba92a0773cda05a7c04426fc` (mascotas), `650d986926bddf6e0285ce5e0d7e4611838913f5` (historias en vida), `bce5073ac40b22cd17812877343121e952da33ee` y `2c9934a53a39d65ddc4b20ef0021f3c97656328` (enlaces desde la portada), `b017a8f606de04ff2618d67866f487c4d8ef9141` (tipado de destinos), `cdc24558f1839ced4081bd7af06ffc007a2a6145` y `973079998ea92a4140b4e9e7dc4c1d70b3630024` (dashboard móvil/superficies), `2cfb207e8240cef737866380fbfbc9eaad98d6d3`, `44d5b2c15cc615e7756c66252ed0c1d77db17f88` y `7293801b016708ef44a40b18924de1193cb85e11` (consola administrativa), `d3a09541847db0d700f655d9d179668fae2b9380`, `db7510ca77149e7928e7bde0e6db2ffde0e85e4d`, `bbfd1128d3e4e821be9b0e9c2f83f66cee516539`, `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`, `275c3f60498f29abb61ede54b88402a78a130bb4` y `6a891ddc5228fadbc39cb7a099333ca8340b4730` (ajustes de pruebas/contratos).
- Render Free existente `inmemori-demo-preview` recibió un único despliegue del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`: deploy `dep-dclcgpkipgvc73bh2c60`, build `bld-dclcgpkipgvc73bh2c6g`, ambos con éxito; logs: Next.js 15.5.31, `Ready in 3.4s`, servicio `live`. El bundle incluye las páginas dedicadas, dashboard móvil y consola administrativa. Los commits posteriores `275c3f6...` y `6a891dd...` son solo ajustes de pruebas; no requieren redeploy.
- CI automática para el commit `6a891ddc5228fadbc39cb7a099333ca8340b4730`: workflows de Docker runtime y video inventory exitosos; workflows de app checks, audio, migraciones, queue/PostgreSQL y reproducibilidad se consultaron en progreso al cierre de esta actualización. TypeScript strict ya había pasado en el run del commit `138e1a8...`, pero su suite de tests falló por la expectativa antigua de 230px, ya corregida. No declarar CI global verde hasta que termine la ejecución del último HEAD.
- Supabase `sxarcjyqrvxbpudgahat` sigue `ACTIVE_HEALTHY`; migraciones hasta `20261222170200` están registradas. La consulta read-only de `auth.users` para el correo de administrador designado sigue devolviendo cero filas. No se creó cuenta de prueba ni se escribieron datos. La cuenta y su grant global solo se materializan al completar el registro con el correo confirmado.
- Estado Git al último commit de código: HEAD `6a891ddc5228fadbc39cb7a099333ca8340b4730`; `main` sigue `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`; PR #1 sigue abierto, Draft, sin fusionar, head sincronizado con la rama. No se modificó `main`, no se fusionó el PR y no se crearon recursos ni se incurrió en costos.
- No se pudo realizar inspección visual de navegador externo: el lector HTTP no pudo acceder a las rutas Render. El deploy y el arranque están comprobados, pero la revisión visual en dispositivo y el E2E de registro/mascotas siguen pendientes. Las rutas son páginas de presentación que conducen al flujo existente de creación; no se afirma un backend separado de mascotas.


## HITO 109 — Perfiles públicos de mascotas, álbum editorial y biblioteca segmentada (22/12/2026)

- Se inicia desde el HEAD solicitado `e63eff993ebcf29eb9449cf2e015546b494fbebf`; se releen Prompt Maestro V6, Historial Maestro general e Historial Hito 062 antes de modificar código. Se preserva la regla de no tocar el Prompt Maestro de Mejoras Futuras.
- Se mantiene el enfoque life-first y el sistema de identidad V6: alabastro, tinta pizarra, dorado/cobre como acento y tipografía editorial. Se conserva el logo de marca existente y se utiliza en la cabecera de las historias públicas, con enlace de regreso a Inicio.
- La historia pública `/m/[slug]` ahora adapta su narrativa a perfiles de mascotas: encabezado “Una historia de compañía y cariño”, descripción centrada en juegos/compañía/momentos, estados de vida expresados como “Acompañando esta historia” o “Siempre en nuestros recuerdos”, título biográfico “La historia de [nombre]” y cierre “Las huellas del cariño permanecen”. Para personas se mantiene la semántica de historia en vida/en memoria y para perfiles históricos la etiqueta existente. Los campos y estados públicos siguen limitados por la proyección pública autorizada y el consentimiento vigente; no se exponen borradores.
- `PublicMemorialGallery` acepta variante `isPet` y en perfiles animales muestra “Momentos de su mundo” / “Su álbum de aventuras”, conteo de fotografías y título contextual de lightbox. Se conservan las URLs autorizadas, navegación anterior/siguiente, teclado Escape/flechas y roles accesibles; no se amplían permisos ni se muestran medios privados.
- `StoryCollection` distingue en la biblioteca el texto de perfiles de mascotas, historias personales y álbumes familiares. Se agrega filtro específico “Mascotas” y se amplía el placeholder de búsqueda para personas, mascotas e historias. La biblioteca sigue operando sobre las filas reales de memoriales/historias existentes y mantiene los controles de borrador privado, publicación, galería, QR, árbol familiar, cápsulas y condolencias sujetos a sus condiciones actuales.
- La navegación móvil de administración ya estaba implementada como barra horizontal desplazable con secciones autorizadas; se conserva sin cambios de roles. El dashboard mantiene la navegación inferior segura para móvil y los accesos existentes a resumen, creación y biblioteca.
- Archivos modificados: `src/app/m/[slug]/page.tsx`, `src/components/memorials/PublicMemorialGallery.tsx`, `src/components/dashboard/StoryCollection.tsx`, `tests/dashboard-workspace.test.ts`, `tests/memorial-publication.test.ts`, `tests/public-memorial-gallery.test.ts`.
- Commits de código/ajustes de pruebas: `d22d24115a7f55a2c2b32c968f991b43d78c12f6`, `2108a0669c6114cd1674086ed7089867d54192c4`, `300f6d97d31561e2c8355e615e5e516063a3f6cd`, `fe7b925b0f57c362d13b7a44462e4e056853ce93`, `64d9c35e315e603d4d40541ffa3b7064a287f8dd`, `48fa7d094995763817226644b8a5a006a4ba8a79`, `92c5b47d507c44364f51866099fe57f3fb0087e4`, `cdc64c1b7cb0a67c072c27fb0c63d7df3b1d5a76`, `6d0dbdc4c2b06dd114e250e9c834faa0b694f831`, `75fb52cabb786097471a39f8a5ba38e257451f78`, `09d9acdaa5fbcc6e2902eda786cb8ae690fe0e81`, `c1b2f22fe6344850c3c1d346c1a6a103b4ad8d59`, `580b924124bb61dee78761db3aed47c5aa7289be`, `c1b2f22fe6344850c3c1d346c1a6a103b4ad8d59`, `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a`.
- CI para HEAD `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a`: workflows automáticos en curso al registrar esta anotación. Los contratos reproducibles de npm/lockfile reportan éxito; no se declara CI integral hasta que terminen los workflows restantes. En el commit anterior `580b924...`, seis validaciones (migraciones, PostgreSQL/cola, audio, video inventory, Docker runtime y lockfile) pasaron, pero app-checks reveló una expectativa obsoleta del texto accesible de la galería. Se corrigió esa expectativa en `9a64ea1...`; debe verificarse la repetición de app-checks en el HEAD final.
- Render Free existente `inmemori-demo-preview` (`srv-dck6kp61egvs73dm393g`) sigue con AutoDeploy OFF. El último deploy live verificado continúa siendo `dep-dclcgpkipgvc73bh2c60` del commit `138e1a8c42d4924b846b7c1de6b4b2b3194ed819`; por tanto, los cambios de Hito 109 aún no están publicados. No se lanzó un despliegue mientras CI permanece pendiente. La variable `SUPABASE_SERVICE_ROLE_KEY` aparece en el inventario de nombres de variables de Render; el valor no fue leído ni expuesto.
- Supabase `sxarcjyqrvxbpudgahat` permanece `ACTIVE_HEALTHY`. Consulta de solo lectura para `Mario.tony.gomez81@gmail.com` no encuentra fila en `auth.users` ni grant global vigente. No se crea cuenta de prueba ni se altera la base. La designación administrativa queda pendiente de que el titular registre y confirme ese correo; las reglas y grants de migraciones existentes no se modifican en este hito.
- No se realizan escrituras/migraciones remotas, ni cambios de RLS, roles, pagos, datos o permisos. No se modifica `main` ni se fusiona PR #1. No se crean recursos ni se incurre en costos. No se afirma E2E real ni inspección visual de navegador; el despliegue de esta etapa queda pendiente de CI y publicación.


### Cierre de verificación Hito 109
- La suite automática del último commit de código `9a64ea1c1c2bcc52b940ee491f5c23f2bdc0550a` terminó con **8/8 workflows exitosos**: app checks (incluye TypeScript strict, 291 pruebas funcionales y ESLint), audio, video inventory, migraciones/seguridad, cola/PostgreSQL, Docker runtime contract y los dos contratos npm/lockfile. En una ejecución intermedia se corrigieron expectativas de pruebas antiguas para el título contextual de la galería y la etiqueta pública de mascota; la ejecución final del commit `9a64ea1...` quedó verde.
- Render Free: deploy `dep-dclcmlbncjis73fnqlag`, build `bld-dclcmlbncjis73fnqlb0`, commit documental `d3507e89511ff18a11d04d35537a31a5c3f9bd66`, terminó `live`. Build reportó `found 0 vulnerabilities`, Next.js 15.5.31 compiló, el servidor ejecutó `npm start` y quedó `Ready in 3s`; URL `https://inmemori-demo-preview.onrender.com`. Los cambios de código del commit `9a64ea1...` están incluidos; el último commit solo agrega evidencia documental.
- Las rutas `/mascotas`, `/historias-en-vida`, `/m/[slug]`, `/dashboard` y `/admin` figuran en el build. Esto prueba su inclusión en el bundle, no un recorrido E2E de usuario ni revisión visual desde navegador.
- Supabase permanece `ACTIVE_HEALTHY`; la variable `SUPABASE_SERVICE_ROLE_KEY` está presente en el inventario de nombres de variables Render (el valor nunca se consultó). La búsqueda read-only del correo administrador designado continúa sin resultados; no existe aún una cuenta/grant que verificar.
- HEAD final de rama y PR #1: `d3507e89511ff18a11d04d35537a31a5c3f9bd66`; PR #1 abierto, Draft, sin fusionar. `main` permanece en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. No se modificó main ni se fusionó el PR.


## HITO 110 — Editor adaptativo para historias personales y mascotas (22/12/2026)

- Inicio solicitado: HEAD `7f92a42dac8c3f03f6ace81dbbf97409365d62fa`. Antes de cambiar código se releen los tres documentos rectores: Prompt Maestro V6, Historial Maestro general e Historial Maestro Hito 062. Se mantiene fuera de alcance el documento de mejoras futuras.
- El editor real `CreateMemorialForm` adapta sus etiquetas, ayudas y campos a la categoría y propósito elegidos: distingue mascotas, personas y figuras históricas; al seleccionar mascota propone `pet_profile`, y ese propósito no queda disponible para otras categorías. Los estados se expresan en lenguaje life-first (“Está viviendo su historia” / “Su recuerdo permanece”); el campo de fallecimiento solo se muestra cuando el estado es fallecido; la fecha opcional se contextualiza para mascotas como llegada o nacimiento. Los textos de personalidad/aventuras, experiencias en vida y dedicatoria cambian según el universo seleccionado.
- La vista previa del editor mantiene el estado de borrador privado y el enlace reservado. Se conserva el POST real a `/api/memorials`, la validación del servidor, la redirección a vista previa privada tras recibir un ID válido y los mensajes de error; no se cambia publicación, visibilidad, RLS ni permisos.
- Se agrega prueba de contrato en `tests/dashboard-workspace.test.ts` para categoría/propósito mascota, estados life-first, campos condicionales y privacidad del borrador.
- Archivos de código modificados: `src/components/memorials/CreateMemorialForm.tsx`, `tests/dashboard-workspace.test.ts`. Commits: `ea2359ccc8dc81e60782d51f48e3530f754c35a2` y `26bf52fdb2bf81395cb5d1bb472cfaf4215cf0d5`.
- Verificación inicial: la rama `chore/reproducible-npm-lock` avanzó a `26bf52fdb2bf81395cb5d1bb472cfaf4215cf0d5`; PR #1 continúa abierto/Draft/no fusionado y `main` se mantiene en `c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc`. Workflows automáticos para el código Hito 110 quedaron en ejecución/cola al momento de esta anotación; no se declara CI final hasta su cierre.
- Render Free `inmemori-demo-preview` sigue en el último deploy `dep-dclcmlbncjis73fnqlag` (live, commit documental de Hito 109); AutoDeploy está desactivado. El código Hito 110 aún no se publica. No se inicia deploy duplicado antes de validar CI.
- Supabase `sxarcjyqrvxbpudgahat` permanece `ACTIVE_HEALTHY`. Consulta SQL estrictamente read-only no encuentra cuenta en `auth.users` ni grant global vigente para `Mario.tony.gomez81@gmail.com`. No se crea cuenta de prueba ni se otorga privilegio; la verificación del grant queda pendiente de que exista la cuenta designada.
- No se modifican datos remotos, esquema, migraciones, RLS, roles, pagos o Storage. No se modifica `main`, no se fusiona PR #1, no se crean recursos y no se generan costos. Sin prueba E2E de navegador en este hito.


### Corrección de CI Hito 110 — 22/12/2026
- La ejecución automática sobre el commit `e61d85d278bca4b8a125956eeb8be6bf45a9bb3e` detectó un error TSX en el placeholder contextual del textarea de biografía: la expresión condicional se había quedado entre comillas como texto literal, rompiendo el parseo. Se corrigió el atributo para usar una expresión JSX real, manteniendo los textos por categoría.
- Commit correctivo: `b0887d4fd1ab1c59a590cd3927eec0a6a102cc56`. Se espera la nueva ejecución automática sobre este HEAD; no se considera CI aprobado hasta que finalice.
- La consulta read-only actual a Supabase sigue devolviendo cero filas para el correo administrador designado; no se crea cuenta ni grant.
- Render permanece en `dep-dclcmlbncjis73fnqlag` live, AutoDeploy OFF. No se inicia deploy de código hasta comprobar CI del commit correctivo.


### 2026-12-22 — Activación de shell app-like en la ruta principal
- Cambio: `src/app/page.tsx` monta `ModernLandingShell` en lugar de `LifeFirstLanding`.
- Objetivo: sustituir el recorrido de landing larga como entrada principal por navegación persistente con secciones Inicio, Crear homenaje, Cómo funciona, Planes y Aliados; mantener el formulario real de vista previa y rutas existentes del componente.
- Diseño: la estructura app-like se toma como base de implementación del paradigma Editorial Craft + Modern Spatial Web, sin declarar implementadas funciones que el backend no respalde.
- Commit: `1039d675ec1d0786f1a9c76ea78ca0ece1122b61`.
- Verificación: cambio versionado en GitHub. CI para este SHA aún no se ha confirmado; no se afirma build, pruebas ni despliegue. No se modificó `main`, no se fusionó PR ni se alteraron Supabase/Render.


### Continuidad UI — rediseño de ModernLandingShell — 22/12/2026
- Se aplicó una capa visual editorial al shell público: fondo marfil con iluminación radial discreta, superficies cálidas, barra lateral y topbar con materialidad sutil, títulos fluidos, foco visible y elevación de tarjetas en hover accesible.
- Se añadió navegación inferior persistente para móvil con las cinco secciones ya existentes. El contenido incorpora padding inferior para no quedar cubierto por la barra y esta respeta el área segura del dispositivo.
- Commits: `f5fa204d5f346ffdb5cbb653342055998537054d` y `b7b2fdad3faca51450da6b851631e286ba25f2c9`.
- CI para el SHA final no confirmado: consultas de Actions para push/pull_request sin ejecuciones y estado combinado sin checks. No se iniciaron ni reintentaron workflows manualmente. Sin pruebas locales ni despliegue acreditado; Supabase/Render y `main` permanecen sin cambios.


## HITO 111 — Rediseño de espacios internos — 22/12/2026
- Dashboard de usuario: se refuerza el hero, el menú de secciones, tarjetas de resumen y paneles de órdenes, biblioteca y cuenta. Se conserva la navegación inferior móvil y los anclajes existentes.
- Creación: el formulario real recibe superficies y campos más legibles, jerarquía editorial y foco visible. Se conserva el POST, validación, feedback, preview privada y ausencia de publicación automática.
- Administración: se elevan visualmente cabecera, navegación lateral/scroll horizontal, paneles, tablas y controles. Se conservan scopes y endpoints; no se altera autorización.
- ModernLandingShell: la sección pública de creación y su tarjeta de formulario reciben estilos coordinados con el espacio interno.
- CSS global añade estilos de alcance, responsive, foco visible y reduced motion. Prueba nueva en `tests/dashboard-workspace.test.ts`.
- Commits: `744cf1cc6a0ff9ad6e944b9f5d0d9952ed1de332`, `5f22bc6bd06de2f6dc8a4d7d35e08fe683700724`, `011d61c96e57d6d1545198c8b79c5512c2a901b6`, `1cc279bb471e7be9ba69ed016f2f1471b4866f34`, `9125e859d887d33c4f35502809aacbd410f44f52`, `11c97407b7f0405136312466def41b6f267f0641`, `ce893649fac7334cf812d949859fff27d1237c09`.
- Estado: CI no confirmado (sin runs push/PR ni checks combinados); sin pruebas locales. El último Render live sigue en `d3507e89511ff18a11d04d35537a31a5c3f9bd66`, AutoDeploy OFF. Sin escrituras Supabase ni cambios de recursos, main o merge.


## HITO 112 — Rediseño de autenticación — 22/12/2026
- `AuthExperienceShell`: panel de marca oscuro con iluminación bronce/salvia, tarjetas de confianza, composición responsive y versión móvil más compacta.
- `AuthForm`: login/registro con tarjeta editorial, tipografía y campos de alto contraste; conserva el estado busy, validación, visibilidad de contraseña, registro sin rol seleccionable, confirmación de email y vinculación de preview.
- `PasswordRecoveryForm`: solicitud y actualización de contraseña con superficies coherentes, feedback accesible, campos etiquetados y foco visible. Conserva los métodos Supabase Auth y respuesta neutra contra enumeración de cuentas.
- CSS de alcance en `src/app/globals.css`, soporte safe-area y `prefers-reduced-motion`. Test visual/funcional ampliado en `tests/auth-experience.test.ts`.
- Commits: `72d6d154c4133cf5ea3183c1697291e10396dde7`, `5483f747cb35d78d90602b86aec6e8dbcc622716`, `1db18ee3b078f7ae96669e5907fbe67329f067f4`, `b64e05c286a7b7e88af50346d3c63300e8de8f14`, `e83e3ef753d9cdf9988e9c5ece030e67f8244c01`.
- Estado de CI, despliegue y restricciones: consultar resultado final de Actions/combined status; no se inicia CI manual ni deploy antes de validación. No se cambian servicios remotos, `main` ni PR #1.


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


## HITO 115 — Edición de historias y gestión real de galerías — 22/12/2026
- Editor privado: feedback accesible de guardado/error y descripción/contador asociados al campo biográfico. La ruta PATCH mantiene autenticación, titularidad, validación estricta y filtros de borrador privado no público.
- Galería de pago: estado busy/feedback accesible, etiquetas específicas para mover y eliminar cada fotografía. Se mantienen POST de carga/reemplazo, PATCH de orden y DELETE con solicitud de limpieza segura; el servidor conserva verificación de pago y titularidad.
- Galería gratuita: no se añadieron controles de borrado/reordenamiento porque su endpoint no expone esas operaciones. No se amplían permisos ni se cambia privacidad.
- Commits: c1f22816910fac53623ff0d98d869e1677e169fd, 608029e96991bb1b8e76c23cd1ecf361eb0edbb1, 275a963866c8514d348c8715a20697850e26c639, d193aec5c87462dfaa7f773791fa31ab865ced2a.
- Sin escrituras remotas de Supabase/Storage, sin despliegues Render, sin recursos o dependencias nuevas. main intacta; PR #1 no fusionada.


## HITO 116 — Revisión privada y preparación para compartir — 22/12/2026
- Vista previa: lista de cuatro puntos (identidad, historia, galería y privacidad/datos sensibles), con estado derivado de contenido real. La ubicación se señala como dato a revisar antes de una eventual publicación.
- Se añade orientación para preparar la historia sin compartirla: revisar nombres, textos, fotos, derechos de uso y datos sensibles. No se crea URL pública, no se llama a endpoint de publicación y no se activa Web Share/clipboard.
- Se preservan autenticación, titularidad, `is_preview_draft=true`, `is_public=false`, lectura de media del propietario y signed URLs temporales de bucket privado.
- Commits: `235ee2b90eb3ddb64ce1343dfa087bbfdb07d3ac`, `fd0d2fd86f18d29df138615216331675f09f2f5f`, `32b0087bf0f0a24d5a93dbc9b44fa1091e84d5de`, `a4c583979070da2b64bfe2e8a515ea40acc0ce57`.
- No escrituras Supabase/Storage, cambios Render, recursos o costos. main intacta; PR #1 no fusionada.


## HITO 117 — Protección de acciones duplicadas en publicación y retiro — 22/12/2026
- Se añade bloqueo síncrono por memorial en `MemorialPublicationPanel` para evitar POST/DELETE duplicados por clics repetidos; se adquiere después del consentimiento/confirmación y antes de la red, y se libera siempre en `finally`.
- `aria-busy` comunica las fases de lectura y mutación. Se mantiene la semántica del backend y no se alteran privacidad, roles, titularidad, pago, consentimiento ni RPC/migraciones.
- Prueba de contrato añadida en `tests/memorial-publication.test.ts`.
- Commits de código: `4ff6d8b0c86804b20c55a912981c94a909244307`, `00c072c0e0023f036d7eda7d1bf8c4e6ead8fd9d`.
- CI y estado final pendientes de consulta; no se lanzaron workflows manuales. Sin pruebas locales, Supabase/Storage remoto, Render ni despliegues. main no se modifica; PR #1 no se fusiona.


## HITO 118 — Biblioteca con estados actualizables y privacidad explícita — 22/12/2026
- Se añade actualización explícita de la biblioteca desde el servidor (`router.refresh()`), para reconciliar estados tras publicar/retirar sin confiar en datos locales optimistas.
- Se explica la visibilidad efectiva en cada tarjeta: borrador privado, publicada o privada. La combinación contradictoria de borrador y publicación se señala para revisión y no presenta el acceso de edición de borrador.
- No se amplían permisos de edición, titularidad ni pagos. Se conserva el acceso actual a herramientas respaldadas por el backend. Prueba de contrato versionada.
- Commits: `558f41b28f105d53536eb0654fba66f050cfb586`, `202dc4f9d2dd30b0891b5f8b82d6e616b9f5f51a`.
- CI pendiente de consulta; no se ejecutaron pruebas locales ni workflows manuales. Sin operaciones remotas Supabase/Storage ni Render/deploy. main intacta; PR #1 sigue sin fusionar.


## HITO 119 — Centro de Administración: carga, estados y selección estable — 22/12/2026
- Se incorporan estados visibles y accesibles para actualización y carga de datos; cuando una consulta falla se limpia el snapshot anterior y los valores quedan como no disponibles, no como ceros ni como resultados vacíos.
- La selección de usuario para concesiones se conserva mediante actualización funcional y deja de disparar consultas completas del panel en cada cambio.
- El directorio de homenajes identifica la combinación pública+borrador como inconsistente y evita sugerir una publicación válida.
- Archivos: `src/components/admin/AdminConsole.tsx`, `tests/admin-console.test.ts`.
- Commits: `656ee8d5ab7514acd61198b4e82e073766d0cdd8`, `80fb8696c4b5a763b046fb49beccde7c396ed085`.
- No se modificaron APIs, roles, titularidad, permisos, pagos, consentimientos, políticas RLS, migraciones ni datos remotos. Sin deploy ni costo. CI se documenta al cierre.


### Cierre Hito 119 — verificación y alcance
- Se refuerza el directorio de cuentas: etiquetas normalizadas Usuario/Administrador, exclusión del actor en el selector de concesiones y mensaje explícito cuando no hay concesiones activas en los usuarios cargados.
- Se alinea `docs/ADMINISTRACION_SEGURA_INMEMORI.md` al modelo vigente; la guía anterior contenía semántica obsoleta de Superadministrador.
- Commits adicionales: `0a02adb58f97e14697ee567f69ee7ee5eadd64b3`, `e48103a9a885ddeac84ba1cdc4ec1962ff2bac03`, `755a6ee9f87124c4c362c6e2a575b0c59eae9d64`.
- HEAD `e48103a9a885ddeac84ba1cdc4ec1962ff2bac03`; CI no confirmado (sin runs ni checks). Sin pruebas locales/workflows manuales, sin Supabase remoto, Storage, Render o deploy. Sin costo.


## HITO 120 — Estados administrativos verificables — 22/12/2026
- Órdenes: filtro por estado y búsqueda, etiquetas de estado legibles, pago verificado como dimensión independiente y límite de 100 órdenes recientes informado en pantalla.
- Historias: el indicador de borradores cuenta solo borradores privados. Las historias públicas que siguen marcadas como borrador se cuentan aparte como anomalías. La administración no altera el estado ni accede al contenido privado.
- Categorías persona/mascota/histórico se presentan con etiquetas legibles.
- APIs existentes inspeccionadas: `/api/admin/overview`, `/api/admin/orders`, `/api/admin/orders/[id]`, `/api/admin/memorials`, `/api/admin/users`, `/api/admin/audit` y `/api/admin/videos`. Se conservan sus límites de autorización y operaciones.
- Commits: `5ef8555ba6bb434cfefd3e72d555ae365b06e8d4`, `d890b9cb279b9b8010509c5acbc78df2c7d09c15`, `0ee129b7375768c7ec28e02da64e952b4d77ee51`, `c3b596fa9493da7738170c391f1d9460d317ca7f`.


### Cierre de implementación Hito 120
- Correcciones finales de formato/tipado en el panel y endpoint de métricas. Se conserva la separación entre borradores privados y anomalías públicas; filtro de órdenes solo opera sobre las 100 órdenes recientes recibidas.
- Commits adicionales: `49fc3824a92eba60f3331d7b8244eeb585dc1928`, `d76389d81407b6e8b520232695015cdfbb23e944`, `0ac3cdc14740fe2335f59855cf2ea536cd68ebf9`, `b04a4314850319b762ebd596dc5412ad790dbc8f`.
- CI automático observado en cola al consultar ese SHA; sin ejecución manual ni tests locales. Estado final documentado después de consultar el HEAD documental.

- **Verificación final:** HEAD documental `c21e73b014649603a3e87cd111719fc6c6e28b75`; no hay runs automáticos ni checks para ese SHA. CI sin confirmar. PR #1 abierta/Draft/no fusionada.


## HITO 121 — Observabilidad multimedia administrativa — 22/12/2026
- Se inspeccionaron `src/app/api/admin/videos/route.ts`, `YoutubeVideoManagementPanel.tsx`, `RenderUploadReviewPanel.tsx`, `046_admin_youtube_upload_retry.sql`, `054_unified_account_types_and_partner_relationships.sql`, `workers/queue_worker.py` y `workers/youtube_upload_worker.py`.
- Se mejoró el panel existente sin crear endpoints: etiquetas legibles para render/sincronización, filtros, resumen de estados, barra accesible de progreso y límite explícito de 100 trabajos recientes.
- La recarga usa control de versión para ignorar respuestas obsoletas; en error se eliminan datos viejos. El reintento conserva la protección contra duplicados y llama al POST existente, cuyo RPC verifica grant administrativo vigente, render completado, MP4 privado y estado de subida fallido; la operación queda auditada y reutiliza el archivo ya renderizado.
- No se cambió el worker ni la política privada de YouTube. No se publica ni modifica la privacidad de videos/historias.
- Pruebas de contrato añadidas, no ejecutadas localmente. CI consultado sin runs/checks para el HEAD final; estado sin confirmar. Sin workflows manuales.
- Sin escrituras remotas en Supabase/Storage, sin despliegue ni cambios en Render, sin costos. PR #1 abierta/Draft/no fusionada; main intacta.
- Complemento de interfaz: la revisión de MP4 traduce estados de reconciliación, observación, carga y decisión; su permiso sigue siendo alcance global administrativo. Se añadió prueba de contrato para etiquetas y autorización.


### Cierre de verificación Hito 121 — revisión final
- HEAD final de esta etapa: `9060bed10e23a6a85f84e95e77de7668f25625c7` al completar los cambios de interfaz y pruebas de contrato. La verificación posterior de CI se documentará con el SHA documental resultante.
- Las pruebas de contrato quedaron añadidas/modificadas en `tests/admin-youtube.test.ts`; no se ejecutaron localmente, por lo que no se declara que hayan pasado.
- No se iniciaron workflows manuales. No se realizaron escrituras remotas en Supabase/Storage, no se aplicaron migraciones, no se modificó ni desplegó Render y no se generaron costos.
- PR #1 permanece abierta, en Draft y sin fusionar, con base `main`; no se modificó `main`.

- Verificación automática consultada sobre el HEAD de implementación `307f0a1b76fea1b4e982821cbe5894355095c269`: cero ejecuciones para eventos `push` y `pull_request`, y cero checks combinados. CI **sin confirmar**; no equivale a CI aprobado. No se inició ningún workflow manualmente.


## HITO 122 — Recuperación y observabilidad multimedia — 22/12/2026
- Se corrige el alcance de la consulta de `/api/admin/videos`: los trabajos sin `generated_video_storage_path` también deben aparecer mientras el render está pendiente, procesándose o fallido. El panel deja de omitir esos estados.
- Mostrar intentos de render, próxima fecha programada y un resumen de error saneado; no entregar `error_log` bruto al cliente.
- Mantener separadas las señales de render y de sincronización YouTube. La recuperación automática de render continúa en el worker/RPC con máximo de intentos, backoff y token de fencing. El reintento administrativo continúa limitado a la subida privada existente.
- No inventar endpoint ni permiso, ni habilitar reintentos manuales de render, publicación automática, cambios de privacidad o cambios de titularidad.
- Verificación y límites operativos se documentan en el cierre del hito.


### Cierre de verificación Hito 122
- SHA de implementación: `c65f2ef537f2388f2b2a80078a3169ca7d962005`. Workflows automáticos `push`: 2/2 correctos. Workflows `pull_request`: 5/6 correctos; el único fallo es el workflow general de aplicación con seis tests no relacionados con multimedia (Centro de Administración, biblioteca Hito 118 y wizard). TypeScript estricto pasó; los tests multimedia afectados por el cambio se corrigieron y no figuran en el fallo final. No declarar CI global aprobado.
- No se ejecutaron workflows manuales ni pruebas locales. Sin escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegue ni costos. PR #1 permanece abierta y Draft; `main` intacta.


## HITO 123 — Contratos de regresión alineados con la implementación vigente — 22/12/2026
- Se investigaron los seis fallos del workflow general: cuatro tests de Centro de Administración, uno de biblioteca (Hito 118) y uno del wizard de historias vivas.
- Se comprobó que los comportamientos de producto ya estaban implementados correctamente; los tests aún esperaban una dependencia obsoleta (`selectedUser`), una asignación directa en vez de un setter funcional, expresiones regex doblemente escapadas y un texto anterior del selector de estado vital.
- Se actualizaron los contratos para validar el comportamiento actual sin debilitar la cobertura ni eliminar aserciones de privacidad y autorización. Se conserva la exclusión del actor como destinatario de concesión y el fallback a un usuario elegible.
- CI automático sobre `130ff50249d13ba2438963e6d1de1bbe2fab82f0`: 312/312 tests de aplicación; TypeScript y ESLint aprobados; 6/6 workflows PR y 2/2 workflows push aprobados. No se usaron workflows manuales ni tests locales.
- Sin cambios remotos Supabase/Storage, sin despliegue ni cambios Render, sin costo; `main` intacta y PR #1 sin fusionar.


## HITO 124 — Revisión privada adaptable y retorno a biblioteca — 22/12/2026
- La página privada de revisión consulta life_status y presenta una introducción coherente con historias de vida, mascotas y homenajes; deja de describir todo contenido como sepultura.
- La ubicación se rotula de forma neutral y se ofrece «Abrir indicaciones». La revisión incorpora acceso explícito a la biblioteca.
- Se mantienen los filtros de servidor por usuario propietario, is_preview_draft=true e is_public=false, además de Storage privado con URL firmada de 15 minutos.
- Contrato actualizado en tests/dashboard-workspace.test.ts. Commits: 5a31bf3c00987424cb080991f813fd4f2a0e7bfb, dd039cbf3e4a203711fe552a2aa7df9bbc080bf2.
- No se publican historias ni se cambian permisos/roles. Sin operaciones remotas Supabase/Storage, migraciones, despliegue Render, workflows manuales o costos. CI pendiente de consulta automática.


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

## HITO 126 — Reconciliación de biblioteca, editor y vista previa — 22/12/2026
- Se corrige la brecha entre respuesta de guardado y estado visible: el servidor devuelve la instantánea completa y el formulario adopta los valores confirmados, no solo el texto enviado por el cliente. La respuesta lleva `Cache-Control: no-store`.
- Se endurece la precondición de edición: titular autenticado, borrador privado y no contratado. La actualización conserva condiciones de titularidad y privacidad en SQL/API; si el estado cambia o la respuesta no corresponde al borrador esperado, la UI no muestra éxito.
- Se incorpora contrato estático de Hito 126. Sin cambios de publicación, permisos, esquema, migraciones, datos remotos, Storage, Render, infraestructura ni dependencias.
- CI consultado al SHA final; no se ejecutaron pruebas locales ni workflows manuales.
- Cierre de CI: GitHub Actions consultado para `push` y `pull_request` sobre el SHA documental final; no se encontraron ejecuciones y el estado combinado no contiene checks. CI queda **sin confirmar**, no aprobado. No se inició ningún workflow manual.

## HITO 127 — Protección de cambios pendientes y frescura de lectura — 22/12/2026
- Estado de edición pendiente visible; navegación a vista previa bloqueada hasta guardar; navegación interna solicita confirmación explícita para descartar y `beforeunload` protege salida del documento.
- Biblioteca y vista previa privadas son `force-dynamic` y vuelven a consultar el servidor. La vista previa conserva la consulta por `user_id`, `is_preview_draft=true` e `is_public=false`.
- Contrato estático incorporado. Sin cambios remotos, permisos, roles, publicación, esquema, Storage o infraestructura.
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

## HITO 132 — Revisión honesta de privacidad en la vista previa — 22/12/2026
- La lista de revisión de la vista previa privada ya no marca automáticamente como completo el apartado de privacidad cuando existen datos de ubicación. Si hay nombre de cementerio, coordenadas GPS o indicaciones de sector, el punto queda pendiente de decisión del titular y explica que debe revisarse antes de compartir.
- Se añade un acceso directo al editor para revisar o quitar esos datos. Cuando no hay datos de ubicación, el punto se marca completo. La revisión no modifica datos, no publica ni comparte, y mantiene el borrador privado.
- Contrato añadido en `tests/dashboard-workspace.test.ts`; implementación `16e3694f1161a1557d09e4d87e15fea9a1eb1ca5`; contrato `ed6fa09341f1aeb53ec697baae94894f817f0f5b`.
- Sin pruebas locales ni workflows manuales. Sin escrituras remotas Supabase/Storage, migraciones, cambios o despliegues Render, dependencias, recursos ni costos. CI automático sobre el SHA de contrato `ed6fa09341f1aeb53ec697baae94894f817f0f5b`: 2/2 workflows `push` y 6/6 workflows `pull_request` finalizaron `success`. El workflow de aplicación completó TypeScript estricto, 321/321 pruebas y ESLint; los workflows de audio privado, migraciones/PostgreSQL, cola/worker, inventario de vídeo y contrato Docker también finalizaron correctamente. Las validaciones PostgreSQL usaron instancias desechables de CI, no Supabase remoto. El estado combinado no publica checks configurados. Los commits documentales posteriores no tienen ejecuciones propias; el resultado se atribuye únicamente al SHA de implementación/pruebas.

## HITO 133 — Protección de fotografías seleccionadas y operaciones en curso — 22/12/2026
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


## HITO 136 — Resiliencia de la galería en la vista previa privada — 22/12/2026

- La vista previa continúa renderizando el contenido de la historia y las fotografías cuya URL firmada pudo prepararse, aunque falle la firma de otra fotografía. Las fallidas se cuentan y se informan sin revelar detalles internos; el usuario puede volver al editor y actualizar la vista.
- Se preservan los filtros de titularidad y borrador privado, las URLs temporales del bucket privado y la prohibición de publicar/compartir automáticamente.
- Contrato de regresión en `tests/dashboard-workspace.test.ts`; sin cambios de API, esquema, datos o permisos. Sin escrituras remotas, Storage real, migraciones, Render, despliegues, workflows manuales, tests locales, nuevas dependencias ni costos.
- SHA del contrato `59c2e89e3e62346508fdf8a91c8c607a2f3f5318`: sin ejecuciones Actions `push`/`pull_request` y sin checks combinados en la primera consulta. CI **sin confirmar**; no se inició ningún workflow manual.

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
