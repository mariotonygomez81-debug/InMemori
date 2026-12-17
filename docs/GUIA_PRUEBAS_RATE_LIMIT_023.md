# Prueba concurrente aislada — rate limiting 023

Este procedimiento prepara una prueba de concurrencia; no forma parte del CI normal y no se ejecuta automáticamente. Nunca usar producción ni Supabase remoto.

## Identificación confiable de IP en Render

El código de rate limiting usa exclusivamente `CF-Connecting-IP` y valida que contenga una IPv4/IPv6 válida. No usa `X-Forwarded-For` ni `X-Real-IP`, porque pueden contener valores aportados por el cliente o cadenas de proxies. Si falta el encabezado Cloudflare confiable, el endpoint falla cerrado con 503 en lugar de agrupar usuarios bajo una IP inventada.

Render explica que el tráfico de sus servicios web pasa por Cloudflare y que este establece `CF-Connecting-IP` con la IP del visitante, reemplazando el valor que pudiera enviar el cliente: https://render.com/articles/host-pocketbase-on-render. La guía de Render sobre proxying también distingue el valor validado de `CF-Connecting-IP` de una cadena `X-Forwarded-For` sin validar: https://render.com/articles/how-to-proxy-analytics-through-your-own-domain. MDN advierte que `X-Forwarded-For` solo es confiable cuando se selecciona la dirección añadida por proxies de confianza conocidos: https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For.

Antes de habilitar el rate limit en producción, verificar en staging el encabezado en el dominio `onrender.com` y en cada dominio personalizado, incluyendo una solicitud con `CF-Connecting-IP` y `X-Forwarded-For` falsificados. La comprobación debe confirmar que el edge reemplaza `CF-Connecting-IP`; esta prueba no se ejecutó desde este hito.

## Requisitos

- PostgreSQL desechable local/efímero, sin datos de usuario.
- pgbench instalado.
- Conexión con permisos para aplicar migraciones en esa base y asumir service_role.
- Ejecutar la migración 023 únicamente en esa base desechable, bajo autorización explícita.

## Ejecución manual (no ejecutada en este hito)

1. Crear una base PostgreSQL descartable.
2. Aplicar allí supabase/migrations/023_durable_public_api_rate_limits.sql.
3. Ejecutar 100 llamadas concurrentes contra la misma clave:

```sh
pgbench -n -c 20 -j 10 -t 5 -f supabase/tests/023_rate_limit_concurrency.sql "$INMEMORI_RATE_LIMIT_DATABASE_URL"
```

4. Verificar el contador atómico:

```sql
select hits
from public.public_api_rate_limits
where scope = 'inmemori-concurrency-test'
  and key_hash = repeat('a', 64);
```

Resultado esperado: hits = 25, independientemente del orden de finalización; las llamadas restantes deben devolver allowed = false. Si el contador supera 25, la función no protege correctamente ante concurrencia. Si es inferior, revisar el rol, la ventana UTC y errores de conexión.

5. Destruir la base desechable al terminar. La clave fija del harness solo identifica este test; no contiene datos personales.

## Restricciones

- No ejecutar contra Supabase remoto, staging con datos reales ni producción.
- No ejecutar desde CI por defecto.
- La migración 023 permanece versionada y sin aplicar desde esta tarea.
