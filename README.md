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
