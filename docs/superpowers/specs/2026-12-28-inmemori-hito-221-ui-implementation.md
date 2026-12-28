# Hito 221 — Diseño de implementación UI/UX InMemori 1.0

**Estado:** implementación en código incorporada; CI automática pendiente de verificación.  
**Referencia visual:** Figma «InMemori 1.0 — Rediseño de interfaz», pantallas de portada pública, espacio personal desktop/mobile y Centro de Administración.  
**Alcance:** traducción de la composición visual al App Router y componentes actuales, preservando flujos y permisos reales.

## Decisiones
- Usar la paleta editorial de V6: alabastro, verde bosque, salvia y bronce; mantener Playfair Display/Inter del layout existente.
- Portada pública: navegación horizontal desktop, navegación móvil persistente, hero editorial y CTA hacia la vista previa gratuita; conservar QrScanDemo, FreePreviewForm, catálogo de planes y navegación por secciones.
- Usuario: sidebar persistente desktop, navegación móvil de cinco destinos y topbar ligera; mantener consultas autenticadas y componentes reales.
- Administración: menú lateral coherente con Figma, sin alterar pestañas condicionadas por permisos ni handlers existentes.
- No introducir dependencias, datos de muestra, endpoints, migraciones ni acciones remotas.

## Criterios de aceptación
- [x] La portada muestra jerarquía editorial y CTA funcional hacia la vista previa.
- [x] Los enlaces de Mascotas e Historias en vida apuntan a rutas existentes.
- [x] Dashboard mantiene owner scope y todos sus paneles funcionales; sidebar desktop y navegación móvil presentes.
- [x] Admin conserva scope y acciones reales; sidebar y estados activos accesibles.
- [x] Responsive, foco visible y movimiento reducido preservados.
- [ ] Contratos de UI incorporados y CI automática final verificada.

## Límites
- No despliegue ni prueba visual contra producción por restricciones de liberación.
- El mockup Figma contiene contenido demostrativo; ningún dato ficticio se traslada a la aplicación.
