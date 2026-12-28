# Arquitectura

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/` | Rutas, layouts y estilos globales. Sin lógica de juego. |
| `src/features/<dominio>/` | Código de un dominio: `auth`, `players` y `scenes`. |
| `src/components/three/` | Piezas 3D compartidas entre escenarios. |
| `src/lib/supabase/` | Cliente de Supabase, solo para el servidor. |
| `src/proxy.ts` | Renueva la sesión y redirige a `/login`. |
| `supabase/migrations/` | Esquema de la base de datos. |
| `scripts/seed-users.ts` | Crea los usuarios. |
| `src/config.ts` | Constantes del juego. |

## Escenarios

- `src/features/scenes/registry.ts` contiene solo metadatos. El menú lo usa sin cargar Three.js.
- Cada escenario tendrá su carpeta en `src/features/scenes/<id>/` y se cargará bajo demanda.
- `PlaceholderScene` ocupa el lugar de los escenarios que aún no tienen fotografías.
- Todos usan `FixedCameraCanvas`, que fija la cámara en primera persona.
- Los elementos sin referencia fotográfica se modelan como provisionales, en componentes separados y fáciles de reemplazar.

## Autenticación

- Supabase Auth guarda las contraseñas cifradas con hash y gestiona las sesiones.
- Supabase identifica por email. `usernameToEmail` convierte cada nombre en una dirección interna que no recibe correo.
- Todas las llamadas a Supabase salen del servidor. Las cookies de sesión son `httpOnly`.
- `proxy.ts` es un primer filtro. Cada página privada y cada acción del servidor debe llamar a `requirePlayer()`.
- Una sesión sin perfil no da acceso.

## Datos

- `profiles` guarda identificador, nombre de usuario y puntos (0 al inicio).
- Row Level Security permite a cada jugador leer su perfil. Ningún jugador puede modificarlo.
- Capturas, inventario y estadísticas serán tablas nuevas que referencien `profiles.id`.

## Seguridad

- El repositorio es público. No incluir contraseñas, nombres de usuario, claves ni fotografías privadas.
- `SUPABASE_SECRET_KEY` omite Row Level Security. Solo la usa el script local.
