"use client";

import type { Booking, BusinessHour } from "@/lib/types";
import { formatShortDate, formatTime, localParts, todayIso, weekdayOf } from "@/lib/format";

const HOUR_PX = 48;

interface Props {
  days: string[];
  bookings: Booking[];
  hours: BusinessHour[];
  selectedId?: string;
  onSelect: (booking: Booking) => void;
}

/** Calendario semanal: una columna por día y cada reserva ubicada según su hora y duración. */
export function WeekView({ days, bookings, hours, selectedId, onSelect }: Props) {
  const placed = bookings.map((b) => {
    const start = localParts(b.startsAt);
    const end = localParts(b.endsAt);
    return { booking: b, date: start.date, startMin: start.minutes, endMin: end.date === start.date ? end.minutes : 1440 };
  });

  // Rango visible: el horario de atención, ampliado si hay reservas fuera de él.
  const mins = [...hours.map((h) => h.openMin), ...placed.map((p) => p.startMin)];
  const maxs = [...hours.map((h) => h.closeMin), ...placed.map((p) => p.endMin)];
  const startHour = mins.length ? Math.floor(Math.min(...mins) / 60) : 9;
  const endHour = maxs.length ? Math.ceil(Math.max(...maxs) / 60) : 20;
  const gridStart = startHour * 60;
  const hourCount = Math.max(endHour - startHour, 1);
  const height = hourCount * HOUR_PX;
  const toPx = (min: number) => ((min - gridStart) / 60) * HOUR_PX;
  const today = todayIso();

  return (
    <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
      <div className="min-w-[760px]">
        <div className="grid grid-cols-[56px_repeat(7,1fr)] border-b border-slate-200 text-center text-xs font-medium">
          <div />
          {days.map((d) => (
            <div key={d} className={`py-2 capitalize ${d === today ? "text-brand-600" : "text-slate-600"}`}>
              {formatShortDate(d)}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-[56px_repeat(7,1fr)]">
          <div className="relative" style={{ height }}>
            {Array.from({ length: hourCount }, (_, i) => (
              <span key={i} className="absolute right-2 -translate-y-1/2 text-[11px] text-slate-400" style={{ top: i * HOUR_PX }}>
                {i === 0 ? "" : `${String(startHour + i).padStart(2, "0")}:00`}
              </span>
            ))}
          </div>

          {days.map((d) => {
            const open = hours.find((h) => h.weekday === weekdayOf(d));
            return (
              <div key={d} className="relative border-l border-slate-100 bg-slate-50" style={{ height }}>
                {open && (
                  <div
                    className="absolute inset-x-0 bg-white"
                    style={{ top: toPx(open.openMin), height: toPx(open.closeMin) - toPx(open.openMin) }}
                  />
                )}
                {Array.from({ length: hourCount }, (_, i) => (
                  <div key={i} className="absolute inset-x-0 border-t border-slate-100" style={{ top: i * HOUR_PX }} />
                ))}
                {placed
                  .filter((p) => p.date === d)
                  .map(({ booking: b, startMin, endMin }) => (
                    <button
                      key={b.id}
                      onClick={() => onSelect(b)}
                      title={`${b.service.name} · ${b.client?.name ?? ""}`}
                      className={`absolute inset-x-1 overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-tight transition ${
                        selectedId === b.id
                          ? "border-brand-700 bg-brand-600 text-white"
                          : "border-brand-600 bg-brand-100 text-slate-800 hover:bg-brand-50"
                      }`}
                      style={{ top: toPx(startMin) + 1, height: Math.max(toPx(endMin) - toPx(startMin) - 2, 18) }}
                    >
                      <span className="font-semibold">{formatTime(b.startsAt)}</span> {b.service.name}
                      <span className="block truncate opacity-80">{b.client?.name}</span>
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
