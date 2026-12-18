import request from "supertest";
import { DateTime } from "luxon";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp } from "../../src/app.js";
import { prisma } from "../../src/lib/prisma.js";

/**
 * Flujo completo contra una base de datos real: dueño crea su negocio,
 * clientes reservan, se prueban cruces, reservas simultáneas, reprogramación,
 * cancelación y permisos.
 */

const app = createApp();
const run = Date.now().toString(36);
const email = (name: string) => `${name}-${run}@test.agendalo.cl`;
const password = "password-de-prueba";

const owner = request.agent(app);
const ana = request.agent(app);
const beto = request.agent(app);
const caro = request.agent(app);

// Una semana hacia adelante, para no depender de la hora en que corre el test.
const date = DateTime.now().setZone("America/Santiago").plus({ days: 7 }).toISODate()!;

let slug: string;
let serviceId: string;
let bookingId: string;
let slots: string[];

async function register(agent: ReturnType<typeof request.agent>, name: string, role: "CLIENT" | "OWNER") {
  const res = await agent.post("/api/auth/register").send({ name, email: email(name), password, role });
  expect(res.status).toBe(201);
}

async function availability(agent = ana, excludeBookingId?: string) {
  const res = await agent
    .get(`/api/businesses/${slug}/availability`)
    .query({ serviceId, date, ...(excludeBookingId ? { excludeBookingId } : {}) });
  expect(res.status).toBe(200);
  return res.body.slots as string[];
}

beforeAll(async () => {
  await register(owner, "dueno", "OWNER");
  await register(ana, "ana", "CLIENT");
  await register(beto, "beto", "CLIENT");
  await register(caro, "caro", "CLIENT");
});

afterAll(async () => {
  const users = { email: { endsWith: `-${run}@test.agendalo.cl` } };
  await prisma.booking.deleteMany({ where: { business: { owner: users } } });
  await prisma.user.deleteMany({ where: users });
  await prisma.$disconnect();
});

describe("configuración del negocio", () => {
  it("el dueño crea su negocio, un servicio y su horario", async () => {
    const biz = await owner.post("/api/owner/business").send({ name: `Peluquería Test ${run}` });
    expect(biz.status).toBe(201);
    slug = biz.body.business.slug;

    const svc = await owner.post("/api/owner/services").send({ name: "Corte", durationMin: 30, priceClp: 10000 });
    expect(svc.status).toBe(201);
    serviceId = svc.body.service.id;

    const hours = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, openMin: 600, closeMin: 720 }));
    const h = await owner.put("/api/owner/hours").send(hours);
    expect(h.status).toBe(200);
    expect(h.body.hours).toHaveLength(7);
  });

  it("un cliente no puede usar las rutas del dueño", async () => {
    const res = await ana.post("/api/owner/services").send({ name: "X", durationMin: 30, priceClp: 1 });
    expect(res.status).toBe(403);
  });

  it("no se puede reservar sin iniciar sesión", async () => {
    const res = await request(app).post("/api/bookings").send({ serviceId, startsAt: new Date().toISOString() });
    expect(res.status).toBe(401);
  });
});

describe("reservas", () => {
  it("muestra horas cada 15 minutos entre 10:00 y 11:30", async () => {
    slots = await availability();
    expect(slots).toHaveLength(7); // 10:00, 10:15, ..., 11:30
  });

  it("un cliente reserva y esa hora deja de estar disponible", async () => {
    const res = await ana.post("/api/bookings").send({ serviceId, startsAt: slots[0] });
    expect(res.status).toBe(201);
    bookingId = res.body.booking.id;

    const after = await availability();
    expect(after).not.toContain(slots[0]);
    expect(after).not.toContain(slots[1]); // 10:15 se cruza con 10:00–10:30
    expect(after).toContain(slots[2]); // 10:30 queda libre
  });

  it("otro cliente no puede reservar una hora que se cruza", async () => {
    const res = await beto.post("/api/bookings").send({ serviceId, startsAt: slots[1] });
    expect(res.status).toBe(409);
  });

  it("rechaza una hora fuera del horario", async () => {
    const outside = DateTime.fromISO(`${date}T08:00`, { zone: "America/Santiago" }).toISO();
    const res = await beto.post("/api/bookings").send({ serviceId, startsAt: outside });
    expect(res.status).toBe(409);
  });

  it("si dos clientes reservan la misma hora a la vez, solo uno lo logra", async () => {
    const target = slots[4]; // 11:00
    const [r1, r2] = await Promise.all([
      beto.post("/api/bookings").send({ serviceId, startsAt: target }),
      caro.post("/api/bookings").send({ serviceId, startsAt: target }),
    ]);
    expect([r1.status, r2.status].sort()).toEqual([201, 409]);
  });
});

describe("reprogramar", () => {
  it("el cliente ve como libres las horas que solo choca su propia reserva", async () => {
    const withoutExclude = await availability(ana);
    const withExclude = await availability(ana, bookingId);
    expect(withoutExclude).not.toContain(slots[1]);
    expect(withExclude).toContain(slots[1]);
  });

  it("otra persona no puede usar excludeBookingId con una reserva ajena", async () => {
    const res = await availability(beto, bookingId);
    expect(res).not.toContain(slots[1]);
  });

  it("el cliente mueve su reserva 15 minutos (se cruza solo consigo misma)", async () => {
    const res = await ana.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[1] });
    expect(res.status).toBe(200);
    expect(new Date(res.body.booking.startsAt).toISOString()).toBe(slots[1]);
  });

  it("no puede moverla a una hora ocupada por otra persona", async () => {
    const res = await ana.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[4] });
    expect(res.status).toBe(409);
  });

  it("otro cliente no puede reprogramar una reserva ajena", async () => {
    const res = await beto.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[2] });
    expect(res.status).toBe(403);
  });

  it("el cliente no puede adelantar su reserva a una hora anterior", async () => {
    const res = await ana.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[0] });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/posterior/);
  });

  it("el dueño puede reprogramar reservas de su negocio, incluso a una hora anterior", async () => {
    const later = await owner.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[2] });
    expect(later.status).toBe(200);
    const earlier = await owner.patch(`/api/bookings/${bookingId}/reschedule`).send({ startsAt: slots[1] });
    expect(earlier.status).toBe(200);
  });
});

describe("panel y cancelación", () => {
  it("el dueño ve las reservas del día", async () => {
    const from = DateTime.fromISO(date, { zone: "America/Santiago" });
    const res = await owner
      .get("/api/owner/bookings")
      .query({ from: from.toISO(), to: from.plus({ days: 1 }).toISO() });
    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(2);
    expect(res.body.bookings[0].client.name).toBe("ana");
  });

  it("el cliente cancela y no puede cancelar dos veces", async () => {
    const res = await ana.patch(`/api/bookings/${bookingId}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.booking.status).toBe("CANCELLED");

    const again = await ana.patch(`/api/bookings/${bookingId}/cancel`);
    expect(again.status).toBe(409);
  });

  it("al cancelar, la hora vuelve a estar disponible", async () => {
    expect(await availability()).toContain(slots[2]);
  });

  it("una reserva para dentro de más de 24 h queda pendiente de recordatorio", async () => {
    const mine = await beto.get("/api/bookings/mine");
    const active = mine.body.bookings.filter((b: { status: string }) => b.status !== "CANCELLED");
    for (const b of active) {
      const row = await prisma.booking.findUnique({ where: { id: b.id } });
      expect(row?.reminderSentAt).toBeNull();
    }
  });
});
