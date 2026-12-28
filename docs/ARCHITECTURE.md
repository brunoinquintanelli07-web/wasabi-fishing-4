# Arquitectura

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/` | Rutas, layouts y estilos globales. Sin lógica de juego. |
| `src/features/<dominio>/` | Código de un dominio: `scenes` hoy; `auth` y `players` en las próximas etapas. |
| `src/components/three/` | Piezas 3D compartidas entre escenarios. |
| `src/config.ts` | Constantes del juego. |

## Escenarios

- `src/features/scenes/registry.ts` contiene solo metadatos. El menú lo usa sin cargar Three.js.
- Cada escenario tendrá su carpeta en `src/features/scenes/<id>/` y se cargará bajo demanda.
- Todos usan `FixedCameraCanvas`, que fija la cámara en primera persona.
- Los elementos sin referencia fotográfica se modelan como provisionales, en componentes separados y fáciles de reemplazar.

## Datos (etapas 2 y 3, por implementar)

- Supabase guardará credenciales, sesiones y puntos.
- La tabla de perfiles tendrá identificador, nombre de usuario y puntos (0 al inicio).
- Row Level Security permitirá leer los puntos, pero no modificarlos desde el navegador. Solo el servidor los escribirá.
- Capturas, inventario y estadísticas serán tablas nuevas que referencien el identificador del usuario.

## Seguridad

- El repositorio es público. No incluir contraseñas, claves ni fotografías privadas.
- Las variables con prefijo `NEXT_PUBLIC_` llegan al navegador. Las demás son exclusivas del servidor.
