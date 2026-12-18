import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma.js";
import { HttpError } from "../lib/http-error.js";
import { slugify } from "../lib/slug.js";
import { requireRole } from "../middleware/auth.js";

/** Rutas del dueño del negocio. En el MVP cada dueño administra un solo negocio. */
export const ownerRouter = Router();
ownerRouter.use(requireRole("OWNER"));

async function getOwnBusiness(ownerId: string) {
  const business = await prisma.business.findFirst({ where: { ownerId } });
  if (!business) throw new HttpError(404, "Aún no has creado tu negocio");
  return business;
}

ownerRouter.get("/business", async (req, res) => {
  const business = await prisma.business.findFirst({
    where: { ownerId: req.user!.id },
    include: {
      services: { where: { active: true }, orderBy: { name: "asc" } },
      hours: { orderBy: { weekday: "asc" } },
    },
  });
  res.json({ business });
});

const businessSchema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto"),
  description: z.string().trim().max(500).optional(),
  address: z.string().trim().max(200).optional(),
});

ownerRouter.post("/business", async (req, res) => {
  const data = businessSchema.parse(req.body);
  const existing = await prisma.business.findFirst({ where: { ownerId: req.user!.id } });
  if (existing) throw new HttpError(409, "Ya tienes un negocio creado");

  const base = slugify(data.name) || "negocio";
  let slug = base;
  for (let i = 2; await prisma.business.findUnique({ where: { slug } }); i++) {
    slug = `${base}-${i}`;
  }

  const business = await prisma.business.create({
    data: { ...data, slug, ownerId: req.user!.id },
  });
  res.status(201).json({ business });
});

ownerRouter.put("/business", async (req, res) => {
  const data = businessSchema.parse(req.body);
  const business = await getOwnBusiness(req.user!.id);
  const updated = await prisma.business.update({ where: { id: business.id }, data });
  res.json({ business: updated });
});

const serviceSchema = z.object({
  name: z.string().trim().min(2, "El nombre es muy corto"),
  durationMin: z.coerce.number().int().min(5).max(480),
  priceClp: z.coerce.number().int().min(0),
});

ownerRouter.post("/services", async (req, res) => {
  const data = serviceSchema.parse(req.body);
  const business = await getOwnBusiness(req.user!.id);
  const service = await prisma.service.create({ data: { ...data, businessId: business.id } });
  res.status(201).json({ service });
});

ownerRouter.put("/services/:id", async (req, res) => {
  const data = serviceSchema.parse(req.body);
  const business = await getOwnBusiness(req.user!.id);
  const result = await prisma.service.updateMany({
    where: { id: req.params.id, businessId: business.id },
    data,
  });
  if (result.count === 0) throw new HttpError(404, "Servicio no encontrado");
  res.json({ service: await prisma.service.findUnique({ where: { id: req.params.id } }) });
});

// No se borra físicamente: las reservas antiguas siguen apuntando al servicio.
ownerRouter.delete("/services/:id", async (req, res) => {
  const business = await getOwnBusiness(req.user!.id);
  const result = await prisma.service.updateMany({
    where: { id: req.params.id, businessId: business.id },
    data: { active: false },
  });
  if (result.count === 0) throw new HttpError(404, "Servicio no encontrado");
  res.status(204).end();
});

const hoursSchema = z
  .array(
    z
      .object({
        weekday: z.number().int().min(0).max(6),
        openMin: z.number().int().min(0).max(1440),
        closeMin: z.number().int().min(0).max(1440),
      })
      .refine((h) => h.closeMin > h.openMin, "La hora de cierre debe ser posterior a la de apertura"),
  )
  .refine((list) => new Set(list.map((h) => h.weekday)).size === list.length, "Hay días repetidos");

/** Reemplaza el horario semanal completo. Los días que no vienen quedan cerrados. */
ownerRouter.put("/hours", async (req, res) => {
  const hours = hoursSchema.parse(req.body);
  const business = await getOwnBusiness(req.user!.id);
  await prisma.$transaction([
    prisma.businessHour.deleteMany({ where: { businessId: business.id } }),
    prisma.businessHour.createMany({
      data: hours.map((h) => ({ ...h, businessId: business.id })),
    }),
  ]);
  const saved = await prisma.businessHour.findMany({
    where: { businessId: business.id },
    orderBy: { weekday: "asc" },
  });
  res.json({ hours: saved });
});

const rangeSchema = z.object({
  from: z.coerce.date(),
  to: z.coerce.date(),
});

ownerRouter.get("/bookings", async (req, res) => {
  const { from, to } = rangeSchema.parse(req.query);
  const business = await getOwnBusiness(req.user!.id);
  const bookings = await prisma.booking.findMany({
    where: { businessId: business.id, startsAt: { gte: from, lt: to } },
    include: {
      service: { select: { name: true, durationMin: true, priceClp: true } },
      client: { select: { name: true, email: true } },
    },
    orderBy: { startsAt: "asc" },
  });
  res.json({ bookings });
});
