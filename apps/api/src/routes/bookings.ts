import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { env } from "../lib/env.js";
import { HttpError } from "../lib/http-error.js";
import { localDate } from "../lib/availability.js";
import { notify } from "../lib/notifications.js";
import { initialReminderSentAt } from "../jobs/reminders.js";
import { requireAuth } from "../middleware/auth.js";
import { computeSlots } from "./businesses.js";

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

const SLOT_TAKEN = "Esa hora ya no está disponible";

/**
 * Verifica que la hora pedida sea una de las disponibles: dentro del horario,
 * no en el pasado y sin cruces. `excludeBookingId` se usa al reprogramar.
 */
async function assertSlotAvailable(
  businessId: string,
  serviceId: string,
  startsAt: Date,
  excludeBookingId?: string,
) {
  const date = localDate(startsAt, env.businessTz);
  const slots = await computeSlots(businessId, serviceId, date, excludeBookingId);
  if (!slots.some((s) => s.getTime() === startsAt.getTime())) {
    throw new HttpError(409, SLOT_TAKEN);
  }
}

/**
 * Dos personas podrían pedir la misma hora al mismo tiempo. Dentro de una
 * transacción serializable volvemos a revisar el cruce: si otra reserva entra
 * en paralelo, Postgres aborta una de las dos (error P2034) y respondemos 409.
 */
async function withSlotLock<T>(
  range: { businessId: string; startsAt: Date; endsAt: Date; excludeBookingId?: string },
  write: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  try {
    return await prisma.$transaction(
      async (tx) => {
        const clash = await tx.booking.findFirst({
          where: {
            businessId: range.businessId,
            status: { not: "CANCELLED" },
            ...(range.excludeBookingId ? { id: { not: range.excludeBookingId } } : {}),
            startsAt: { lt: range.endsAt },
            endsAt: { gt: range.startsAt },
          },
        });
        if (clash) throw new HttpError(409, SLOT_TAKEN);
        return write(tx);
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
      throw new HttpError(409, SLOT_TAKEN);
    }
    throw err;
  }
}

/** Carga una reserva y verifica que quien la pide sea su cliente o el dueño del negocio. */
async function loadBookingForActor(bookingId: string, userId: string) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { business: { select: { ownerId: true } }, service: true },
  });
  if (!booking) throw new HttpError(404, "Reserva no encontrada");
  const isClient = booking.clientId === userId;
  const isOwner = booking.business.ownerId === userId;
  if (!isClient && !isOwner) throw new HttpError(403, "No tienes permiso sobre esta reserva");
  return { booking, isClient, isOwner };
}

const createSchema = z.object({
  serviceId: z.string().min(1),
  startsAt: z.coerce.date(),
});

bookingsRouter.post("/", async (req, res) => {
  const { serviceId, startsAt } = createSchema.parse(req.body);
  const service = await prisma.service.findFirst({ where: { id: serviceId, active: true } });
  if (!service) throw new HttpError(404, "Servicio no encontrado");

  await assertSlotAvailable(service.businessId, serviceId, startsAt);
  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);

  const booking = await withSlotLock({ businessId: service.businessId, startsAt, endsAt }, (tx) =>
    tx.booking.create({
      data: {
        businessId: service.businessId,
        serviceId,
        clientId: req.user!.id,
        startsAt,
        endsAt,
        reminderSentAt: initialReminderSentAt(startsAt),
      },
      include: { service: true, business: { select: { name: true, slug: true } } },
    }),
  );

  notify(booking.id, "confirmed", "owner-new");
  res.status(201).json({ booking });
});

bookingsRouter.get("/mine", async (req, res) => {
  const bookings = await prisma.booking.findMany({
    where: { clientId: req.user!.id },
    include: {
      service: { select: { name: true, durationMin: true, priceClp: true } },
      business: { select: { name: true, slug: true, address: true } },
    },
    orderBy: { startsAt: "desc" },
  });
  res.json({ bookings });
});

const rescheduleSchema = z.object({ startsAt: z.coerce.date() });

/**
 * Puede reprogramar el cliente (si la reserva no ha pasado y solo hacia una hora
 * posterior) o el dueño del negocio (a cualquier hora disponible).
 */
bookingsRouter.patch("/:id/reschedule", async (req, res) => {
  const { startsAt } = rescheduleSchema.parse(req.body);
  const { booking, isClient, isOwner } = await loadBookingForActor(req.params.id, req.user!.id);

  if (booking.status === "CANCELLED") throw new HttpError(409, "La reserva está cancelada");
  if (!isOwner && booking.startsAt <= new Date()) {
    throw new HttpError(409, "No puedes reprogramar una reserva que ya pasó");
  }
  if (!booking.service.active) throw new HttpError(409, "El servicio ya no está disponible");
  if (startsAt.getTime() === booking.startsAt.getTime()) {
    throw new HttpError(400, "Elige un horario distinto al actual");
  }
  if (!isOwner && startsAt < booking.startsAt) {
    throw new HttpError(409, "Solo puedes mover tu reserva a una hora posterior a la actual");
  }

  await assertSlotAvailable(booking.businessId, booking.serviceId, startsAt, booking.id);
  const endsAt = new Date(startsAt.getTime() + booking.service.durationMin * 60_000);

  const updated = await withSlotLock(
    { businessId: booking.businessId, startsAt, endsAt, excludeBookingId: booking.id },
    (tx) =>
      tx.booking.update({
        where: { id: booking.id },
        data: { startsAt, endsAt, reminderSentAt: initialReminderSentAt(startsAt) },
      }),
  );

  // Siempre se avisa al cliente; si fue él quien la movió, también al dueño.
  notify(booking.id, "rescheduled");
  if (isClient && !isOwner) notify(booking.id, "owner-rescheduled");
  res.json({ booking: updated });
});

/** Puede cancelar el cliente que reservó o el dueño del negocio. */
bookingsRouter.patch("/:id/cancel", async (req, res) => {
  const { booking, isClient, isOwner } = await loadBookingForActor(req.params.id, req.user!.id);

  if (booking.status === "CANCELLED") throw new HttpError(409, "La reserva ya está cancelada");
  if (!isOwner && booking.startsAt <= new Date()) {
    throw new HttpError(409, "No puedes cancelar una reserva que ya pasó");
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED" },
  });

  notify(booking.id, "cancelled");
  if (isClient && !isOwner) notify(booking.id, "owner-cancelled");
  res.json({ booking: updated });
});
