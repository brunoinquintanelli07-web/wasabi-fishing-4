# Arquitectura

## Estructura

| Ruta | Contenido |
| --- | --- |
| `src/app/` | Rutas, layouts y estilos globales. Sin lógica de juego. |
| `src/features/<dominio>/` | Código de un dominio: `audio`, `auth`, `diary`, `game`, `players`, `scenes`, `scoreboard` y `venues`. |
| `src/components/` | Piezas de interfaz compartidas. |
| `src/components/three/` | Piezas 3D compartidas entre escenarios. |
| `src/lib/supabase/` | Cliente de Supabase, solo para el servidor. |
| `src/proxy.ts` | Renueva la sesión y redirige a `/login`. |
| `supabase/migrations/` | Esquema de la base de datos. |
| `scripts/` | `npm run setup`: migraciones y usuarios. |
| `tests/` | Reglas del juego, con el runner de Node. |
| `src/config.ts` | Constantes del juego. |

## Interfaz

- `Screen` es el marco de todas las páginas. Cada sección tiene un color (`tone`), el mismo que su tarjeta en el menú.
- Al navegar, la página nueva inunda la pantalla desde el punto del clic. Usa `<ViewTransition>` de React; `ClickPoint` guarda el punto y `globals.css` define la animación. Los botones Atrás y Adelante del navegador no la muestran.
- `ScenePhoto` da el mismo nombre a la foto de un lugar en todas las páginas, por eso viaja del menú al mapa y al escenario.
- `Pond` es el estanque del login y del menú: un canvas 2D sin dependencias (`pondSimulation.ts`).
- Las animaciones se anulan con `prefers-reduced-motion`.
- `public/equipo/` tiene una ilustración por carnada, señuelo y pieza del equipo, con su id como nombre. `public/lugares/` tiene las fotos.
- Para agregar la foto de un lugar: copiarla a `public/lugares/` y completar `photo` en `registry.ts`.

## Escenarios

- `src/features/scenes/registry.ts` contiene solo metadatos. El menú lo usa sin cargar Three.js.
- `available: false` muestra un escenario con «Imagen pendiente» y su ruta responde 404.
- Cada escenario tiene su carpeta en `src/features/scenes/<id>/` y se carga bajo demanda desde `SceneView`.
- Todo se genera por código: no hay modelos ni imágenes que descargar. `layout.ts` reúne las medidas, en metros, y la cámara.
- El agua (`PondWater`) redibuja el reflejo cada dos cuadros si la cámara se mueve y cada tres si no. Las sombras se calculan una vez, porque los objetos no se mueven. Si algo que proyecta sombra empieza a moverse, hay que cambiarlo en `world.ts`.
- Las hojas y el pasto calculan la luz en los vértices (`foliage` en `materials.ts`): cada tarjeta tiene una sola normal, así que se ve igual y cuesta mucho menos. Sol, cielo y brillo del cielo se leen de `sun.ts`.
- El canvas queda algo transparente en el borde de las hojas. `Game` le pone fondo negro cuando la escena está lista, para que no asome la foto del lugar.
- `Vegetation` deja afuera las plantas que no ven ni la cámara ni el reflejo del agua, y ordena el resto de cerca a lejos. El primer cuadro las dibuja todas, porque de él salen las sombras.
- El orden de dibujo (`renderOrder`) pone después lo más caro: troncos, hojas, interior, agua y cielo. Así la placa de video saltea los píxeles que ya están tapados.
- Antes de mostrar la escena, `Stage` dibuja todo una vez en un píxel (`upload`), también lo oculto. `Rig` y `Showcase` dejan un pez oculto para que su shader no se libere. Algo nuevo que se cree más tarde puede dar un tirón la primera vez.
- `layout.ts` no importa Three.js: el servidor lo usa para comprobar desde dónde y hacia dónde se lanza.
- Cada escenario entrega una `SceneDefinition` a `Game`, que aporta cámara, controles, caña, HUD y paneles.
- Los elementos sin referencia fotográfica se modelan como provisionales, en componentes separados y fáciles de reemplazar.

## Interior y establecimientos

- `src/features/venues/` tiene los locales que cualquier escenario puede usar. `plans.ts` guarda medidas, obstáculos y puntos de uso, sin Three.js. Los demás archivos construyen el modelo alrededor de su propio origen.
- Para poner un local en otro mapa: ubicarlo con `placeVenue` en su `layout.ts` e instalar el modelo con `installVenue`.
- `VENUES` dice dónde responde la tecla F y qué abre. `FishingSession.use()` decide la acción.
- Las luces de adentro no son luces de Three.js. `LampLighting` las agrega solo a los materiales del interior, así el bosque no las calcula. Admite 16; cada una ilumina solo su habitación.
- La única puerta separa los dos lados: `world.ts` dibuja solo el que se ve. `facesDoor` e `isIndoors` lo deciden.
- Dentro del café, `Rooms` (`openings.ts`) dibuja solo lo que se alcanza a ver a través de cada abertura. Un objeto que se mueve necesita margen: es el último dato de `install` en `interior.ts`.
- `Figure` crea personas con esqueleto. Las de la misma contextura comparten el cuerpo; la ropa se recorta en el shader. Con ropa holgada (`loose`), los brazos son una piel aparte: unidos al torso, la tela se estira como una capa.
- `Stage` compila los shaders en paralelo (`World.prepare`) antes de mostrar la escena.
- `FISHING_SPOTS` marca los rincones de la laguna. El servidor multiplica ahí la probabilidad de sus especies.

## Música

- Las canciones están listadas en `src/features/audio/songs.ts`. Las del boliche son originales del juego y están grabadas en `public/musica/`.
- La radio pone tres temas de Lulu la Tora. No están en el repositorio: viven en el bucket privado `canciones` de Supabase y `api/radio/[song]` da un enlace corto solo a jugadores con sesión.
- `scripts/songs/` las compone y las graba: `render.ts` necesita Chrome, ffmpeg y `playwright-core`. Sintetizarlas en el navegador del jugador lo dejaba sin memoria.
- `SoundSystem` arranca con la primera tecla o clic, porque los navegadores no permiten sonido antes. La radio empieza encendida. El volumen y el silencio (N) quedan guardados en el navegador.
- Todo el sonido sale por `output.ts`: el volumen del jugador, una ganancia extra, un limitador y un recorte suave de los picos, para que suene fuerte sin saturar.
- Jere pone «Árabe» (Papichamp, ECKO). Es música comercial y no está en el repositorio: vive en el mismo bucket (`lobo.mp3`).
- Los efectos de pesca, tiendas, mochila y casino se sintetizan en `effects.ts`. El aullido es `public/sonidos/aullido.mp3`.
- Mientras Jere tiene la radio no se puede cambiar de canción; el volumen y el silencio siguen funcionando. Si el archivo no está en el bucket, pone la original «Aullido en el muelle».
- Cada jugador puede agregar canciones de su computadora. Quedan en su navegador (IndexedDB): no se suben al servidor ni al repositorio.
- No agregar al repositorio música de otros autores sin su autorización.

## Juego

- `src/features/game/catalog.ts` reúne especies, carnadas y señuelos con sus números de balance.
- `gear.ts` reúne cañas, reeles, tanzas, anzuelos y boyas:
  - `assemble` convierte las piezas en un solo conjunto de números. La resistencia es la de la pieza más débil entre caña, tanza y anzuelo (con señuelo, sin anzuelo).
  - La interfaz la muestra en kilos: `kilosHeld` y `heaviestCatch` (`fight.ts`) salen de la misma fórmula que la pelea. `COMFORTABLE` está calibrado con peleas simuladas y las pruebas lo comprueban.
  - Un reel va en cañas de su clase o más pesadas, y una tanza en reeles de su clase o más pesados. `equip` rechaza la pieza que no va. Si la nueva es más liviana, cambia las otras por la mejor que tenga el jugador.
  - Con señuelo no cuentan ni la boya ni el anzuelo.
- `casts.tackle` guarda los números del equipo al lanzar. La pelea usa esos aunque el jugador cambie de equipo.
- Para agregar una pieza: sumarla a `GEAR` y dibujar `public/equipo/<id>.svg`. No hace falta una migración.
- El tiburón sale de la semilla de la pelea (`sharkTick`), así el servidor repite el mismo que vio el navegador. Si el pez no llega antes, el resultado es `eaten` y la tanza se corta. `client/shark.ts` es el modelo.
- `bite.ts` sortea en el servidor qué pica. El navegador no conoce la especie hasta terminar la pelea.
- `fight.ts` simula la pelea con pasos fijos y una semilla. El navegador la juega y envía solo en qué pasos recogió; el servidor la repite y decide. Por eso ahí solo se usan `+ - * /`.
- `service.ts` valida cada acción de `POST /api/game/<acción>` y aplica el resultado con una función de Postgres, en una sola transacción.
- `client/session.ts` lleva el estado de la pesca; `client/Rig.ts` lo muestra con brazos, caña, línea y pez.
- Con la línea en el agua se puede caminar por el muelle, más despacio (`PACE`, `canWalkTo`). La distancia de la pelea no cambia: el servidor la repite con lo que se recogió, así que caminar hacia el pez no lo acerca.
- Hay dos formas de pescar, según la carnada:
  - **Con boya:** se espera el pique y se clava. El servidor sortea cuándo pica.
  - **Con señuelo** (`isLure`): no hay boya. Se trae recogiendo y el pez ataca en movimiento. El servidor sortea en qué metro del recorrido, o si no ataca nada. `retrieveLength` mide el recorrido igual en el servidor y en el navegador.
- El señuelo no se gasta. La base lo descuenta al clavar y lo devuelve al terminar, salvo que se corte la línea. Abandonar la pelea también lo pierde.
- Cada lanzamiento con boya gasta una carnada. La miga de pan es ilimitada, así nadie queda sin poder pescar.

## Mochila y tienda

- `Backpack.tsx` y `Shop.tsx` comparten `Bench` (pantalla completa) y `Rack` (piezas en casilleros, detalle y lo que se puede sacar).
- Desde la mochila se compran tanzas, anzuelos, boyas y carnadas. Cañas, reeles y señuelos se compran en la tienda, y los peces se venden en la pescadería.
- `client/Showcase.ts` es la vitrina 3D: escena, luces y cámara propias. `Stage` la dibuja en lugar del mundo mientras `session.exhibit` existe. Al abrirse dibuja el mundo una vez, guarda esa imagen como fondo y deja de dibujarlo.
- React le dice qué mostrar con `session.present` y `session.adjust`; ella le devuelve dónde quedó cada pieza, en píxeles, para los nombres.
- Lo que se elige se prueba en el modelo antes de comprarlo.
- `rigging.ts` arma anzuelos y carnadas en 3D. Para una pieza nueva: agregar su forma ahí (anzuelo o carnada), en `FLOATS` (boya) o en `LURES` (señuelo).

## Casino

- `casino.ts` define la ruleta (`WHEEL`, `ROULETTE_BETS`), la tragamonedas (`SYMBOLS`, `REEL`), los límites y qué se puede apostar (`STAKES`). El modelo 3D, los paneles y el servidor leen de ahí.
- Ningún giro paga más de `MAX_PRIZE`: un 36 a 1 sobre un pez caro rompería el ranking.
- El servidor sortea, calcula el multiplicador y `place_bet` lo aplica en una transacción que bloquea al jugador. El navegador solo anima el resultado.
- El navegador elige el id de la apuesta. Repetir el pedido devuelve la misma apuesta.
- Un pez ganado aumenta su `value`. Uno perdido queda con `lost_at`: no se puede vender ni apostar, pero sigue en el historial y en el diario.
- `symbols.ts` tiene los dibujos de los rodillos. Los usan el panel (SVG) y la máquina 3D (canvas).
- `Celebration.tsx` es el festejo en pantalla; `venues/casino.ts` hace el de las luces del local.
- Para apostar otro tipo de objeto: agregarlo a `STAKES`, a `place_bet` y al `check` de `bets.kind`.
- Todo es virtual. No hay dinero real.

## Jere

- `game/lobo.ts` es la máquina de estados (bailar, parar, agacharse, aullar, levantarse, correr, sintonizar, poner el tema, irse y volver), sin Three.js. La prueban las pruebas de Node.
- El recorrido hasta la radio es `LOBO_PATH` en `layout.ts`. Una prueba comprueba que se pueda caminar.
- `venues/lobo.ts` es el modelo y sus poses, sobre `Figure`. Hay una copia para el interior y otra para el exterior, porque las luces de adentro no alcanzan afuera.
- Los diez minutos se miden con el reloj, así que siguen corriendo con la pestaña en segundo plano. El evento es de cada navegador: los demás jugadores no lo ven y recargar la página lo reinicia.

## Sala secreta

- Está en el ala sin usar, detrás de la pared sur del boliche. Medidas, plantas y obstáculos en `layout.ts` (`INTERIOR.secret`, `SECRET`).
- `game/secret.ts` guarda lo que pasa ahí (puerta, flores, frasco y humo), sin Three.js y sin servidor: se olvida al recargar.
- `secretRoom.ts` construye la sala con su propio `LampLighting`: los 16 cupos del café están llenos. Con la puerta cerrada no se dibuja.
- `Rooms` admite una habitación que da a otra (`parent`), para recortar lo que se ve a través de dos aberturas.
- `Haze.ts` copia el cuadro ya dibujado y lo deforma: es el mareo del frasco (diez segundos) y el humo. `SmokeProp.ts` es la mano.
- `prefers-reduced-motion` quita el movimiento y deja los colores.
- Todo es ficción del juego: no hay ni debe haber instrucciones de consumo real.

## Pastelería

- GORDA GAMARRA está en un sótano bajo el café. Medidas y escalera en `CELLAR` (`layout.ts`); `floorHeight` baja al jugador, `terrain.ts` cava el terreno y `keepDry` saca el agua de la laguna de ese rectángulo.
- `pastry.ts` construye el local con su propio `LampLighting`. `venues/vendor.ts` es la vendedora, sobre `Figure`.
- `game/cakes.ts` es la carta. No hizo falta migrar: las tortas se guardan en `player_baits` y se compran con `buy_bait`. Se consumen con una actualización condicional, así dos pedidos a la vez no gastan la misma.

## Enanos verdes

- `game/gnomes.ts` decide cuándo aparecen, cómo persiguen y cómo vuelan (muñeco de partículas con Verlet), sin Three.js. La prueban las pruebas de Node.
- `venues/gnomes.ts` es el modelo y `client/KickLeg.ts` la pierna en primera persona.
- El primer grupo llega a los dos o tres minutos de juego y los siguientes cada cuatro a ocho. Los tiempos son `FIRST_WAIT` y `WAIT`.
- Son de cada navegador, como Jere: no se guardan ni los ven los demás.

## Ranking y capturas

- `src/features/scoreboard/` contiene las consultas y las listas. Las páginas `/ranking` y `/historial` y el panel del juego usan las mismas.
- `ScoreboardPanel` se muestra sobre la escena con P o con el botón, sin desmontar el juego. Pide datos nuevos a `/api/scoreboard` en cada apertura.
- Los empates comparten posición. Un jugador con 0 puntos no tiene posición.
- El diario (`/diario`) muestra todas las especies. El servidor envía la ilustración solo de las que el jugador ya pescó.
- `species.illustration` es una ruta dentro de `public/`.

## Autenticación

- Supabase Auth guarda las contraseñas cifradas con hash y gestiona las sesiones.
- Supabase identifica por email. `usernameToEmail` convierte cada nombre en una dirección interna que no recibe correo.
- Todas las llamadas a Supabase salen del servidor. Las cookies de sesión son `httpOnly`.
- `proxy.ts` es un primer filtro. Cada página privada y cada acción del servidor debe llamar a `requirePlayer()`. Las rutas de `/api/` no redirigen: usan `getPlayer()` y responden 401.
- Una sesión sin perfil no da acceso.

## Datos

- `profiles` guarda usuario, monedas, puntos y el equipo en uso. `player_gear` y `player_baits` guardan lo que tiene cada uno (las tortas también van en `player_baits`). Las piezas gratis son de todos y no tienen fila.
- `player_rods` es de la primera versión. Sus datos se copiaron a `player_gear` y ya no se usa.
- `bets` guarda cada apuesta con su resultado.
- `catches` guarda una fila por captura. El inventario son las filas sin `sold_at` ni `lost_at`.
- Vender suma las mismas monedas y puntos. Comprar resta solo monedas. Apostar puntos es lo único que puede bajarlos.
- `casts` guarda el lanzamiento en curso de cada jugador, uno solo. Los jugadores no pueden leerlo.
- Row Level Security permite leer perfiles, especies y capturas de todos, y solo el equipo propio. Nadie puede escribir: las funciones son exclusivas de `service_role`.

## Seguridad

- El repositorio es público. No incluir contraseñas, nombres de usuario, claves ni fotografías privadas.
- `SUPABASE_SECRET_KEY` omite Row Level Security. Solo la usan `src/lib/supabase/admin.ts`, en el servidor, y los scripts locales.
