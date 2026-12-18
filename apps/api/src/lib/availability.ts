import { DateTime } from "luxon";

export interface TimeRange {
  startsAt: Date;
  endsAt: Date;
}

export interface SlotInput {
  /** Día a consultar, formato YYYY-MM-DD, en la zona horaria del negocio. */
  date: string;
  /** Horario de ese día en minutos desde medianoche, o null si está cerrado. */
  hours: { openMin: number; closeMin: number } | null;
  durationMin: number;
  /** Reservas activas (no canceladas) de ese día. */
  existing: TimeRange[];
  tz: string;
  now?: Date;
  stepMin?: number;
}

export function overlaps(a: TimeRange, b: TimeRange): boolean {
  return a.startsAt < b.endsAt && a.endsAt > b.startsAt;
}

/**
 * Calcula las horas de inicio disponibles para un servicio en un día.
 * Una hora está disponible si el servicio completo cabe dentro del horario,
 * no se cruza con ninguna reserva existente y no está en el pasado.
 */
export function getAvailableSlots(input: SlotInput): Date[] {
  const { date, hours, durationMin, existing, tz } = input;
  const now = input.now ?? new Date();
  const stepMin = input.stepMin ?? 15;
  if (!hours) return [];

  const day = DateTime.fromISO(date, { zone: tz }).startOf("day");
  if (!day.isValid) return [];

  const slots: Date[] = [];
  for (let m = hours.openMin; m + durationMin <= hours.closeMin; m += stepMin) {
    const start = day.plus({ minutes: m });
    const candidate: TimeRange = {
      startsAt: start.toJSDate(),
      endsAt: start.plus({ minutes: durationMin }).toJSDate(),
    };
    if (candidate.startsAt <= now) continue;
    if (existing.some((b) => overlaps(candidate, b))) continue;
    slots.push(candidate.startsAt);
  }
  return slots;
}

/** Devuelve el inicio y fin (en UTC) de un día local, más su día de la semana (0 = domingo). */
export function dayBounds(date: string, tz: string) {
  const day = DateTime.fromISO(date, { zone: tz }).startOf("day");
  return {
    valid: day.isValid,
    start: day.toJSDate(),
    end: day.plus({ days: 1 }).toJSDate(),
    weekday: day.weekday % 7,
  };
}

/** Convierte un instante a su fecha local YYYY-MM-DD en la zona del negocio. */
export function localDate(instant: Date, tz: string): string {
  return DateTime.fromJSDate(instant, { zone: tz }).toISODate()!;
}
