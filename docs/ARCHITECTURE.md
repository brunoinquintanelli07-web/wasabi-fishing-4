# Arquitectura

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/` | Rutas, layouts y estilos globales. Sin lógica de juego. |
| `src/features/<dominio>/` | Código de un dominio: `auth`, `players`, `scenes` y `scoreboard`. |
| `src/components/` | Piezas de interfaz compartidas. |
| `src/components/three/` | Piezas 3D compartidas entre escenarios. |
| `src/lib/supabase/` | Cliente de Supabase, solo para el servidor. |
| `src/proxy.ts` | Renueva la sesión y redirige a `/login`. |
| `supabase/migrations/` | Esquema de la base de datos. |
| `scripts/seed-users.ts` | Crea los usuarios. |
| `src/config.ts` | Constantes del juego. |

## Escenarios

- `src/features/scenes/registry.ts` contiene solo metadatos. El menú lo usa sin cargar Three.js.
- `available: false` muestra un escenario como «Pendiente» y su ruta responde 404.
- Cada escenario tiene su carpeta en `src/features/scenes/<id>/` y se carga bajo demanda desde `SceneView`.
- Todo se genera por código: no hay modelos ni imágenes que descargar. `layout.ts` reúne las medidas, en metros, y la cámara.
- El agua (`PondWater`) redibuja el reflejo cada tres cuadros y las sombras se calculan una vez, porque la cámara y los objetos no se mueven. Si algo que proyecta sombra empieza a moverse, hay que cambiarlo en `world.ts`.
- Todos usan `FixedCameraCanvas`, que fija la cámara en primera persona.
- Los elementos sin referencia fotográfica se modelan como provisionales, en componentes separados y fáciles de reemplazar.

## Ranking y capturas

- `src/features/scoreboard/` contiene las consultas y las listas. Las páginas `/ranking` y `/historial` y el panel del juego usan las mismas.
- `ScoreboardPanel` se abre sobre la escena con P o con el botón, sin desmontar el juego. Pide datos nuevos a `/api/scoreboard` en cada apertura.
- Los empates comparten posición. Un jugador con 0 puntos no tiene posición.
- `species.illustration` es una ruta dentro de `public/`. Sin ilustración se muestra una silueta provisional.

## Autenticación

- Supabase Auth guarda las contraseñas cifradas con hash y gestiona las sesiones.
- Supabase identifica por email. `usernameToEmail` convierte cada nombre en una dirección interna que no recibe correo.
- Todas las llamadas a Supabase salen del servidor. Las cookies de sesión son `httpOnly`.
- `proxy.ts` es un primer filtro. Cada página privada y cada acción del servidor debe llamar a `requirePlayer()`. Las rutas de `/api/` no redirigen: usan `getPlayer()` y responden 401.
- Una sesión sin perfil no da acceso.

## Datos

- `profiles` guarda identificador, nombre de usuario y puntos (0 al inicio).
- `species` guarda las especies y `catches` una fila por captura: jugador, especie, escenario, peso, puntos y fecha.
- Un trigger suma los puntos al perfil en la misma transacción que guarda la captura. No sumar puntos por otro camino.
- Row Level Security permite a cada jugador leer todos los perfiles, especies y capturas. Ningún jugador puede escribir: el navegador nunca decide puntos ni pesos.
- Las capturas solo se insertan con `service_role`. La pesca necesitará una acción del servidor que las valide, y la clave secreta en Vercel.
- Inventario y estadísticas serán tablas nuevas que referencien `profiles.id`.

## Seguridad

- El repositorio es público. No incluir contraseñas, nombres de usuario, claves ni fotografías privadas.
- `SUPABASE_SECRET_KEY` omite Row Level Security. Por ahora solo la usa el script local.
