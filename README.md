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

La etapa 1 funciona sin variables de entorno. Las de Supabase se usan desde la etapa 2.

`npm run check` ejecuta lint, TypeScript y build. Debe pasar antes de cada push.

## Etapas

- [x] 1. Inicialización y arquitectura
- [ ] 2. Autenticación
- [ ] 3. Base de datos y persistencia
- [ ] 4. Menú y selección de escenarios
- [ ] 5. Escenarios 3D a partir de fotografías
- [ ] 6. Optimización, pruebas y despliegue

Las mecánicas de pesca quedan fuera de esta fase.

## Arquitectura

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
