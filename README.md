# Wasabi Fishing 4

Más wasabi y menos fishing que nunca. Videojuego web de pesca en 3D y primera persona.

Next.js, TypeScript, React Three Fiber, Supabase y Vercel.

## Desarrollo

Requiere Node 24.

```bash
npm install
cp .env.example .env.local   # completar los valores
npm run dev
```

`npm run check` ejecuta lint, TypeScript, pruebas y build. Debe pasar antes de cada push.

## Preparar producción

Una sola vez, y de nuevo cuando haya archivos nuevos en `supabase/migrations/`.

1. En Supabase, abrir **Project Settings > API Keys** y copiar la URL, la clave *publishable* y la clave *secret* a `.env.local`.
2. En Supabase, botón **Connect**, copiar la cadena de **Session pooler** con la contraseña de la base a `POSTGRES_URL_NON_POOLING`.
3. Completar `SEED_USER_PASSWORD` y `SEED_USERNAMES`.
4. Ejecutar `npm run setup`. Aplica las migraciones pendientes, crea los usuarios que falten y asigna a todos la contraseña compartida. Reutiliza las cuentas existentes aunque tengan otro email. Se puede repetir: no borra datos ni progreso.
5. En **Authentication**, desactivar el registro de usuarios nuevos.

Con la CLI de Vercel, los pasos 1 y 2 se reemplazan por `npx vercel login`, `npx vercel link` y `npx vercel env pull .env.vercel.local --environment=production`.

## Vercel

Cada push a `main` despliega en producción. La integración oficial de Supabase crea las variables del proyecto. La aplicación usa `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` y `SUPABASE_SECRET_KEY` (o `SUPABASE_SERVICE_ROLE_KEY`).

## Controles

| Acción | Teclado y mouse | Celular |
| --- | --- | --- |
| Caminar | WASD | Joystick |
| Mirar | Mouse o flechas | Arrastrar |
| Correr | Shift, mantenido | - |
| Saltar | Barra espaciadora | - |
| Lanzar, clavar y recoger | Clic o Enter | Botón de acción |
| Cambiar carnada | Q | Tocar el equipo |
| Mochila: equipo y peces | E | Mochila |
| Elegir qué parte del equipo cambiar, con la mochila abierta | 1 a 7 | Tocar la parte |
| Mapa | M | Mapa |
| Usar una tienda, el casino, la radio, la pista o la pastelería, y hablarle a Jere | F | Botón que aparece al acercarse |
| Canciones, junto a la radio | R | Canciones |
| Silenciar | N | Parlante |
| Patear a los enanos verdes, cuando aparecen | G | Botón «Patada» |
| Calmar a cuatro o más con una torta de la mochila | T | Botón «Darles una torta» |
| En la sala escondida, fumar una flor (ficción del juego) | G | Botón «Flores» |
| Ranking e historial | P | Ranking |

## Estado

Ver [docs/ROADMAP.md](docs/ROADMAP.md).

## Arquitectura

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
