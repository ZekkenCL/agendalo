import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

// Datos de demostración. Las contraseñas son solo para probar el proyecto en local.
const DEMO_PASSWORD = "agendalo123";

async function main() {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const owner = await prisma.user.upsert({
    where: { email: "dueno@agendalo.cl" },
    update: {},
    create: { name: "Juan Pérez", email: "dueno@agendalo.cl", passwordHash, role: "OWNER" },
  });

  await prisma.user.upsert({
    where: { email: "cliente@agendalo.cl" },
    update: {},
    create: { name: "Camila Rojas", email: "cliente@agendalo.cl", passwordHash, role: "CLIENT" },
  });

  const existing = await prisma.business.findUnique({ where: { slug: "barberia-don-juan" } });
  if (existing) {
    console.log("La base ya tiene datos de demo.");
    return;
  }

  await prisma.business.create({
    data: {
      name: "Barbería Don Juan",
      slug: "barberia-don-juan",
      description: "Cortes clásicos y modernos, perfilado de barba y más.",
      address: "Av. Irarrázaval 1234, Ñuñoa",
      ownerId: owner.id,
      services: {
        create: [
          { name: "Corte de pelo", durationMin: 30, priceClp: 10000 },
          { name: "Corte + barba", durationMin: 45, priceClp: 15000 },
          { name: "Perfilado de barba", durationMin: 20, priceClp: 7000 },
        ],
      },
      // Lunes a viernes 10:00–19:00, sábado 10:00–14:00
      hours: {
        create: [
          ...[1, 2, 3, 4, 5].map((weekday) => ({ weekday, openMin: 600, closeMin: 1140 })),
          { weekday: 6, openMin: 600, closeMin: 840 },
        ],
      },
    },
  });

  console.log("Datos de demo creados.");
  console.log(`  Dueño:   dueno@agendalo.cl / ${DEMO_PASSWORD}`);
  console.log(`  Cliente: cliente@agendalo.cl / ${DEMO_PASSWORD}`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
