import { describe, expect, it } from "vitest";
import { getAvailableSlots, overlaps } from "./availability.js";

const tz = "America/Santiago";
const past = new Date("2020-01-01T00:00:00Z");
// 2030-03-04 es lunes. En marzo Chile continental está en UTC-3.
const date = "2030-03-04";
const hours = { openMin: 10 * 60, closeMin: 12 * 60 };

describe("overlaps", () => {
  it("detecta tramos que se cruzan", () => {
    const a = { startsAt: new Date("2030-01-01T10:00Z"), endsAt: new Date("2030-01-01T11:00Z") };
    const b = { startsAt: new Date("2030-01-01T10:30Z"), endsAt: new Date("2030-01-01T11:30Z") };
    expect(overlaps(a, b)).toBe(true);
  });

  it("no considera cruce cuando uno termina justo cuando empieza el otro", () => {
    const a = { startsAt: new Date("2030-01-01T10:00Z"), endsAt: new Date("2030-01-01T11:00Z") };
    const b = { startsAt: new Date("2030-01-01T11:00Z"), endsAt: new Date("2030-01-01T12:00Z") };
    expect(overlaps(a, b)).toBe(false);
  });
});

describe("getAvailableSlots", () => {
  it("devuelve vacío si el negocio está cerrado", () => {
    expect(getAvailableSlots({ date, hours: null, durationMin: 30, existing: [], tz, now: past })).toEqual([]);
  });

  it("genera horas cada 15 minutos donde cabe el servicio completo", () => {
    const slots = getAvailableSlots({ date, hours, durationMin: 60, existing: [], tz, now: past });
    // 10:00 a 11:00 inclusive (11:00 + 60 min = 12:00, el cierre)
    expect(slots).toHaveLength(5);
    expect(slots[0].toISOString()).toBe("2030-03-04T13:00:00.000Z");
    expect(slots.at(-1)!.toISOString()).toBe("2030-03-04T14:00:00.000Z");
  });

  it("excluye horas que se cruzan con reservas existentes", () => {
    const existing = [
      { startsAt: new Date("2030-03-04T13:30:00Z"), endsAt: new Date("2030-03-04T14:00:00Z") },
    ];
    const slots = getAvailableSlots({ date, hours, durationMin: 30, existing, tz, now: past });
    const iso = slots.map((s) => s.toISOString());
    expect(iso).toContain("2030-03-04T13:00:00.000Z");
    expect(iso).not.toContain("2030-03-04T13:15:00.000Z");
    expect(iso).not.toContain("2030-03-04T13:30:00.000Z");
    expect(iso).not.toContain("2030-03-04T13:45:00.000Z");
    expect(iso).toContain("2030-03-04T14:00:00.000Z");
  });

  it("excluye horas que ya pasaron", () => {
    const now = new Date("2030-03-04T14:10:00Z");
    const slots = getAvailableSlots({ date, hours, durationMin: 30, existing: [], tz, now });
    expect(slots[0].toISOString()).toBe("2030-03-04T14:15:00.000Z");
  });
});
