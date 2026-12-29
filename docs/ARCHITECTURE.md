# Arquitectura

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/` | Rutas, layouts y estilos globales. Sin lógica de juego. |
| `src/features/<dominio>/` | Código de un dominio: `auth`, `game`, `players`, `scenes` y `scoreboard`. |
| `src/components/` | Piezas de interfaz compartidas. |
| `src/components/three/` | Piezas 3D compartidas entre escenarios. |
| `src/lib/supabase/` | Cliente de Supabase, solo para el servidor. |
| `src/proxy.ts` | Renueva la sesión y redirige a `/login`. |
| `supabase/migrations/` | Esquema de la base de datos. |
| `scripts/` | `npm run setup`: migraciones y usuarios. |
| `tests/` | Reglas del juego, con el runner de Node. |
| `src/config.ts` | Constantes del juego. |

## Escenarios

- `src/features/scenes/registry.ts` contiene solo metadatos. El menú lo usa sin cargar Three.js.
- `available: false` muestra un escenario como «Pendiente» y su ruta responde 404.
- Cada escenario tiene su carpeta en `src/features/scenes/<id>/` y se carga bajo demanda desde `SceneView`.
- Todo se genera por código: no hay modelos ni imágenes que descargar. `layout.ts` reúne las medidas, en metros, y la cámara.
- El agua (`PondWater`) redibuja el reflejo cada dos cuadros si la cámara se mueve y cada tres si no. Las sombras se calculan una vez, porque los objetos no se mueven. Si algo que proyecta sombra empieza a moverse, hay que cambiarlo en `world.ts`.
- `layout.ts` no importa Three.js: el servidor lo usa para comprobar desde dónde y hacia dónde se lanza.
- Cada escenario entrega una `SceneDefinition` a `Game`, que aporta cámara, controles, caña, HUD y paneles.
- Los elementos sin referencia fotográfica se modelan como provisionales, en componentes separados y fáciles de reemplazar.

## Juego

- `src/features/game/catalog.ts` reúne especies, carnadas y cañas con todos los números de balance.
- `bite.ts` sortea en el servidor qué pica. El navegador no conoce la especie hasta terminar la pelea.
- `fight.ts` simula la pelea con pasos fijos y una semilla. El navegador la juega y envía solo en qué pasos recogió; el servidor la repite y decide. Por eso ahí solo se usan `+ - * /`.
- `service.ts` valida cada acción de `POST /api/game/<acción>` y aplica el resultado con una función de Postgres, en una sola transacción.
- `client/session.ts` lleva el estado de la pesca; `client/Rig.ts` lo muestra con brazos, caña, línea y pez.
- Cada lanzamiento gasta una carnada. La miga de pan es ilimitada, así nadie queda sin poder pescar.

## Ranking y capturas

- `src/features/scoreboard/` contiene las consultas y las listas. Las páginas `/ranking` y `/historial` y el panel del juego usan las mismas.
- `ScoreboardPanel` se muestra sobre la escena con P o con el botón, sin desmontar el juego. Pide datos nuevos a `/api/scoreboard` en cada apertura.
- Los empates comparten posición. Un jugador con 0 puntos no tiene posición.
- `species.illustration` es una ruta dentro de `public/`.

## Autenticación

- Supabase Auth guarda las contraseñas cifradas con hash y gestiona las sesiones.
- Supabase identifica por email. `usernameToEmail` convierte cada nombre en una dirección interna que no recibe correo.
- Todas las llamadas a Supabase salen del servidor. Las cookies de sesión son `httpOnly`.
- `proxy.ts` es un primer filtro. Cada página privada y cada acción del servidor debe llamar a `requirePlayer()`. Las rutas de `/api/` no redirigen: usan `getPlayer()` y responden 401.
- Una sesión sin perfil no da acceso.

## Datos

- `profiles` guarda usuario, monedas, puntos, caña y carnada en uso. `player_rods` y `player_baits` guardan lo que tiene cada uno.
- `catches` guarda una fila por captura. El inventario son las filas sin `sold_at`.
- Vender suma las mismas monedas y puntos. Los puntos nunca se restan.
- `casts` guarda el lanzamiento en curso de cada jugador, uno solo. Los jugadores no pueden leerlo.
- Row Level Security permite leer perfiles, especies y capturas de todos, y solo el equipo propio. Nadie puede escribir: las funciones son exclusivas de `service_role`.

## Seguridad

- El repositorio es público. No incluir contraseñas, nombres de usuario, claves ni fotografías privadas.
- `SUPABASE_SECRET_KEY` omite Row Level Security. Solo la usan `src/lib/supabase/admin.ts`, en el servidor, y los scripts locales.
