import { env } from "./env.js";

export interface Mail {
  to: string;
  subject: string;
  html: string;
}

/**
 * Envía un correo con la API de Resend. Sin RESEND_API_KEY (desarrollo local)
 * solo lo muestra en la consola, así el proyecto funciona sin configurar nada.
 */
export async function sendMail(mail: Mail): Promise<void> {
  if (!env.resendApiKey) {
    if (!env.isTest) console.log(`[correo] Para: ${mail.to} | Asunto: ${mail.subject}`);
    return;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.resendApiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: env.mailFrom, to: mail.to, subject: mail.subject, html: mail.html }),
  });
  if (!res.ok) throw new Error(`Resend respondió ${res.status}: ${await res.text()}`);
}

/** Envía sin bloquear la respuesta HTTP: si el correo falla, la reserva igual queda hecha. */
export function sendMailInBackground(mail: Mail): void {
  sendMail(mail).catch((err) => console.error("[correo] No se pudo enviar:", err));
}
