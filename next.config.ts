import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Varios usuarios editan la misma base de datos en paralelo: el shell estático de
  // una ruta con PPR se reutiliza (staleTime "static", 5 min por defecto) aunque sus
  // datos reales son siempre dinámicos, así que al volver a una ruta ya visitada se
  // veían contadores desactualizados (p. ej. journeys/challenges en /programas).
  // `static: 0` es inferior al mínimo recomendado por Next (30) y emite un aviso en
  // build, pero se aplica igualmente y es necesario para que los datos no se vean
  // nunca desactualizados al volver atrás.
  experimental: { staleTimes: { dynamic: 0, static: 0 } },
  // El indicador de desarrollo tapaba el menú de usuario de la barra lateral.
  devIndicators: { position: "bottom-right" },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
