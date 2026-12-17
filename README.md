# InMemori

**Homenajes Digitales • Memorias que Trascienden**  
“Sus historias viven para siempre.”

Plataforma Memorial Tech definida por el Blueprint Élite v6.

## Fuente de verdad del proyecto
- [Prompt Maestro v6 Élite](docs/INMEMORI_PROMPT_MAESTRO_V6_ELITE.md)
- [Historial Maestro de Construcción](docs/HISTORIAL_MAESTRO_INMEMORI.md)

Antes de trabajar, leer ambos documentos y verificar el estado real de `main`. Registrar en el historial cada hito con archivos, decisiones, verificaciones, riesgos y SHA del commit.

## Stack
- Next.js 14 App Router + TypeScript estricto
- Tailwind CSS, Lucide
- Supabase SSR / PostgreSQL / Auth / Storage / Realtime
- Zod para validación de entrada

## Desarrollo local
1. Instalar Node.js 20 o superior.
2. Copiar `.env.example` a `.env.local` y completar las variables de un proyecto de desarrollo.
3. Ejecutar `npm install`.
4. Ejecutar `npm run dev`.

Comandos de calidad: `npm run lint`, `npm run typecheck`, `npm run build`.

## Base de datos
La migración inicial está en `supabase/migrations/001_inmemori_elite_schema.sql`. Revisarla y probarla primero en un proyecto Supabase de desarrollo. No ejecutar en producción sin auditoría de RLS, respaldo y autorización explícita.

## Estado
La base de aplicación y el primer esquema están en construcción. La landing inicial es una maqueta de presentación; no implica que checkout, vista previa, autenticación, worker, generación STL ni integraciones estén operativos.


## Worker de videos privados de YouTube
La integración está versionada en `workers/`. Antes de arrancarla:
1. Aplicar manualmente `supabase/migrations/004_youtube_private_uploads.sql` después de 001–003 en Supabase de desarrollo.
2. Crear credenciales OAuth 2.0 tipo Desktop en Google Cloud y habilitar YouTube Data API v3.
3. Ejecutar `workers/youtube_oauth_setup.py` desde una estación confiable y guardar el refresh token únicamente como secreto `YOUTUBE_REFRESH_TOKEN` del worker.
4. Configurar las variables secretas de Supabase service role y YouTube indicadas en [la guía del worker](workers/README_YOUTUBE.md).
5. El renderizador debe subir primero el MP4 al bucket privado `memorial-videos` y marcar el trabajo con `youtube_upload_status='pending'`. El worker procesa esa cola y registra el video como privado.

La integración de renderizador, uploader y panel de progreso está implementada en el repositorio, pero requiere aplicar manualmente las migraciones 004–006 en Supabase de desarrollo, instalar Python/FFmpeg/dependencias, configurar secretos OAuth y ejecutar ambos procesos worker. No se ha verificado ejecución real ni se ha desplegado.


## Worker de renderizado
El renderizador independiente está en workers/queue_worker.py. Genera MP4 720p a partir de las fotografías y la historia del memorial, guarda el archivo primero en el bucket privado memorial-videos y recién entonces marca youtube_upload_status=pending. La guía está en workers/README_RENDER.md. El editor permite encolar mediante RPC solo si el memorial pertenece al usuario, sigue privado y tiene un pedido pago con plan que incluye video. El panel se suscribe a Supabase Realtime, muestra progreso/estado y permite reintentar YouTube sin regenerar el MP4. Para activar el flujo deben ejecutarse ambos procesos worker y aplicarse manualmente las migraciones 004, 005 y 006 en Supabase de desarrollo. No se considera operativo hasta configurar dependencias/FFmpeg, secretos y validar una ejecución real.


La guía operativa completa del renderizador está en [workers/README_RENDER.md](workers/README_RENDER.md). La migración 006 agrega el encolado autenticado y reintentos de render/YouTube; no fue aplicada a ningún proyecto Supabase.
