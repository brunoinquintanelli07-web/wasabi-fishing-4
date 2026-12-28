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

1. Crear un proyecto en Supabase.
2. En **SQL Editor**, ejecutar los archivos de `supabase/migrations/` en orden.
3. En **Authentication**, desactivar el registro de usuarios nuevos.
4. Completar `.env.local` con las claves, la contraseña inicial y los nombres de usuario.
5. Ejecutar `npm run seed:users`. Se puede repetir: no duplica usuarios ni borra puntos.

## Configurar Vercel

1. Importar el repositorio con `main` como rama de producción.
2. Cargar `SUPABASE_URL` y `SUPABASE_PUBLISHABLE_KEY`. No cargar las demás variables.

## Etapas

- [x] 1. Inicialización y arquitectura
- [x] 2. Autenticación
- [x] 3. Base de datos y persistencia
- [x] 4. Menú y selección de escenarios
- [ ] 5. Escenarios 3D a partir de fotografías
- [ ] 6. Optimización, pruebas y despliegue

Las mecánicas de pesca quedan fuera de esta fase.

## Arquitectura

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
