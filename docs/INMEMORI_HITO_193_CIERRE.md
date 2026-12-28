# Hito 193 — Gestión administrativa auditada de relaciones B2B

Fecha: 2026-12-26
HEAD documental de partida: 5d596140cae7f90ee3ef818b37ddb1a4162e902f
HEAD funcional verificado: 83f18a19ac50a1ccec99f9aab06093418a10faac
Estado: **cerrado**. CI funcional y documental final aprobadas.

## Prioridad P0 seleccionada
Tras completar en el Hito 192 los historiales completos del aliado, seguía faltando la administración del ciclo de vida de las relaciones comerciales B2B. Sin esta capacidad, el administrador global no podía vincular de forma controlada una cuenta Usuario como aliado, ajustar su comisión ni suspender/reactivar el vínculo con trazabilidad.

## Alcance implementado
- Directorio server-side en la ruta existente GET /api/admin/commissions?section=accounts, con búsqueda por nombre/correo/UUID, páginas de 50, conteo exacto y orden estable.
- Alta, edición, suspensión y reactivación por POST /api/admin/commissions, acción manage_partner_account, con validación Zod y alcance global.
- Migración versionada 071_admin_partner_account_management.sql; RPC transaccional admin_manage_partner_account valida de nuevo el grant global vigente, bloquea filas, acepta solo perfiles role='user', mantiene códigos únicos y tasas entre 0 y 1, y registra auditoría append-only.
- UI en «Comisiones B2B», visible para administradores globales, con búsqueda, paginación, código, comisión, estado y controles de vinculación/edición.
- La relación comercial permanece separada del tipo de cuenta y de los permisos. La tasa nueva afecta solo órdenes futuras; los snapshots históricos permanecen inmutables.
- Los aliados suspendidos pierden acceso al portal, pero permanecen visibles para administración y pueden liquidarse sus comisiones ya devengadas con pago aprobado.
- Matrices de seguridad existentes actualizadas; sin nueva ruta HTTP, nuevo rol ni dependencia.

## Correcciones incorporadas
- El test de conciliación cubre que una relación suspendida conserva la posibilidad de liquidar órdenes verificadas y prepara el registro respetando el orden de la primera página.
- La respuesta privada de la API de comisiones incluye explícitamente private, no-store y Vary: Cookie.
- El workflow de PostgreSQL desechable aplica y verifica la migración 071; su etiqueta quedó actualizada a 054–071 en el commit documental.

## Verificación del HEAD funcional
- CI automática: 3/3 push + 7/7 pull_request = 10/10 SUCCESS.
- TypeScript estricto SUCCESS; suite de aplicación 408/408 PASS, 0 fallos; ESLint SUCCESS, 0 errores y 5 advertencias no bloqueantes.
- La cadena de migraciones PostgreSQL desechable aplicó 071 y aprobó los tests de autorización, auditoría, unicidad, tasas, grants server-only y liquidación con relación suspendida.
- Sin pruebas locales, workflows manuales, escrituras/migraciones remotas Supabase/Storage, cambios Render ni despliegues.

## Verificación documental final
- HEAD documental: 182411a620d77601ca4a70113793d0e77de33b8d.
- CI automática del commit documental: 3/3 push + 7/7 pull_request = 10/10 SUCCESS; el workflow de cadena migratoria ya identifica la migración 071.

## Estado del repositorio
- Rama de construcción: chore/reproducible-npm-lock.
- PR #1 abierta en Draft, sin merge.
- main intacta: c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.

Progreso global estimado: 92% (manual, provisional y no automático; la gestión B2B está implementada y validada por CI, pero no acredita activación productiva ni E2E con proveedores reales).