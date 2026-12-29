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

`npm run check` ejecuta lint, TypeScript y build. Debe pasar antes de cada push.

## Configurar Supabase

1. En **SQL Editor**, ejecutar los archivos de `supabase/migrations/` en orden.
2. En **Authentication**, desactivar el registro de usuarios nuevos.
3. Copiar a `.env.local` la URL y las dos claves desde **Project Settings > API Keys**, y completar la contraseña inicial (mínimo 6 caracteres) y los nombres de usuario.
4. Ejecutar `npm run seed:users`. Se puede repetir: no duplica usuarios ni modifica contraseñas o puntos.

## Vercel

Cada push a `main` despliega en producción. La integración oficial de Supabase crea las variables del proyecto. La aplicación usa solo `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`.

## Etapas

- [x] 1. Inicialización y arquitectura
- [x] 2. Autenticación
- [x] 3. Base de datos y persistencia
- [x] 4. Menú, mapas, ranking e historial de capturas
- [ ] 5. Escenarios 3D a partir de fotografías
  - [x] Café del Bosque
  - [ ] Casa del Río de Wasabi
  - [ ] Hotel Nirvana — Casa de Lulú
- [ ] 6. Optimización, pruebas y despliegue

Las mecánicas de pesca quedan fuera de esta fase. Hasta entonces no hay capturas, y el ranking y el historial muestran estados vacíos.

## Arquitectura

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
