export const TZ = "America/Santiago";

export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

export function formatClp(value: number) {
  return new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP" }).format(value);
}

export function formatTime(iso: string) {
  return new Intl.DateTimeFormat("es-CL", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(
    new Date(iso),
  );
}

export function formatDateTime(iso: string) {
  return new Intl.DateTimeFormat("es-CL", {
    weekday: "long",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: TZ,
  }).format(new Date(iso));
}

/** Minutos desde medianoche → "HH:MM" */
export function minToTime(min: number) {
  const h = Math.floor(min / 60).toString().padStart(2, "0");
  const m = (min % 60).toString().padStart(2, "0");
  return `${h}:${m}`;
}

/** "HH:MM" → minutos desde medianoche */
export function timeToMin(time: string) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/** Fecha de hoy (YYYY-MM-DD) en la zona horaria del negocio. */
export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function addDays(dateIso: string, days: number) {
  const d = new Date(`${dateIso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Fecha local (YYYY-MM-DD) y minutos desde medianoche de un instante, en hora de Chile. */
export function localParts(iso: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: Number(get("hour")) * 60 + Number(get("minute")),
  };
}

/** Día de la semana de una fecha YYYY-MM-DD (0 = domingo). */
export function weekdayOf(dateIso: string) {
  return new Date(`${dateIso}T12:00:00Z`).getUTCDay();
}

/** Lunes de la semana de una fecha YYYY-MM-DD. */
export function mondayOf(dateIso: string) {
  return addDays(dateIso, -((weekdayOf(dateIso) + 6) % 7));
}

export function formatShortDate(dateIso: string) {
  return new Intl.DateTimeFormat("es-CL", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(`${dateIso}T12:00:00Z`),
  );
}
