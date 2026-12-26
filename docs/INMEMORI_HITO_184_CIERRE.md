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
