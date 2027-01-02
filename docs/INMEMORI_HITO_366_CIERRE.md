# INMEMORI — CIERRE HITO 366

**Fecha:** 2027-01-02  
**Rama:** `main`  
**Baseline ponderado global:** **77,43%**

## Defecto P1 y corrección
La revisión detectó que cuatro mutaciones autenticadas mediante sesión/cookies no aplicaban la protección CSRF común antes de procesar la solicitud:
1. `src/app/api/checkout/route.ts`
2. `src/app/api/checkout/retry/route.ts`
3. `src/app/api/partner/claim-intake/route.ts`
4. `src/app/api/time-capsules/delivery-checkout/route.ts`

Las cuatro rutas incorporan `isCrossSiteMutation(request)` como primera comprobación de POST. Las solicitudes cross-site, Origin null o carentes de metadatos/credenciales admitidas reciben 403 antes de leer el cuerpo, resolver la sesión o ejecutar efectos secundarios. Se conservan las solicitudes same-origin y las credenciales explícitas de servidor contempladas por el helper.

## Pruebas
Se creó `tests/csrf-api-coverage.test.ts` y se incorporó al script `test:preview` de `package.json`. Comprueba cobertura de los cuatro endpoints y los casos cross-origin, null-origin, sin metadatos, same-origin, Bearer y webhook firmado.

## Evidencia CI
- [Workflow #53231935358 — Anonymous preview, commercial landing and partner portal checks](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/53231935358): **SUCCESS**, intento 1, commit `5b0cf0e66a926ba6c7e07bf33eaba87529e7e63b`. Instalación, npm audit informativo, TypeScript estricto, contratos de cápsulas/pagos/adjuntos, cifrado y binarios, Support Center, suite de aplicación (incluida la prueba CSRF), ESLint y build Next.js de producción: SUCCESS.
- [Workflow #53231886383 — private time-capsule contracts](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/53231886383): **SUCCESS**, intento 1, commit `ecbd6eeb0b36b9b8411bac59ac9e3a114c86a2a1`. Contratos privados y pruebas de base de datos PostgreSQL efímera: SUCCESS.
- [Workflow #53231886315 — Docker runtime contracts](https://github.com/mariotonygomez81-debug/InMemori/actions/runs/53231886315): **SUCCESS**.
- El smoke de contenedor #53231935382 estaba en curso al momento de cerrar. Es una verificación complementaria; no se presenta como despliegue Render ni como prueba de Supabase remoto.

## Commits
- `2cb134fb91ab76ddd0665699c2d5e4621fb70403` — guard CSRF checkout.
- `4dc4a6d13218e455bca920cf0a61a0b09b794c72` — guard CSRF retry.
- `94ab1d43f6293bace9041524e6afb1dce5f663cf` — guard CSRF claim aliado.
- `ecbd6eeb0b36b9b8411bac59ac9e3a114c86a2a1` — guard CSRF checkout cápsulas.
- `24d0eeb74e9f9d3e10a722d012415d389fc232a9` — pruebas CSRF.
- `5b0cf0e66a926ba6c7e07bf33eaba87529e7e63b` — inclusión en test:preview.

## Límites y estado
- No se modificó ni desplegó Render.
- No se aplicaron migraciones ni escrituras en Supabase remoto.
- `PROMPT_MAESTRO_MEJORAS_FUTURAS_INMEMORI.md` permanece intacto y en solo lectura.
- Baseline global permanece en **77,43%**: la etapa reduce riesgo y agrega cobertura, pero no incorpora una capacidad funcional visible nueva.

**Hito 366 cerrado con CI de aplicación SUCCESS.**

## Continuidad — Hito 367
Continuar auditoría P0/P1 de las demás mutaciones autenticadas y superficies de permisos/aislamiento, reutilizando la guardia CSRF compartida y ampliando cobertura donde la inspección demuestre omisiones. Evitar cambios masivos sin evidencia. Mantener main y las restricciones de no despliegue/no escrituras remotas salvo autorización concreta.
