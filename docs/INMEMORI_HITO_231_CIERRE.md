# Cierre Hito 231 — claridad de vista previa privada y herramientas del plan

**Fecha:** 28 de diciembre de 2026  
**Estado:** CERRADO — CI aprobada y deploy LIVE.

## Objetivo
Aclarar que la vista previa privada se puede crear gratuitamente, mientras que el asistente completo del plan se habilita después de verificar/confirmar el pago.

## Implementación
- `src/components/dashboard/OrderStatusItem.tsx`: mensaje de orden no pagada explicita que se puede crear una vista previa privada sin pagar y que el asistente completo se habilita al verificar el pago.
- `src/app/dashboard/page.tsx`: el dashboard distingue vista previa privada gratuita y herramientas completas del plan tras confirmar el pago.
- `tests/dashboard-workspace.test.ts`: regresiones para ambos mensajes y para la frontera de acceso gratuito/pago.
- Commits: `abe3f342451bdc31e9a21f2f034a6ebeb605f2dc`, `c753b0ba7a2e9d4bd580d1694d27196c6e7d7dc0`, `0db5e3bba0dee7da8c884ec2d0900a441b9fab0e`, `9a82dedef523e7872a90ab391e3e497b6733dc22`.

## Verificación
- CI automática #2164, #2165 y #2166: SUCCESS.
- Render service: `srv-dcia3jec6qcc73b60s00`.
- Deploy existente: `dep-dcpdb2lckfvc73bds4kg`.
- Build: `succeeded`; evento final: `deploy_ended`, `deployStatus=succeeded`; estado final del deploy: `live`.
- Commit desplegado: `9a82dedef523e7872a90ab391e3e497b6733dc22`.
- Servicio: `https://inmemori.onrender.com`; health-check path configurado: `/api/health`. Render aceptó el deploy como LIVE; no se obtuvo una petición HTTP independiente al endpoint.
- Render continúa en plan Free, una instancia, branch `main`, AutoDeploy OFF. No se inició otro deploy.

## Límites y seguridad
No se ejecutaron tests locales ni workflows manuales. No se hicieron escrituras en Supabase/Storage, cambios de roles/permisos, operaciones financieras ni cambios de configuración Render. No se declara recorrido E2E autenticado ni validación visual en dispositivo real. Figma permanece View-only y no fue modificado. El documento de Mejoras Futuras se mantuvo exclusivamente en lectura y no se modificó.

## Resultado
Hito 231 cerrado como mejora incremental de claridad, cubierta por CI y desplegada en producción. No constituye rediseño integral. Progreso global: **96% provisional**, sin incremento hasta demostrar recorridos autenticados e integraciones comerciales de extremo a extremo.
