# Administración segura de InMemori

## Modelo de cuentas y autorización vigente

InMemori tiene exactamente dos tipos de cuenta: `user` (Usuario) y `admin` (Administrador de la plataforma). No existe un tipo de cuenta Superadministrador ni Partner.

Las facultades administrativas se conceden mediante `public.admin_access_grants`, independientemente del tipo de cuenta:
- `admin` + alcance `operations`: operaciones de plataforma autorizadas.
- `admin` + alcance `global`: herramientas globales, concesiones/revocaciones administrativas, auditoría y catálogo según las APIs existentes.

El alcance no crea un tercer tipo de cuenta. Las relaciones comerciales B2B viven en `public.partner_accounts`; no otorgan autorización administrativa ni alteran `profiles.role`.

## Fuente de autoridad

- La sesión se valida en servidor mediante Supabase Auth `getUser()`.
- `getAdminContext()` consulta `get_current_admin_access()` en cada solicitud y falla cerrado ante ausencia/error.
- Middleware, página SSR y rutas `/api/admin/*` vuelven a validar autorización.
- No se confía en `user_metadata`, `app_metadata`, estado local, parámetros del navegador ni visibilidad de botones.
- Los cambios de acceso requieren un actor con alcance global, un usuario existente y un motivo validado. Las RPC transaccionales registran auditoría. No se permite que el actor se conceda o revoque su propio acceso desde ese flujo.

## Identidad administrativa designada

El bootstrap de la identidad designada compara el correo real de `auth.users` en el servidor/base de datos; nunca usa metadatos editables por el cliente. La migración versionada no crea una cuenta de Auth ni inventa una identidad. Si la cuenta no existe, la concesión no se materializa hasta que exista una identidad real elegible. No incluir secretos en el repositorio.

## Capacidades y límites

| Capacidad | Alcance operations | Alcance global |
|---|---:|---:|
| Métricas agregadas reales | Sí | Sí |
| Consultar órdenes y estado de pago verificado | Sí | Sí |
| Avanzar etapas logísticas autorizadas | Sí | Sí |
| Directorio de homenajes (solo metadatos operativos) | Sí | Sí |
| Consultar contenido privado, GPS o galerías privadas | No | No |
| Moderar condolencias o cápsulas personales | No | No |
| Cambiar publicación o consentimientos personales | No | No |
| Marcar pagos como aprobados manualmente | No | No |
| Conceder/revocar acceso administrativo | No | Sí |
| Consultar auditoría global | No | Sí |
| Gestionar precios para nuevas órdenes | No | Sí, mediante la herramienta existente |

Las transiciones logísticas solo pueden ocurrir en los estados y condiciones validados por la API/RPC; el panel no sustituye la verificación del proveedor de pago. La generación de placa QR se ofrece únicamente cuando la orden y el plan verifican elegibilidad, y utiliza enlaces privados de duración limitada.

## Privacidad y auditoría

Las consultas administrativas exponen únicamente los campos necesarios para operación. El directorio de homenajes no devuelve biografías, coordenadas, PIN, condolencias ni cápsulas. La auditoría registra actor, acción, objetivo, fecha y metadatos operativos limitados; no debe contener secretos ni contenido personal privado.

La interfaz diferencia carga, resultados vacíos, errores y estados contradictorios. Una combinación `is_public=true` y `is_preview_draft=true` se señala como inconsistente, nunca como publicación válida. El panel no corrige automáticamente esos datos.

## Cambios de infraestructura

Las migraciones SQL permanecen versionadas para revisión. Su presencia en GitHub no implica aplicación en Supabase remoto. Los cambios remotos, políticas, credenciales, integraciones y despliegues requieren autorización y verificación independientes. No iniciar workflows manuales.
