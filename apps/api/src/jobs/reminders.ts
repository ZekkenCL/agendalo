import { prisma } from "../lib/prisma.js";
import { notifyNow } from "../lib/notifications.js";

export const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Envía recordatorios de las reservas que empiezan en las próximas 24 horas.
 * Cada reserva se "reclama" con un updateMany condicional antes de enviar, así
 * aunque corran dos instancias del servidor no se manda el mismo correo dos veces.
 */
export async function sendDueReminders(now = new Date()): Promise<number> {
  const due = await prisma.booking.findMany({
    where: {
      status: { not: "CANCELLED" },
      reminderSentAt: null,
      startsAt: { gt: now, lte: new Date(now.getTime() + REMINDER_WINDOW_MS) },
    },
    select: { id: true },
    take: 100,
  });

  let sent = 0;
  for (const { id } of due) {
    const claimed = await prisma.booking.updateMany({
      where: { id, reminderSentAt: null },
      data: { reminderSentAt: new Date() },
    });
    if (claimed.count === 0) continue;
    try {
      await notifyNow(id, "reminder");
      sent++;
    } catch (err) {
      console.error(`[recordatorios] Falló la reserva ${id}:`, err);
      await prisma.booking.update({ where: { id }, data: { reminderSentAt: null } });
    }
  }
  return sent;
}

/** Si la reserva es para dentro de menos de 24 h, la confirmación ya sirve de aviso. */
export function initialReminderSentAt(startsAt: Date, now = new Date()): Date | null {
  return startsAt.getTime() - now.getTime() <= REMINDER_WINDOW_MS ? now : null;
}
