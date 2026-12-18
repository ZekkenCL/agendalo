# Agendalo

Plataforma de reservas online para negocios pequeños (peluquerías, barberías, centros de estética, canchas). El dueño publica sus servicios y su horario, y los clientes reservan hora sin llamar ni escribir por WhatsApp.

> 🚧 Proyecto en desarrollo. Etapa actual: **Etapa 2** (notificaciones, reprogramación y calendario).

<!-- Cuando lo publiques, agrega aquí: link al demo, capturas o un GIF -->

## Funcionalidades

**Clientes**
- Registro e inicio de sesión
- Ver negocios, sus servicios, precios y horario
- Ver horas disponibles por día y reservar
- Ver, reprogramar (solo a una hora posterior) y cancelar sus reservas
- Correo de confirmación y recordatorio el día antes

**Dueños de negocio**
- Crear su negocio (con URL pública propia, ej. `/b/barberia-don-juan`)
- Agregar y eliminar servicios (duración y precio)
- Definir el horario semanal de atención
- Ver las reservas por día o en un calendario semanal, con el ingreso estimado
- Reprogramar o cancelar reservas (el cliente recibe un aviso por correo)
- Aviso por correo cuando un cliente reserva, reprograma o cancela

## Stack

| Capa | Tecnología |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend | Node.js, Express 5, TypeScript, Zod |
| Base de datos | PostgreSQL 16, Prisma ORM |
| Autenticación | JWT en cookie httpOnly, contraseñas con bcrypt |
| Correos | Resend (en local se muestran en la consola) |
| Tests | Vitest (unitarios) y Supertest + Postgres (integración) |
| CI | GitHub Actions |

## Arquitectura

```
agendalo/
├── apps/
│   ├── api/                 # API REST (Express + Prisma)
│   │   ├── prisma/          # schema.prisma y seed con datos de demo
│   │   └── src/
│   │       ├── lib/         # disponibilidad, prisma, env, utilidades
│   │       ├── middleware/  # autenticación, roles y manejo de errores
│   │       └── routes/      # auth, businesses, owner, bookings
│   └── web/                 # Frontend (Next.js)
│       └── src/
│           ├── app/         # páginas
│           ├── components/
│           └── lib/         # cliente de API, auth, formatos
└── docker-compose.yml       # PostgreSQL local
```

El navegador siempre llama a `/api/...` en el mismo dominio del frontend, y Next.js reenvía esas peticiones a la API (`rewrites` en `next.config.ts`). Así la cookie de sesión funciona igual en local y en producción, sin problemas de CORS ni de cookies entre dominios.

## Decisiones técnicas

**Evitar reservas duplicadas.** Es el problema central de un sistema de reservas: dos personas pueden pedir la misma hora al mismo tiempo. Lo resuelvo en dos capas:
1. Antes de reservar, la API recalcula la disponibilidad y verifica que la hora pedida sea válida (dentro del horario, no en el pasado y sin cruces).
2. La reserva se crea dentro de una **transacción serializable** de PostgreSQL que vuelve a revisar los cruces. Si dos reservas compiten por el mismo horario, Postgres aborta una de ellas y la API responde `409 Conflict`.

**Cálculo de disponibilidad como función pura.** `getAvailableSlots` (en `apps/api/src/lib/availability.ts`) recibe el horario, la duración y las reservas existentes, y devuelve las horas libres. No toca la base de datos, por lo que se puede testear de forma aislada.

**Zonas horarias.** Las fechas se guardan en UTC y el horario del negocio en minutos desde medianoche en hora de Chile (`America/Santiago`), usando Luxon para convertir. Así los cambios de horario de verano/invierno no desordenan las reservas.

**Reprogramar sin chocar consigo misma.** Al mover una reserva 15 minutos, el nuevo horario se cruza con la reserva original. La disponibilidad acepta un `excludeBookingId` para ignorarla, pero solo si quien consulta es el cliente de esa reserva o el dueño del negocio; para cualquier otra persona el parámetro se ignora.

**Correos que no bloquean la reserva.** Los correos se envían en segundo plano: si el proveedor falla, la reserva igual queda hecha y el error solo se registra.

**Recordatorios sin duplicados.** Un job revisa cada 10 minutos las reservas que empiezan en las próximas 24 horas. Antes de enviar, cada reserva se "reclama" con un `UPDATE ... WHERE reminderSentAt IS NULL`: si hubiera dos instancias del servidor, solo una consigue el reclamo. Las reservas hechas con menos de 24 horas de anticipación no reciben recordatorio, porque la confirmación ya sirve de aviso.

**Servicios con borrado lógico.** Al eliminar un servicio se marca como inactivo en vez de borrarlo, para no romper el historial de reservas.

## Cómo correrlo en local

Requisitos: Node.js 20 o superior y Docker (o un PostgreSQL propio).

```bash
# 1. Instalar dependencias
npm install

# 2. Variables de entorno
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local

# 3. Levantar PostgreSQL
npm run db:up

# 4. Crear las tablas y cargar datos de demo
npm run db:migrate -- --name init
npm run db:seed

# 5. Levantar API (puerto 4000) y frontend (puerto 3000)
npm run dev
```

Abre http://localhost:3000.

### Usuarios de prueba

| Rol | Correo | Contraseña |
|---|---|---|
| Dueño | dueno@agendalo.cl | agendalo123 |
| Cliente | cliente@agendalo.cl | agendalo123 |

### Correos

Sin configurar nada, los correos se muestran en la consola de la API. Para enviarlos de verdad, crea una cuenta gratis en [Resend](https://resend.com) y agrega `RESEND_API_KEY` en `apps/api/.env`.

### Tests

```bash
npm test                    # unitarios (no necesitan base de datos)
npm run test:integration    # integración: usan la base de DATABASE_URL
```

Los tests de integración recorren el flujo completo contra Postgres: permisos, cruces de horario, reprogramación, cancelación y dos clientes reservando la misma hora al mismo tiempo. En GitHub Actions corren contra un Postgres temporal en cada push.

## API

| Método | Ruta | Acceso | Descripción |
|---|---|---|---|
| POST | `/api/auth/register` | Público | Crear cuenta (cliente o dueño) |
| POST | `/api/auth/login` | Público | Iniciar sesión |
| POST | `/api/auth/logout` | Público | Cerrar sesión |
| GET | `/api/auth/me` | Autenticado | Usuario actual |
| GET | `/api/businesses` | Público | Listar negocios |
| GET | `/api/businesses/:slug` | Público | Detalle con servicios y horario |
| GET | `/api/businesses/:slug/availability?serviceId&date[&excludeBookingId]` | Público | Horas libres de un día |
| GET/POST/PUT | `/api/owner/business` | Dueño | Ver, crear y editar su negocio |
| POST/PUT/DELETE | `/api/owner/services[/:id]` | Dueño | Administrar servicios |
| PUT | `/api/owner/hours` | Dueño | Reemplazar horario semanal |
| GET | `/api/owner/bookings?from&to` | Dueño | Reservas en un rango |
| POST | `/api/bookings` | Autenticado | Crear reserva |
| GET | `/api/bookings/mine` | Autenticado | Mis reservas |
| PATCH | `/api/bookings/:id/reschedule` | Cliente o dueño | Mover la reserva a otra hora |
| PATCH | `/api/bookings/:id/cancel` | Cliente o dueño | Cancelar reserva |

## Próximos pasos

- [x] Correos de confirmación y recordatorio
- [x] Reprogramar reservas
- [x] Calendario semanal en el panel del dueño
- [x] Tests de integración de la API
- [ ] Estadísticas: servicios más pedidos, horas peak
- [ ] Página pública con mejor diseño y SEO
- [ ] Deploy (Vercel + Render + Neon)
