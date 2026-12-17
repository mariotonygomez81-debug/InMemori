# Panel de Administración InMemori — Hito 034

## Modelo de autorización

El panel no usa perfiles heredados, user_metadata, app_metadata, valores del navegador ni ocultación de botones como fuente de autoridad.

La migración 021_secure_admin_console.sql crea admin_access_grants, con una concesión por usuario:
- admin + operations: operaciones de plataforma autorizadas.
- superadmin + global: operaciones globales, gestión de concesiones administrativas y auditoría.

La tabla no es legible ni modificable por anon o authenticated. Las decisiones de acceso se resuelven en PostgreSQL mediante get_current_admin_access(), is_admin() e is_superadmin(). El middleware, la página SSR y todas las APIs administrativas vuelven a validar la concesión efectiva.

**Alcance actual:** el esquema de InMemori todavía no contiene una entidad institutions ni membresías institucionales. Por eso operations significa operaciones de la plataforma InMemori completa; no simula límites por institución. Si el producto incorpora multiinstitución, habrá que añadir entidad, membresías y scope por institución en una migración futura antes de prometer aislamiento institucional.

## Alta inicial de administradores

La migración importa perfiles existentes cuyo profiles.role='admin' fue creado por la configuración confiable del trigger original. Los metadatos enviados por el usuario no asignan privilegios.

Para un superadministrador inicial se utiliza una configuración de base de datos administrada por el operador, nunca una variable enviada desde el cliente:

~~~sql
ALTER DATABASE postgres SET app.settings.superadmin_email = 'correo-verificado@dominio.example';
~~~

El correo debe corresponder a una identidad real y verificada en Supabase Auth. La migración 021 consulta esa configuración durante su instalación y el trigger de Auth aplica la concesión a futuros registros coincidentes. Si la identidad ya existía antes de configurar el valor, el operador debe ejecutar una única vez el siguiente bootstrap en SQL Editor con privilegios de base de datos:

~~~sql
INSERT INTO public.admin_access_grants(user_id, access_level, scope, reason_code)
SELECT id, 'superadmin', 'global', 'configured_superadmin_bootstrap'
FROM auth.users
WHERE lower(email) = lower(current_setting('app.settings.superadmin_email', true))
  AND email_confirmed_at IS NOT NULL
ON CONFLICT (user_id) DO UPDATE
SET access_level='superadmin', scope='global', revoked_at=NULL,
    reason_code='configured_superadmin_bootstrap';
~~~

No se debe copiar la dirección de correo en el repositorio. La primera concesión es una operación privilegiada de infraestructura; después, las altas y revocaciones se realizan desde el panel y quedan auditadas. El superadministrador no puede modificar ni revocar su propia concesión desde la interfaz.

## Capacidades y límites

| Capacidad | Administrador | Superadministrador |
|---|---:|---:|
| Métricas reales de plataforma | Sí | Sí |
| Consultar órdenes y pago verificado | Sí | Sí |
| Marcar impreso / despachar con seguimiento | Sí | Sí |
| Directorio de homenajes (solo lectura) | Sí | Sí |
| Ver biografías, GPS, galerías privadas o cápsulas | No | No |
| Leer/moderar condolencias privadas | No | No |
| Cambiar publicación o consentimientos personales | No | No |
| Cambiar precio o marcar pagos manualmente | No | No |
| Conceder/revocar administradores | No | Sí |
| Consultar auditoría administrativa | No | Sí |

Las órdenes solo se pueden avanzar por las transiciones logísticas ready_to_print → printed y printed → shipped. Ambas requieren pago confirmado por Mercado Pago (mp_payment_id, paid_at y mp_provider_status='approved'). La API nunca modifica la confirmación del proveedor.

Las consultas privilegiadas del panel usan APIs server-side con service role después de autenticar al usuario y comprobar la concesión. Se revocó el acceso directo de administradores a filas privadas de órdenes, memoriales, render jobs y medios; el propietario mantiene sus políticas. Las operaciones de escritura vuelven a comprobar al actor dentro de RPC transaccionales.

## Auditoría

admin_audit_events registra actor, acción, tipo/ID de objetivo, fecha y metadatos limitados. No almacena mensajes de condolencias, biografías, datos GPS, credenciales, identificadores de pago ni códigos completos de seguimiento (solo sus últimos cuatro caracteres).

## Activación

1. Revisar y aplicar manualmente migraciones 001–021 en un entorno Supabase controlado.
2. Configurar app.settings.superadmin_email y bootstrap del usuario inicial si ya existía.
3. Verificar get_current_admin_access() con el usuario de prueba y confirmar que un perfil con role='admin' sin concesión activa no obtiene acceso.
4. Verificar APIs /api/admin/*, dashboard y auditoría.
5. Solo después de pruebas y autorización explícita, planificar migración remota y despliegue.

Este hito no aplica migraciones remotas, no despliega Render ni configura credenciales.
