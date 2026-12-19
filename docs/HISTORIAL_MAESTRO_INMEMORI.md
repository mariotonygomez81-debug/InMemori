
- Defecto concreto: el formulario de vista previa gratuita trataba cualquier error al recuperar el ID guardado en sessionStorage como transitorio. Cuando la API respondía 404 porque el borrador había vencido, ya no existía o había perdido su autorización, el formulario quedaba bloqueado en modo recoveryFailed y solo permitía reintentar indefinidamente. El visitante no podía iniciar una nueva vista previa sin borrar manualmente el almacenamiento del navegador.
- Corrección: una respuesta 404 se trata como estado definitivo: elimina únicamente el puntero local obsoleto, restablece el ID y los contadores de fotografías, desbloquea el formulario y explica que puede crearse una nueva vista previa. Los errores 5xx, de red o de lectura siguen conservando el ID y la ruta de reintento del mismo borrador.
- Regresión en tests/preview-validation.test.ts: verifica que la rama 404 borre el puntero, reinicie el estado, desbloquee la recuperación y preceda a la rama de error transitorio.
- Archivos: src/components/memorials/FreePreviewForm.tsx, tests/preview-validation.test.ts y este Historial Maestro append-only.
- Alcance: recuperación del recorrido gratuito sin registro; no cambia TTL, autorización, almacenamiento de fotos, esquema, APIs, migraciones, dependencias ni servicios remotos.
- Validación: no se ejecutaron pruebas ni builds localmente; el cambio queda sujeto a CI automático gratuito. No se iniciaron workflows manuales.
- Restricciones preservadas: main intacta; PR #1 abierto/draft/sin merge; Render AutoDeploy OFF; costo cero; sin deploy, Docker manual, migraciones ni escrituras remotas Supabase, secretos o recursos nuevos.

## Corte funcional: conservar enlaces B2B ante fallos transitorios de lectura — 2026-12-19

- Defecto concreto: `POST /api/partner/claim-intake` confundía fallos de lectura de Supabase al buscar el hash del token con un enlace inexistente (404), y fallos de lectura del catálogo de planes con un plan retirado o no disponible (409). Una interrupción temporal podía comunicar al cliente que su enlace había dejado de servir y empujar a solicitar otro, aunque el token y el pedido siguieran vigentes.
- Corrección: los errores de consulta del pedido o del plan ahora devuelven 503 recuperable con mensaje genérico; 404 queda reservado para un hash sin pedido y 409 para un plan realmente ausente o un precio/catálogo incompatible. No se altera el token, su expiración, su estado ni la transacción de reclamación.
- Regresión en `tests/partner-claim.test.ts`: comprueba la separación y el orden de las ramas de error transitorio frente a ausencia real para ambas lecturas.
- Archivos: `src/app/api/partner/claim-intake/route.ts`, `tests/partner-claim.test.ts` y este Historial Maestro append-only.
- Alcance: continuidad del reclamo B2B ante errores temporales de lectura; sin cambios en SQL, permisos, tokenización, checkout, pagos, migraciones, dependencias o infraestructura.
- Validación: no se ejecutaron pruebas ni builds locales; queda sujeto a los workflows automáticos gratuitos. No se iniciaron workflows manuales.
- Restricciones preservadas: `main` intacta; PR #1 abierto/draft/sin merge; servicio Render InMemori AutoDeploy OFF; costo cero; sin deploy, Docker manual, migraciones ni escrituras remotas Supabase, secretos o recursos nuevos.

## Corte funcional: distinguir conflictos reales de fallos transitorios al convertir reclamos B2B — 2026-12-19

- Defecto concreto: después de validar el token y consultar el plan, `POST /api/partner/claim-intake` convertía cualquier error de `claim_partner_counter_intake` en HTTP 409. Una caída temporal de PostgreSQL/Supabase, un timeout o un error interno se presentaba como conflicto de negocio, sin señal HTTP recuperable, aunque la conversión atómica no hubiera podido completarse.
- Corrección: solo un conjunto explícito de excepciones de negocio conocidas (token vencido/usado/inválido, pedido no reclamable, plan/precio incompatible, identidad/estado no elegible e idempotencia conflictiva) devuelve 409. Los errores RPC desconocidos y las respuestas de éxito incompletas o malformadas devuelven 503 con mensaje recuperable. Se conserva la clave idempotente generada por el RPC y no se altera la transacción SQL.
- Regresión en `tests/partner-claim.test.ts`: verifica que los fallos RPC no clasificados y los resultados inválidos sean 503, y que la lista explícita de conflictos de negocio siga diferenciada.
- Archivos: `src/app/api/partner/claim-intake/route.ts`, `tests/partner-claim.test.ts` y este Historial Maestro append-only.
- Alcance: resiliencia de la conversión de reclamos B2B ante fallos temporales; sin cambios en SQL, tokens, checkout, pagos, permisos, dependencias ni infraestructura.
- Validación: no se ejecutaron pruebas ni builds localmente; queda sujeto a los workflows automáticos gratuitos. No se iniciaron workflows manuales.
- Restricciones preservadas: `main` intacta; PR #1 abierto/draft/sin merge; servicio Render InMemori AutoDeploy OFF; costo cero; sin deploy, Docker manual, migraciones ni escrituras remotas Supabase, secretos o recursos nuevos.
