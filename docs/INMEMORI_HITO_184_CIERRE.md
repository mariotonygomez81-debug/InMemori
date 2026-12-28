# HITO 184 — cierre del Centro de soporte

Fecha: 2026-12-26
HEAD de partida: d414539db09b1e0a75a7fd3ab066a698df6e721b

## Cambio
Se reparó la validación del offset en las bandejas GET del titular y de administración. La expresión anterior estaba sobreescapada y no aceptaba el valor decimal 0; ahora acepta únicamente dígitos (1–6), con validación de entero seguro y límite de 100.000. La página conserva 50 registros más una fila anticipada.

## Archivos
- src/app/api/support/tickets/route.ts
- src/app/api/admin/support/tickets/route.ts
- tests/support-center.test.ts
- Ambas matrices API de seguridad.
- Prompt Maestro V6, Historial Maestro y Prompt de Diseño UI/UX (anexos append-only).

## Seguridad y alcance
Se mantienen la sesión Supabase Auth y el filtro por titular en la bandeja personal, el contexto administrativo en la bandeja global, el orden estable, los mensajes asociados solo a tickets de la página, private, no-store y Vary: Cookie. No se modificaron datos, esquema, roles, permisos, mensajes ni notificaciones. El Prompt Maestro de Mejoras Futuras permanece intacto.

No se realizaron pruebas locales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render, despliegues ni workflows manuales. CI automática: pendiente de observación tras el commit; no iniciar ni reintentar workflows.

Progreso global estimado: **98% → 98%** (estimación manual, no métrica automática).


## Verificación final
- SHA funcional: cc7c23892b33d602a2311b1e4c6926f004e60a5c.
- CI automática: 10/10 SUCCESS (3 push + 7 pull_request), 0 fallos y 0 pendientes.
- TypeScript estricto: SUCCESS. Suite de aplicación: 400/400 PASS. ESLint: SUCCESS con cinco advertencias preexistentes no relacionadas con este cambio. npm audit: 0 vulnerabilidades.
- PR #1: abierta, Draft, sin merge. main intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- Prompt Maestro de Mejoras Futuras intacto (blob SHA bde231dd62e0f01800505d6312268b2b30caa014).
- No se ejecutaron pruebas locales, workflows manuales, escrituras remotas Supabase/Storage, migraciones remotas, cambios Render ni despliegues.
- Progreso estimado: 98% → 98%.
