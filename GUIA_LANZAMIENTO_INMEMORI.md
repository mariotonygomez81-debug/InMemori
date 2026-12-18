# Guía de empaquetado y activación — InMemori

## Arquitectura incluida
El contenedor combina el servidor Next.js y dos workers Python en una sola instancia:
- Next.js: `npm run start`, escucha en `0.0.0.0:$PORT`.
- Supervisor: `python -m workers.worker_supervisor`.
- Worker render: reclamado por el supervisor, concurrencia 1.
- Worker YouTube: reclamado por el supervisor, carga siempre `privacyStatus=private`.
- FFmpeg y Python se instalan en la etapa runtime de `Dockerfile`; las dependencias Python están en `workers/requirements-render.txt` y `workers/requirements-youtube.txt`.
- Tini es PID 1; `start.sh` coordina ambos procesos críticos.

## Construcción y arranque local
Requisitos: Docker con BuildKit y un archivo de entorno local que no se versiona.
```bash
docker build -t inmemori:local .
docker run --rm --env-file .env.worker -p 3000:3000 inmemori:local
```
El archivo `.env.worker` debe contener los valores de desarrollo que correspondan. No copiar credenciales reales al repositorio, Dockerfile, imagen pública ni logs. El contenedor escucha en el puerto 3000 por defecto; Render proporciona `PORT` automáticamente. Para música instrumental, colocar una pista propia/licenciada en una ruta disponible dentro del contenedor o disco persistente y configurar `RENDER_MUSIC_PATH` con esa ruta absoluta. Sin esa variable el video mantiene la narración sin música; nunca descarga audio externo ni incorpora pistas sin derechos confirmados.

## Señales y recuperación
1. Tini recibe SIGTERM/SIGINT del host y los transmite a `start.sh`.
2. `start.sh` envía SIGTERM al servidor Next.js y al supervisor Python.
3. El supervisor detiene simultáneamente los dos workers; cada worker deja de reclamar trabajos nuevos y termina el render/subida en curso.
4. El tiempo máximo de drenaje es `WORKER_GRACEFUL_STOP_SECONDS=100`; luego se fuerza el cierre. Render está configurado con `maxShutdownDelaySeconds: 120`.
5. Si el servidor web o el supervisor termina por una falla, `start.sh` detiene al proceso hermano y sale con código 1. Render administra el ciclo de vida de la instancia y reinicia tras la salida inesperada o tras fallos persistentes del health check.

El supervisor interno reinicia los workers Python caídos con backoff. El health check HTTP de Render consulta `/api/health`, que verifica conectividad REST de Supabase, salud del supervisor/ambos workers y ejecución real de `ffmpeg -version`. Los endpoints internos `/healthz` y `/readyz` del supervisor quedan ligados a loopback.

## Blueprint Render
`render.yaml` declara un único servicio Docker:
- `autoDeployTrigger: off`: los commits no inician despliegues automáticos.
- `numInstances: 1`: evita multiplicar los consumidores de la cola.
- `healthCheckPath: /api/health`.
- `maxShutdownDelaySeconds: 120`.
- Variables sensibles marcadas `sync: false`; el Blueprint no contiene valores de credenciales.

El Blueprint no fija un plan de cómputo. Render aplica el plan predeterminado si se crea un servicio nuevo; revisar y elegir conscientemente CPU/RAM antes de cualquier sincronización, ya que FFmpeg y Next.js comparten memoria. No se creó ni sincronizó un Blueprint, no se creó servicio y no se desplegó.

## Variables que deben proporcionarse por el propietario antes de activar
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY` (secreto)
- `YOUTUBE_CLIENT_ID` (secreto)
- `YOUTUBE_CLIENT_SECRET` (secreto)
- `YOUTUBE_REFRESH_TOKEN` (secreto)
- `RENDER_MUSIC_PATH` (opcional; ruta absoluta a una pista instrumental propia o licenciada, local al contenedor o disco montado; no es una URL)

Los secretos se cargan únicamente en el gestor de secretos del servicio, nunca en GitHub. El bucket `memorial-videos` se mantiene privado.

## Requisitos externos pendientes
1. Revisar y aplicar manualmente las migraciones 001–006 en un proyecto Supabase de desarrollo, nunca por el Dockerfile ni por el Blueprint.
2. Habilitar YouTube Data API v3 y autorizar el canal mediante OAuth desde una estación confiable.
3. Cargar los secretos anteriores en el servicio.
4. Elegir plan de cómputo suficiente para renderizar videos.
5. Construir la imagen y ejecutar pruebas controladas de salud, SIGTERM, recuperación de worker, render privado y subida privada a YouTube.

### Verificación parcial del entrypoint
Se agregó `workers/tests/test_entrypoint.sh`, que prueba con procesos simulados el apagado SIGTERM y las salidas inesperadas de web/supervisor. Se ejecutó la lógica equivalente en el entorno local: los tres escenarios pasaron. Esto no valida el Dockerfile ni los workers Python reales. En el entorno de trabajo no está instalado Docker, por lo que `docker build`, el arranque de la imagen, health checks HTTP y recuperación de workers dentro del contenedor no pudieron ejecutarse. FFmpeg sí está instalado en el host de trabajo (`ffmpeg 7.1.5`), pero no se verificó dentro de la imagen.

## Estado de este documento
El Dockerfile, entrypoint, Blueprint y health checks están versionados. No se ejecutó `docker build` porque Docker no está instalado en el entorno. Sí se ejecutaron comprobaciones shell con procesos simulados y parseo YAML local; no se instalaron dependencias Python/Node ni se ejecutaron los workers reales o health checks HTTP. No se aplicaron migraciones remotas, no se configuraron secretos, no se creó/sincronizó Blueprint y no se desplegó Render.
