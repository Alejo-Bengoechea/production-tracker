# LearnOps · Producción de recursos formativos

Plataforma para coordinar, registrar y supervisar la producción de recursos formativos
(e-learning, vídeo, microlearning, evaluaciones, job aids…) para Amazon: desde la solicitud
del cliente hasta la entrega final.

> Análisis, arquitectura, modelo de datos y decisiones técnicas: [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md)

## Puesta en marcha (local)

Requisitos: Node.js 22 o superior.

```bash
npm install
npm run setup      # crea la base de datos SQLite (data/learnops.db) y carga datos de ejemplo
npm run dev        # http://localhost:3000
```

| Script | Qué hace |
|---|---|
| `npm run dev` | Servidor de desarrollo en el puerto 3000 |
| `npm run build` / `npm start` | Build de producción y servidor en el puerto 3000 |
| `npm run db:migrate` | Aplica las migraciones SQL de `drizzle/` |
| `npm run db:seed` | **Borra** los datos y carga el conjunto de ejemplo (fechas relativas a hoy) |
| `npm run db:generate` | Genera una migración tras modificar `src/db/schema.ts` |
| `npm run db:studio` | Explorador visual de la base de datos (Drizzle Studio) |
| `npm run typecheck` / `npm run lint` | Comprobaciones estáticas |

La base de datos es un archivo local (`data/learnops.db`, excluido de git). Para usar otra
ubicación, define `DATABASE_URL` (p. ej. `file:/ruta/learnops.db`).

## Qué incluye

- **Tracker de recursos** con cuatro vistas: tabla editable (orden, agrupación, acciones
  masivas), Kanban con drag & drop (por estado, etapa, prioridad o programa), calendario de
  deadlines y cronograma (Gantt) por etapas.
- **Flujos de producción** configurables: etapas con rol responsable y duración, planificación
  automática en días laborables, avance automático al completar etapas y dependencias entre
  recursos con detección de ciclos.
- **Equipo**: roles (DI, DG, QA…), responsables por rol, mapa de carga semanal frente a la
  capacidad, "Mi trabajo" con las tareas de cada persona.
- **Programas**: jerarquía cliente → programa → proyecto y sistema de codificación por
  plantilla (`{PROGRAMA}-{TIPO}-{SEQ}` → `ONB-ELM-001`).
- **Plazos y alertas**: vencidos, vence pronto, etapas retrasadas, planificación fuera de plazo,
  dependencias pendientes, sin responsable y sobrecarga.
- **Dashboard** con KPIs, pipeline, cuellos de botella, entregas por semana, capacidad y
  progreso por programa.
- **Filtros en la URL** (compartibles), búsqueda global `Ctrl/⌘ + K`, vistas guardadas y
  exportación a CSV.
- **Historial** de cada cambio (campo, valor anterior y nuevo) por recurso y global.
- **Configuración** de usuarios, roles, estados, flujos, tipos de recurso, clientes, plantilla
  de codificación y umbral de alertas. Tema claro/oscuro.

Atajos: `Ctrl/⌘ + K` buscar · `C` nuevo recurso.

## Usuarios y permisos

En local no hay inicio de sesión: el usuario activo se elige en el menú inferior de la barra
lateral ("Cambiar de usuario"). Los permisos se aplican en el servidor:

| Nivel | Puede |
|---|---|
| Administrador | Todo, incluida la configuración |
| Editor | Crear y editar recursos, programas, proyectos, clientes y comentarios |
| Lector | Solo consultar |

Antes de desplegar habría que sustituir este selector por autenticación real (SSO/OIDC);
todo el acceso pasa por `getCurrentUser()` en `src/server/auth.ts`.

## Estructura

```
src/
  app/(app)/          Páginas: dashboard, recursos, mi-trabajo, equipo, programas, alertas,
                      actividad, configuracion
  app/api/export/     Exportación CSV
  components/         UI por dominio (resources, charts, settings…) + ui/ (shadcn/ui)
  db/                 Esquema Drizzle, conexión, migración y seed
  lib/domain/         Lógica pura: fechas, planificación, codificación, carga, alertas
  server/
    actions/          Server Actions (mutaciones validadas con Zod + historial)
    queries/          Lecturas para las páginas
    services/         Reglas de negocio transaccionales (flujo, códigos, dependencias)
```

## Stack

Next.js 16 (App Router, Cache Components) · React 19 · TypeScript · Tailwind CSS 4 ·
shadcn/ui (Radix) · Drizzle ORM · SQLite (libSQL) · Zod · date-fns.
