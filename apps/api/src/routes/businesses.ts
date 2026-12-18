import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { env } from "../lib/env.js";
import { HttpError } from "../lib/http-error.js";
import { dayBounds, getAvailableSlots } from "../lib/availability.js";

/** Rutas públicas: cualquier persona puede ver negocios y su disponibilidad. */
export const businessesRouter = Router();

businessesRouter.get("/", async (_req, res) => {
  const businesses = await prisma.business.findMany({
    select: { id: true, name: true, slug: true, description: true, address: true },
    orderBy: { createdAt: "desc" },
  });
  res.json({ businesses });
});

businessesRouter.get("/:slug", async (req, res) => {
  const business = await prisma.business.findUnique({
    where: { slug: req.params.slug },
    include: {
      services: { where: { active: true }, orderBy: { name: "asc" } },
      hours: { orderBy: { weekday: "asc" } },
    },
  });
  if (!business) throw new HttpError(404, "Negocio no encontrado");
  const { ownerId: _ownerId, ...rest } = business;
  res.json({ business: rest });
});

const availabilitySchema = z.object({
  serviceId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato de fecha: YYYY-MM-DD"),
  /** Al reprogramar, la reserva que se mueve no debe bloquear sus propios horarios. */
  excludeBookingId: z.string().optional(),
});

businessesRouter.get("/:slug/availability", async (req, res) => {
  const { serviceId, date, excludeBookingId } = availabilitySchema.parse(req.query);
  const business = await prisma.business.findUnique({ where: { slug: req.params.slug } });
  if (!business) throw new HttpError(404, "Negocio no encontrado");

  // Solo se excluye la reserva si quien consulta es su cliente o el dueño del negocio.
  let exclude: string | undefined;
  if (excludeBookingId && req.user) {
    const own = await prisma.booking.findFirst({
      where: {
        id: excludeBookingId,
        businessId: business.id,
        OR: [{ clientId: req.user.id }, { business: { ownerId: req.user.id } }],
      },
      select: { id: true },
    });
    exclude = own?.id;
  }

  const slots = await computeSlots(business.id, serviceId, date, exclude);
  res.json({ date, slots: slots.map((s) => s.toISOString()) });
});

/** Calcula los horarios libres de un servicio en un día. Se reutiliza al crear una reserva. */
export async function computeSlots(
  businessId: string,
  serviceId: string,
  date: string,
  excludeBookingId?: string,
) {
  const service = await prisma.service.findFirst({
    where: { id: serviceId, businessId, active: true },
  });
  if (!service) throw new HttpError(404, "Servicio no encontrado");

  const bounds = dayBounds(date, env.businessTz);
  if (!bounds.valid) throw new HttpError(400, "Fecha inválida");

  const [hours, existing] = await Promise.all([
    prisma.businessHour.findUnique({
      where: { businessId_weekday: { businessId, weekday: bounds.weekday } },
    }),
    prisma.booking.findMany({
      where: {
        businessId,
        status: { not: "CANCELLED" },
        ...(excludeBookingId ? { id: { not: excludeBookingId } } : {}),
        startsAt: { lt: bounds.end },
        endsAt: { gt: bounds.start },
      },
      select: { startsAt: true, endsAt: true },
    }),
  ]);

  return getAvailableSlots({
    date,
    hours,
    durationMin: service.durationMin,
    existing,
    tz: env.businessTz,
  });
}
