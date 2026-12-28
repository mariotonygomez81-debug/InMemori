# Hito 218 — búsqueda en Mis órdenes

## Intención
Permitir que una persona encuentre una orden propia por UUID completo o nombre de plan desde «Mis órdenes», sin depender de las páginas ya cargadas.

## Diseño aprobado
Campo «Buscar por ID o plan», envío explícito, acción «Limpiar», filtro de estado combinado y paginación server-side de 50. El servidor autentica al usuario y limita la consulta a `orders.user_id = user.id`.

## Comportamiento
- `q` opcional, trim y máximo 100 caracteres; vacío equivale a no filtrar y más de 100 devuelve 400.
- UUID completo busca coincidencia exacta por `orders.id`.
- Texto busca coincidencia parcial, sin distinguir mayúsculas, en el nombre del plan.
- La búsqueda y el estado se aplican antes del orden y del rango.
- La búsqueda de plan resuelve primero IDs de planes coincidentes y luego filtra órdenes por `plan_id`; si no hay planes coincidentes, devuelve página vacía sin ampliar la consulta.
- No se buscan identificadores de pago, datos de otras personas ni campos privados de proveedor.
- La paginación conserva q y status; los cambios de búsqueda invalidan peticiones anteriores.
- UI accesible, usable en móvil y con estados de carga, error y vacío.

## Seguridad y límites
- Autenticación obligatoria y filtro por propietario antes de devolver órdenes.
- Cache-Control privado/no-store y Vary Cookie.
- No nuevas tablas, migraciones, dependencias, roles, servicios, despliegues ni escrituras remotas.
- PAGE_SIZE 50 y MAX_OFFSET 100000 permanecen.
- Mantener la rama existente y main intacta; PR #1 sigue Draft y sin merge.

## Fuera de alcance
Búsqueda parcial de UUID, búsqueda por identificador de pago o seguimiento, cambios de estados comerciales, exportaciones o cambios del portal de aliados.
