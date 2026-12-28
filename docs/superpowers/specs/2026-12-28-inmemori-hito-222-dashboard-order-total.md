# Hito 222 — exactitud del resumen de órdenes del Usuario

## Problema
El dashboard carga hasta 50 órdenes para la lista, pero el indicador «Mis órdenes» mostraba únicamente la longitud de esa primera página como si fuera el total. Una cuenta con más de 50 órdenes podía ver un número incorrecto.

## Decisión
Mantener la paginación existente y solicitar `count: "exact"` en la misma consulta owner-scoped. El indicador usa el total exacto cuando Supabase lo devuelve; si el conteo no está disponible sin error, conserva un fallback honesto basado en la primera página y el indicador `+`. El texto secundario aclara que el recuento de pagos verificados se calcula sobre las primeras órdenes cargadas.

## Seguridad y límites
- Mantener `.eq("user_id", user.id)` en la consulta.
- No ampliar el conjunto de filas ni cambiar el límite de 50.
- No alterar los estados de pago ni las reglas de elegibilidad.
- Sin cambios en APIs, migraciones, RLS, proveedores o infraestructura.

## Validación
Contrato estático en `tests/dashboard-workspace.test.ts`; validación final solo mediante CI automática existente. No ejecutar tests locales ni workflows manuales.
