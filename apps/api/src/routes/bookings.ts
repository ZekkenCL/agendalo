import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { env } from "../lib/env.js";
import { HttpError } from "../lib/http-error.js";
import { localDate } from "../lib/availability.js";
import { requireAuth } from "../middleware/auth.js";
import { computeSlots } from "./businesses.js";

export const bookingsRouter = Router();
bookingsRouter.use(requireAuth);

const createSchema = z.object({
  serviceId: z.string().min(1),
  startsAt: z.coerce.date(),
});

bookingsRouter.post("/", async (req, res) => {
  const { serviceId, startsAt } = createSchema.parse(req.body);
  const service = await prisma.service.findFirst({ where: { id: serviceId, active: true } });
  if (!service) throw new HttpError(404, "Servicio no encontrado");

  // 1) La hora pedida debe ser una de las que calculamos como disponibles
  //    (dentro del horario, no en el pasado, sin cruces).
  const date = localDate(startsAt, env.businessTz);
  const slots = await computeSlots(service.businessId, serviceId, date);
  if (!slots.some((s) => s.getTime() === startsAt.getTime())) {
    throw new HttpError(409, "Esa hora ya no está disponible");
  }

  const endsAt = new Date(startsAt.getTime() + service.durationMin * 60_000);

  // 2) Dos personas podrían pedir la misma hora al mismo tiempo. Volvemos a
  //    revisar el cruce dentro de una transacción serializable: si otra
  //    reserva entra en paralelo, Postgres aborta una de las dos (P2034).
  try {
    const booking = await prisma.$transaction(
      async (tx) => {
        const clash = await tx.booking.findFirst({
          where: {
            businessId: service.businessId,
            status: { not: "CANCELLED" },
            startsAt: { lt: endsAt },
            endsAt: { gt: startsAt },
          },
        });
        if (clash) throw new HttpError(409, "Esa hora ya no está disponible");

        return tx.booking.create({
          data: {
            businessId: service.businessId,
            serviceId,
            clientId: req.user!.id,
            startsAt,
            endsAt,
          },
          include: { service: true, business: { select: { name: true, slug: true } } },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
    res.status(201).json({ booking });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
      throw new HttpError(409, "Esa hora ya no está disponible");
    }
    throw err;
  }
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

/** Puede cancelar el cliente que reservó o el dueño del negocio. */
bookingsRouter.patch("/:id/cancel", async (req, res) => {
  const booking = await prisma.booking.findUnique({
    where: { id: req.params.id },
    include: { business: { select: { ownerId: true } } },
  });
  if (!booking) throw new HttpError(404, "Reserva no encontrada");

  const isClient = booking.clientId === req.user!.id;
  const isOwner = booking.business.ownerId === req.user!.id;
  if (!isClient && !isOwner) throw new HttpError(403, "No puedes cancelar esta reserva");
  if (booking.status === "CANCELLED") throw new HttpError(409, "La reserva ya está cancelada");
  if (isClient && !isOwner && booking.startsAt <= new Date()) {
    throw new HttpError(409, "No puedes cancelar una reserva que ya pasó");
  }

  const updated = await prisma.booking.update({
    where: { id: booking.id },
    data: { status: "CANCELLED" },
  });
  res.json({ booking: updated });
});
