# Prueba concurrente aislada — rate limiting 023

Este procedimiento prepara una prueba de concurrencia; no forma parte del CI normal y no se ejecuta automáticamente. Nunca usar producción ni Supabase remoto.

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
