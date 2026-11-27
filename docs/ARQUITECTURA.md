# LearnOps — Arquitectura y diseño

Plataforma centralizada para gestionar la producción de recursos formativos (e-learning, vídeo,
microlearning, evaluaciones, job aids…) para Amazon: desde la solicitud del cliente hasta la entrega.

---

## 1. Análisis de necesidades

| Necesidad | Qué implica en el producto |
|---|---|
| Tracker de producción | Entidad central **Recurso** con código, tipo, programa, proyecto, estado, etapa, prioridad, fechas y esfuerzo. CRUD completo con edición en línea. |
| Flujos de trabajo | **Flujos** configurables compuestos de **etapas** ordenadas (cada una con rol responsable y duración). Cada recurso instancia sus etapas como **tareas** con fechas planificadas y reales. **Estados** personalizables agrupados en categorías. **Dependencias** entre recursos. |
| Equipos | **Roles** de producción configurables (DI, DG, QA por defecto). Un responsable por rol en cada recurso; las tareas de etapa heredan ese responsable. Carga = horas estimadas de tareas abiertas vs. capacidad semanal. |
| Programas educativos | Jerarquía **Cliente → Programa → Proyecto → Recurso** con códigos en cada nivel y un **sistema de codificación** configurable mediante plantilla. |
| Plazos | Fecha de solicitud, inicio, deadline y entrega real; planificación automática de etapas en días laborables; alertas calculadas (vencido, vence pronto, etapa retrasada, bloqueado por dependencia, sin responsable, sobrecarga). |
| Dashboard | KPIs, pipeline por estado, cuellos de botella por etapa, capacidad del equipo, progreso por programa, entregas por semana, próximos deadlines. |
| Vistas | Tabla editable, Kanban (por estado, etapa, prioridad o programa), Calendario y Cronograma (Gantt). |
| Filtros y búsqueda | Filtros en la URL (compartibles): texto, cliente, programa, estado, responsable, tipo, prioridad, rango de fechas, vencimiento. Búsqueda global con ⌘K. |
| Historial | Registro de actividad por campo (antes → después), por recurso y global. |
| Configuración | Usuarios, roles, estados, flujos y etapas, clientes, tipos de recurso, plantilla de codificación y umbral de alertas. |

### Funcionalidades adicionales propuestas (incluidas)

- **Mi trabajo**: bandeja personal con las tareas de etapa asignadas al usuario actual.
- **Cronograma (Gantt)** con las etapas planificadas de cada recurso y la línea de hoy.
- **Planificación automática** de etapas a partir de la fecha de inicio y duraciones del flujo, con replanificación.
- **Avance automático del flujo**: completar una etapa activa la siguiente; completar la última marca el recurso como entregado.
- **Comentarios** por recurso (feedback del cliente, notas de revisión).
- **Acciones masivas** en la tabla (estado, responsable, prioridad, eliminar).
- **Exportación CSV** de cualquier vista filtrada.
- **Vistas guardadas** por usuario (filtros + vista) accesibles desde la barra lateral.
- **Centro de alertas** con contador en la barra lateral.
- **Duplicar recurso** (p. ej. versiones por idioma).

---

## 2. Arquitectura

```
Navegador ──► Next.js 16 (App Router)
               ├─ Server Components  → lectura de datos (streaming con <Suspense>)
               ├─ Server Actions     → mutaciones validadas con Zod + registro de actividad
               ├─ Route Handler      → /api/export (CSV)
               └─ Client Components  → interacción (edición en línea, drag & drop, ⌘K)
                         │
                 src/server/*  (solo servidor: consultas, acciones, permisos)
                 src/lib/domain/* (lógica pura: codificación, planificación, alertas, carga)
                         │
                 Drizzle ORM ──► SQLite (archivo local data/learnops.db, vía libSQL)
```

**Decisiones técnicas**

- **Monolito modular con Next.js** (frontend + backend en un solo proyecto): menos piezas que un
  SPA + API separada, tipado extremo a extremo y despliegue trivial cuando se autorice.
- **Cache Components (modelo por defecto de Next 16)**: cada página entrega al instante su
  estructura y los datos llegan por streaming dentro de `<Suspense>` con esqueletos. Las
  mutaciones usan Server Actions + `refresh()` y la UI aplica `useOptimistic` para que la edición
  en línea y el drag & drop sean inmediatos.
- **SQLite + Drizzle**: persistencia real sin infraestructura externa para trabajar en local. El
  esquema y las migraciones son SQL versionado; pasar a Postgres (o Turso/libSQL remoto) solo
  requiere cambiar el dialecto/driver de Drizzle.
- **Lógica de dominio pura** (`src/lib/domain`) separada del acceso a datos: testeable y reutilizada
  por el seed, las acciones y las vistas.
- **Filtros en la URL**: las vistas son enlazables, el botón atrás funciona y el filtrado se hace en
  el servidor (escala a miles de recursos).
- **UI**: Tailwind CSS 4 + shadcn/ui (Radix) + lucide. Componentes accesibles, estética sobria tipo
  Linear: tipografía Geist, densidad alta, color solo para estado/prioridad.
- **Identidad**: selector de usuario activo (cookie) con niveles de acceso *admin / editor /
  lector* aplicados en el servidor. Suficiente para uso local; antes de desplegar se sustituiría por
  autenticación real (SSO/OIDC) sin tocar el resto, porque todo pasa por `getCurrentUser()`.

---

## 3. Modelo de datos

```
clients 1─* programs 1─* projects
             │              │
             └────*resources*┘──* resource_assignments (rol → usuario)
                    │  │  └──* resource_stages (tareas de etapa)  *──1 workflow_stages *──1 workflows
                    │  └──* resource_dependencies (recurso → depende de)
                    ├──* comments
                    └──* activities
users *──1 roles      statuses      resource_types      settings      saved_views
```

| Tabla | Campos clave |
|---|---|
| `users` | nombre, email, rol de producción, acceso (admin/editor/viewer), capacidad h/semana, color, activo |
| `roles` | clave (DI), nombre, color, orden |
| `statuses` | nombre, color, **categoría** (backlog, unstarted, started, review, blocked, completed, canceled), orden, por defecto |
| `clients` / `programs` / `projects` | nombre, **código**, color, estado, fechas |
| `resource_types` | nombre, código, horas por defecto, flujo por defecto |
| `workflows` / `workflow_stages` | etapas ordenadas con rol responsable y duración (días laborables) |
| `resources` | código interno, código externo/LMS, título, tipo, programa, proyecto, flujo, etapa actual, estado, prioridad, idioma, duración, horas estimadas, fechas (solicitud, inicio, deadline, entrega), versión, etiquetas, secuencia |
| `resource_assignments` | (recurso, rol) → usuario |
| `resource_stages` | etapa, estado (pending/in_progress/done/skipped), responsable, inicio/fin planificados, inicio/fin reales, horas |
| `resource_dependencies` | recurso, depende de |
| `comments` | recurso, autor, texto |
| `activities` | recurso, entidad, usuario, acción, campo, valor anterior → nuevo |
| `settings` | clave/valor (plantilla de código, días de alerta) |
| `saved_views` | usuario, nombre, consulta |

Fechas de calendario como `YYYY-MM-DD` (sin problemas de zona horaria); marcas de tiempo en ms.

**Sistema de codificación**: plantilla con tokens `{CLIENTE} {PROGRAMA} {PROYECTO} {TIPO} {AÑO} {SEQ}`
(por defecto `{PROGRAMA}-{TIPO}-{SEQ}` → `ONB-ELM-001`). La secuencia es correlativa por programa.

---

## 4. Experiencia de usuario

- **Barra lateral** fija: buscador ⌘K, Nuevo recurso, Dashboard, Recursos, Mi trabajo, Equipo,
  Programas, Alertas (contador), Actividad, Configuración, vistas guardadas y usuario activo.
- **Recursos**: cabecera con selector de vista (Tabla · Kanban · Calendario · Cronograma), barra de
  filtros con chips, exportación y guardado de vista.
- **Detalle de recurso**: columna principal (título y descripción editables, flujo de etapas,
  dependencias, comentarios/actividad) y panel de propiedades a la derecha, al estilo Linear.
- Edición en línea en todas partes, feedback optimista, toasts y estados vacíos explicativos.
- Atajos: `⌘K` buscar, `C` nuevo recurso.

## 5. Rutas

| Ruta | Contenido |
|---|---|
| `/` | Dashboard |
| `/recursos?vista=tabla\|kanban\|calendario\|cronograma&…filtros` | Tracker |
| `/recursos/[id]` | Detalle |
| `/mi-trabajo` | Tareas del usuario actual |
| `/equipo` | Carga y capacidad |
| `/programas`, `/programas/[id]` | Clientes, programas y proyectos |
| `/alertas` | Plazos y riesgos |
| `/actividad` | Historial global |
| `/configuracion/*` | Usuarios, roles, estados, flujos, catálogo, codificación |
| `/api/export` | CSV de la vista filtrada |

## 6. Hoja de ruta (fuera del alcance inicial)

Autenticación SSO, Postgres gestionado, notificaciones por email/Slack, adjuntos (storyboards,
SCORM), integración con el LMS, campos personalizados por tipo, permisos por programa y tests E2E.
