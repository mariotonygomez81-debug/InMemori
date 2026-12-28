# Panel de salud operativa de workers — diseño

## Intención
Dar al Administrador de la plataforma una vista de solo lectura y autenticada del estado individual de los cuatro workers que ya ejecuta el supervisor de InMemori. Permite distinguir fallos reales de funciones que permanecen deliberadamente deshabilitadas por sus latches de seguridad.

## Alcance
- Endpoint GET privado `/api/admin/runtime`, autorizado mediante `getAdminContext()`.
- Lectura exclusiva del supervisor local en loopback, con timeout y caché desactivada.
- Respuesta saneada: estado, proceso vivo, edad del heartbeat, reinicios y estado funcional reportado; nunca variables, tokens, rutas, errores crudos ni secretos.
- Panel dentro de Herramientas del Centro de Administración, refresco manual y periódico, estados de carga/error/reintento.
- Workers: render, YouTube, eliminación de cuentas y limpieza de audio privado.

## No objetivos
No activar workers, abrir latches, modificar variables, reparar/reiniciar procesos, consultar ni escribir datos de Supabase, tocar Storage, Render o YouTube, ni exponer endpoints internos al navegador.

## Enfoques considerados
1. Consultar directamente desde el navegador `/api/health`: descartado porque solo da un resumen booleano y no está diseñado como vista detallada administrativa.
2. Leer el supervisor desde una API autenticada y devolver campos explícitamente permitidos: elegido porque aprovecha el heartbeat ya existente, no requiere nuevas dependencias y conserva los detalles operativos detrás de autorización.
3. Crear una tabla persistente de métricas: descartado por costo, escrituras y duplicación del estado que ya produce el supervisor.

## Decisiones de implementación
- Next.js App Router, Route Handler GET y componente React cliente.
- Timeout de 1,5 segundos al supervisor; respuestas privadas `no-store`.
- Lista allowlist fija de cuatro workers y proyección explícita de propiedades.
- Los latches cerrados se presentan como función deshabilitada de forma deliberada, no como caída del proceso.
- Diseño responsive, accesible y consistente con el panel actual.

## Criterios de aceptación
1. Usuario sin grant administrativo recibe 403 y no se consulta loopback.
2. Administrador obtiene los cuatro workers y solo los campos permitidos.
3. Supervisor inaccesible/JSON inválido produce estado degradado sin filtrar excepciones.
4. UI distingue activo, degradado y deshabilitado deliberadamente; muestra reinicios y antigüedad del heartbeat.
5. Actualización manual y periódica no conserva datos de un usuario ni permite operaciones mutativas.
