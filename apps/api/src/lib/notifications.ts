import { prisma } from "./prisma.js";
import { env } from "./env.js";
import { sendMail, sendMailInBackground } from "./mailer.js";
import { renderBookingEmail, type BookingEmailKind } from "./emails.js";

const bookingWithPeople = {
  client: { select: { name: true, email: true } },
  service: { select: { name: true } },
  business: { select: { name: true, address: true, owner: { select: { email: true } } } },
} as const;

async function buildMail(bookingId: string, kind: BookingEmailKind) {
  const b = await prisma.booking.findUnique({ where: { id: bookingId }, include: bookingWithPeople });
  if (!b) return null;
  const toOwner = kind.startsWith("owner");
  const { subject, html } = renderBookingEmail(
    kind,
    {
      clientName: b.client.name,
      businessName: b.business.name,
      serviceName: b.service.name,
      address: b.business.address,
      startsAt: b.startsAt,
      bookingsUrl: `${env.webUrl}${toOwner ? "/panel" : "/mis-reservas"}`,
    },
    env.businessTz,
  );
  return { to: toOwner ? b.business.owner.email : b.client.email, subject, html };
}

/** Avisa por correo sin bloquear la respuesta. Los errores solo se registran. */
export function notify(bookingId: string, ...kinds: BookingEmailKind[]) {
  for (const kind of kinds) {
    buildMail(bookingId, kind)
      .then((mail) => mail && sendMailInBackground(mail))
      .catch((err) => console.error("[correo] Error al preparar el correo:", err));
  }
}

/** Versión que espera el envío (la usa el job de recordatorios). */
export async function notifyNow(bookingId: string, kind: BookingEmailKind) {
  const mail = await buildMail(bookingId, kind);
  if (mail) await sendMail(mail);
}
