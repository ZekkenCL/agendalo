// Para ejecutar los recordatorios desde un cron externo: `npm run reminders`
import { sendDueReminders } from "./reminders.js";
import { prisma } from "../lib/prisma.js";

sendDueReminders()
  .then((n) => console.log(`Recordatorios enviados: ${n}`))
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
