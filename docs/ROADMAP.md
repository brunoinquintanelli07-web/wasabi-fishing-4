# Roadmap

Estado al 29 de diciembre de 2026. Solo se desarrolla Café del Bosque hasta que sea completamente jugable.

## Producción

- [x] Migraciones aplicadas y ocho cuentas creadas
- [x] Las ocho cuentas inician sesión en la web y la sesión sigue tras recargar
- [ ] Desactivar el registro de usuarios nuevos en Supabase (**Authentication**)
- [ ] Completar un ciclo de pescar, vender y comprar en la web
- [x] Migraciones de las etapas 2 a 4 aplicadas y publicadas, con copia previa de los datos
- [x] El evento de Jere verificado en la web, con sus diez minutos completos

## Hecho y probado en local

- [x] Login por nombre de usuario y sesión persistente
- [x] Café del Bosque en 3D: agua con reflejos y ondas, bosque, luces y sombras
- [x] Primera persona con brazos y caña, WASD y mouse, colisiones
- [x] Pesca solo desde el muelle: lanzamiento, pique, enganche, tensión y pérdida
- [x] Pesca con señuelo: sin boya, se tira y se trae, y el pez ataca en movimiento
- [x] Diez especies de agua dulce de Uruguay, con peso, rareza, dificultad e ilustración
- [x] Carnadas y cañas con efecto real
- [x] Vender, comprar y equipar
- [x] Wasabi Coins y puntos permanentes
- [x] HUD, ranking e historial con P, y controles táctiles
- [x] Interfaz con identidad propia: estanque interactivo, transiciones, fotos e ilustraciones
- [x] Diario para coleccionar las especies
- [x] Validación en el servidor de capturas, ventas y compras

## Ampliación de Café del Bosque

### Etapa 1: interior, mapa y radio

- [x] Interior transitable: cabaña de troncos con hogar, café, muebles y luces cálidas
- [x] Pescadería y tienda de pesca con mostrador, vendedores e interacción con F
- [x] Boliche con pista, luces, DJ, música y bailarinas adultas
- [x] Comprar y vender solo en las tiendas; la mochila (E) solo consulta y equipa
- [x] Mapa interactivo (M) con jugador, locales y cuatro puntos de pesca con especies favorecidas
- [x] Radio Wasabi en la punta del muelle, con sonido espacial y canciones desde almacenamiento privado
- [x] Establecimientos reutilizables para otros mapas (`src/features/venues/`)
- [x] Música grabada en archivos, encendida desde el principio, con volumen y silencio (N)
- [x] Rendimiento: se dibuja solo lo que se ve, con la misma imagen

### Etapa 2: equipo por componentes y casino

- [x] Reeles, tanzas, anzuelos y boyas con efecto real y compatibilidad
- [x] Tres señuelos más: cucharita, ranita y jig
- [x] Mochila por categorías, comparación y configuración activa
- [x] Casino: apostar peces o puntos, con sorteo en el servidor

### Etapa 3: mochila nueva y peces grandes

- [x] Caminar por el muelle con la línea en el agua
- [x] Mochila y tienda con el equipo armado en 3D: probar antes de comprar
- [x] Cambiar y comprar tanza, anzuelo, boya y carnada desde la mochila
- [x] Carpa y manguruyú, que piden mejor tanza, anzuelo y caña
- [x] Hojas del bosque más livianas para la placa de video, con la misma imagen

### Etapa 4: casino, sonidos y Jere

- [x] Ruleta con rueda animada y distintas opciones de apuesta
- [x] Tragamonedas de tres rodillos con símbolos del juego
- [x] Apostar peces y puntos en los dos juegos, con resultados y premios decididos en el servidor
- [x] Celebración al ganar: confeti, luces, sonido y animación del premio
- [x] Efectos de sonido de la pesca, las tiendas, la mochila y el casino
- [x] Jere: personaje que baila en el centro de la pista del boliche
- [x] Evento con F: pose de lobo, aullido, carrera hasta la radio, canción en bucle y radio bloqueada diez minutos, y vuelta a la pista

### Ajustes de personaje y sonido

- [x] El Lobo pasa a llamarse Jere y lleva su nombre sobre la cabeza
- [x] Jere pone la «canción de el lobo» si el jugador la agregó a su radio. No se publica: es música comercial
- [x] Todo el juego suena más fuerte, sin recortes
- [x] Shift para correr y barra espaciadora para un salto corto. La pesca por teclado pasa a Enter

### Etapa 5: sala secreta de Wasabi

- [x] Puerta secreta en una pared del boliche
- [x] Habitación oculta con muchas plantas de marihuana, iluminación ambiental y recorrido en primera persona, con el mismo estilo gráfico
- [x] NPC Wasabi: adulto joven, alto, delgado y de piel verde, dentro de la sala
- [x] Con F ofrece un frasquito misterioso sin etiquetas, que se puede aceptar o rechazar
- [x] Al aceptarlo: mareo, distorsión y cambio de colores durante exactamente 10 segundos; después la visión vuelve de a poco a la normalidad
- [x] Recoger flores de las plantas
- [x] Animación ficticia de fumar con efectos visuales temporales, sin instrucciones de consumo real
- [x] Validar animaciones, colisiones, interacciones y rendimiento antes de publicar

### Etapa 6: pastelería GORDA GAMARRA

- [x] Sótano transitable en Café del Bosque, con escalera
- [x] Pastelería de luz cálida: mostrador, vitrinas, muchas tortas y el cartel «GORDA GAMARRA»
- [x] La vendedora, modelada a partir de su foto
- [x] Comprar distintas tortas con F, pagando Wasabi Coins
- [x] Tortas guardadas en el inventario

### Etapa 7: enanos verdes

- [x] Apariciones ocasionales: persiguen al jugador e intentan pegarle
- [x] Patada con G, visible en primera persona
- [x] Salen volando con física de muñeco, sin violencia gráfica, y se calman
- [x] A los grupos grandes se los puede calmar con una torta de la mochila
- [x] Animaciones y sonidos graciosos

### Etapa 8: fluidez, más peces y tiburón

- [x] Precargar mallas, texturas y shaders para que no haya tirones, sin cambiar la imagen
- [x] A veces un tiburón persigue al pez enganchado; si llega, se lo come y corta la tanza

## Después

- [ ] Probar en teléfonos reales
- [ ] Ajustar precios y dificultad con partidas reales
- [ ] Autorización para incluir en la radio canciones de otros autores
- [ ] Fotos de Casa del Río de Wasabi y Casa de Lulú
- [ ] Casa del Río de Wasabi y Casa de Lulú (pendientes a propósito)
