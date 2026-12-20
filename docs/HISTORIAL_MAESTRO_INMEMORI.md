

## Vista previa gratuita: impedir guardar un homenaje con fotos sin confirmar — 2026-12-20

- Continuación desde HEAD `2c3bb2c5fec5e9cbc87cfbb7be14cf1e3fc21397` en `chore/reproducible-npm-lock`. Se consultaron Prompt Maestro V6, Historial Maestro y Prompt Maestro de Mejoras Futuras, y se revisó el recorrido de borrador anónimo, fotos temporales, vista previa y claim autenticado.
- **Defecto funcional demostrado:** `GET /api/preview-drafts/[id]` firmaba únicamente fotos `ready` pero contabilizaba como pendientes solo las filas con estado `pending`. Una reserva en otro estado no listo (por ejemplo, `deleting`) desaparecía tanto de la galería como del contador. Además, `AnonymousPreview` ignoraba `pending_photo_count` y ofrecía igualmente crear cuenta/vincular el borrador. El claim final exige que todas las fotos estén `ready`, por lo que el usuario podía avanzar con una vista previa incompleta y recibir después un error al guardar.
- **Corrección:** la API informa como pendientes todas las filas cuyo estado no sea `ready`. La vista previa pública presenta un aviso accesible y un enlace para volver al formulario y reanudar/completar las fotografías; oculta las acciones de registro/claim mientras existan fotos sin confirmar. No se altera el contenido almacenado, los permisos, la transferencia ni las reglas de limpieza.
- **Regresión:** `tests/preview-validation.test.ts` verifica que el contador incluya todo estado no listo y que la vista pública muestre el aviso y no ofrezca el claim hasta completar las fotografías.
- **Commits previstos:** corrección API/UI y regresión en un único commit funcional; este historial se agregará en un commit documental append-only posterior.
- No se ejecutaron pruebas ni builds locales. Los workflows automáticos se revisarán después de que GitHub complete sus disparadores; no iniciar, reintentar ni cancelar workflows manualmente.
- Restricciones preservadas: `main` intacta; PR #1 abierto, draft y sin merge; sin deploy, escrituras/migraciones remotas Supabase, cambios de Render/AutoDeploy, secretos, recursos nuevos ni costos.
