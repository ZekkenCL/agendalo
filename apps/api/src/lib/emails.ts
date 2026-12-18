import { DateTime } from "luxon";

export type BookingEmailKind = "confirmed" | "rescheduled" | "cancelled" | "reminder" | "owner-new" | "owner-rescheduled" | "owner-cancelled";

export interface BookingEmailData {
  clientName: string;
  businessName: string;
  serviceName: string;
  address: string | null;
  startsAt: Date;
  bookingsUrl: string;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatWhen(date: Date, tz: string): string {
  return DateTime.fromJSDate(date, { zone: tz }).setLocale("es").toFormat("cccc d 'de' LLLL 'a las' HH:mm");
}

const COPY: Record<BookingEmailKind, { subject: (d: BookingEmailData) => string; intro: string }> = {
  confirmed: { subject: (d) => `Reserva confirmada en ${d.businessName}`, intro: "Tu reserva quedó confirmada." },
  rescheduled: { subject: (d) => `Tu reserva en ${d.businessName} cambió de hora`, intro: "Tu reserva fue reprogramada. Este es el nuevo horario:" },
  cancelled: { subject: (d) => `Reserva cancelada en ${d.businessName}`, intro: "Tu reserva fue cancelada." },
  reminder: { subject: (d) => `Recordatorio: mañana tienes hora en ${d.businessName}`, intro: "Te recordamos tu próxima reserva." },
  "owner-new": { subject: (d) => `Nueva reserva: ${d.serviceName}`, intro: "Recibiste una nueva reserva." },
  "owner-rescheduled": { subject: (d) => `Reserva reprogramada: ${d.serviceName}`, intro: "Un cliente cambió la hora de su reserva. Este es el nuevo horario:" },
  "owner-cancelled": { subject: (d) => `Reserva cancelada: ${d.serviceName}`, intro: "Un cliente canceló su reserva." },
};

export function renderBookingEmail(kind: BookingEmailKind, data: BookingEmailData, tz: string) {
  const { subject, intro } = COPY[kind];
  const rows: [string, string][] = [
    ["Servicio", data.serviceName],
    ["Cuándo", formatWhen(data.startsAt, tz)],
    ...(kind.startsWith("owner") ? ([["Cliente", data.clientName]] as [string, string][]) : []),
    ...(data.address ? ([["Dirección", data.address]] as [string, string][]) : []),
  ];

  const html = `<!doctype html>
<html lang="es"><body style="margin:0;background:#f8fafc;font-family:Arial,sans-serif;color:#0f172a">
  <div style="max-width:520px;margin:0 auto;padding:24px">
    <p style="font-size:20px;font-weight:bold;color:#2563eb;margin:0 0 16px">Agendalo</p>
    <div style="background:#fff;border:1px solid #e2e8f0;border-radius:12px;padding:24px">
      <p style="margin:0 0 4px">Hola ${escapeHtml(kind.startsWith("owner") ? data.businessName : data.clientName)},</p>
      <p style="margin:0 0 16px">${intro}</p>
      <p style="margin:0 0 12px;font-weight:bold">${escapeHtml(data.businessName)}</p>
      <table style="border-collapse:collapse;width:100%;font-size:14px">
        ${rows
          .map(
            ([k, v]) =>
              `<tr><td style="padding:6px 0;color:#64748b;width:90px">${k}</td><td style="padding:6px 0">${escapeHtml(v)}</td></tr>`,
          )
          .join("")}
      </table>
      <p style="margin:20px 0 0"><a href="${escapeHtml(data.bookingsUrl)}" style="background:#2563eb;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:14px">Ver reservas</a></p>
    </div>
  </div>
</body></html>`;

  return { subject: subject(data), html };
}
