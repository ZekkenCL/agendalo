import "dotenv/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Falta la variable de entorno ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: required("JWT_SECRET"),
  webUrl: process.env.WEB_URL ?? "http://localhost:3000",
  businessTz: process.env.BUSINESS_TZ ?? "America/Santiago",
  isProd: process.env.NODE_ENV === "production",
  isTest: process.env.NODE_ENV === "test" || process.env.VITEST === "true",
  /** Si no hay API key, los correos se muestran en la consola en vez de enviarse. */
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  mailFrom: process.env.MAIL_FROM ?? "Agendalo <onboarding@resend.dev>",
  remindersEnabled: process.env.REMINDERS_ENABLED !== "false",
};
