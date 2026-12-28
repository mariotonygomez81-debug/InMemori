# INMEMORI — Hito 196: coherencia de lenguaje en historias públicas

Fecha: 2026-12-26  
Estado: Cerrado  
HEAD funcional/correctivo: 70ed385b739732118f34dd7640dd37443ae6bdc1  
Progreso global estimado: 94% (manual y provisional)

## Objetivo
Eliminar la discontinuidad de lenguaje que presentaba como «homenaje» a todas las historias públicas, incluso cuando su propósito era historia personal, álbum familiar, celebración o perfil de mascota.

## Implementación
- Página pública con encabezado general «Historias digitales», mensajes de error neutrales y etiquetas del árbol familiar dependientes de story_purpose.
- Texto del video privado neutral, sin asumir que la historia es póstuma.
- Acciones de compartir adaptadas al propósito: «Compartir homenaje» / «Compartir historia», con nombres accesibles y enlace manual coherentes.
- Hoja nativa de compartir: «Homenaje a [nombre]» para memoriales y «Historia de [nombre]» para otras historias.
- Se conserva el comportamiento de compartir nativo, cancelación, copia al portapapeles y fallback manual.

## Archivos funcionales y contratos
- src/app/m/[slug]/page.tsx
- src/components/memorials/MemorialShareActions.tsx
- src/lib/memorial-share.ts
- tests/public-memorial-share.test.ts
- tests/memorial-publication.test.ts

## Seguridad y alcance
No se modificaron publicación, consentimiento, privacidad, APIs, SQL, RLS, roles, Storage, pagos ni proveedores. No se añadió endpoint ni migración. Los contratos mantienen la prueba de cierre seguro cuando falla una lectura secundaria.

## CI automática final
- Push: 2/2 SUCCESS.
- Pull request: 7/7 SUCCESS.
- TypeScript estricto: SUCCESS.
- Suite de aplicación: 412/412 PASS, 0 fallos.
- ESLint: SUCCESS, 0 errores y 5 advertencias no bloqueantes.
- PostgreSQL/cola, cadena de migraciones, audio privado, vídeo read-only, supervisor y Docker runtime contract: SUCCESS.
- La CI inicial encontró expectativas de prueba obsoletas; se corrigieron en commits sucesivos. El commit final indicado es el que quedó completamente aprobado.

## Restricciones respetadas
Sin pruebas locales, workflows manuales, escrituras/migraciones remotas Supabase/Storage, cambios Render, despliegues, recursos nuevos ni costos. Validaciones PostgreSQL solo en entornos desechables de CI.

## Estado GitHub
- Rama: chore/reproducible-npm-lock.
- HEAD funcional/correctivo: 70ed385b739732118f34dd7640dd37443ae6bdc1.
- main: intacta en c8e7e76d279c40f7f44ccfbcb5d87f4844d93bdc.
- PR #1: abierta en Draft, sin merge.
- Comparación: 2237 commits adelante y 2 detrás; no se hizo merge ni rebase.
- Prompt Maestro de Mejoras Futuras intacto, blob SHA bde231dd62e0f01800505d6312268b2b30caa014.

## Criterio de cierre
La presentación pública y el compartir son coherentes con el propósito de la historia y los contratos automáticos están aprobados. Esto no acredita despliegue, activación productiva ni recorridos E2E con proveedores reales. Progreso estimado se mantiene en 94%, manual y provisional.