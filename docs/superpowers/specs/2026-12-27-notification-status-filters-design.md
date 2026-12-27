# Hito 211 — Filtros de notificaciones por estado

## Intención
Completar la bandeja privada de notificaciones del titular para que pueda alternar entre todos los avisos y los pendientes de lectura sin perder el contador real ni la paginación. La mejora reduce fricción en el espacio del usuario y opera sobre el feed ya existente.

## Objetivos
- Añadir filtros accesibles «Todos» y «Sin leer» en el Centro de notificaciones.
- Filtrar en servidor para que la paginación de 50 elementos corresponda al conjunto seleccionado, no solo a la página ya cargada.
- Mantener unreadCount como total real de avisos sin leer de la cuenta, incluso al visualizar «Todos».
- Al marcar como leído desde «Sin leer», actualizar la lista filtrada desde el servidor para que el aviso desaparezca y la página siga coherente.
- Mantener autenticación de sesión, user.id como único alcance de titular, respuestas private, no-store, validación de offset y manejo de consultas fallidas.

## No objetivos
- No modificar esquema, migraciones, triggers, políticas RLS ni datos remotos.
- No cambiar los eventos que generan notificaciones, las acciones PATCH existentes ni enlaces de destino.
- No agregar roles, permisos, proveedores, dependencias, servicios o recursos.
- No desplegar ni habilitar integraciones bloqueadas.

## Enfoque técnico
Extender GET /api/notifications con el parámetro opcional status=all|unread (por defecto all). El servidor valida el valor y aplica .is(read_at, null) al feed únicamente cuando status=unread; la consulta separada del contador sigue contando todos los pendientes del titular autenticado. La UI conserva el filtro seleccionado en estado React, incluye el estado en cada solicitud y reinicia la paginación al cambiarlo. Tras una mutación confirmada desde el filtro «Sin leer», vuelve a consultar la primera página para retirar el elemento leído y conservar una página coherente.

## Alternativas consideradas
1. Filtrar solo los elementos ya cargados en el navegador: descartado porque páginas posteriores podrían contener avisos sin leer que no están cargados.
2. Hacer una ruta o endpoint separado para no leídos: descartado porque duplicaría autenticación, manejo de errores y paginación.
3. Extender el endpoint actual con un filtro validado: elegido porque reutiliza el contrato, preserva el conteo global y evita superficie adicional.

## Restricciones
- Mantener el modelo de dos cuentas y la autorización existente.
- Toda consulta de avisos debe incluir .eq(user_id, user.id).
- No aceptar identificadores de titular desde query/body.
- Respuestas privadas sin caché.
- Paginación server-side de 50 y límite de offset 100000.
- No tocar main, no fusionar PR, no desplegar, no escribir en Supabase remoto/Storage, no modificar Render ni iniciar workflows manuales.
- No ejecutar tests locales; verificar exclusivamente CI automática existente.

## Archivos
- Modificar src/app/api/notifications/route.ts: validar filtro y limitar feed unread.
- Modificar src/components/dashboard/NotificationCenter.tsx: controles accesibles, solicitudes filtradas y coherencia al marcar como leído.
- Modificar tests/notifications.test.ts: contratos de API, aislamiento por titular, filtros, paginación y UI.
- Actualizar los documentos rectores permitidos al cerrar el hito; Prompt Maestro de Mejoras Futuras permanece intacto.

## Aceptación
- GET acepta status=all y status=unread; rechaza otros valores con HTTP 400.
- El filtro unread se aplica a la consulta del feed autenticado, y el contador total se mantiene separado.
- El usuario puede cambiar filtros sin mezclar páginas ni conservar un offset del filtro anterior.
- Marcar un aviso como leído desde «Sin leer» lo retira del feed mediante una recarga confirmada.
- Las pruebas de contrato y CI existente pasan. Sin afirmaciones de despliegue o prueba productiva.