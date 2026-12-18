"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Booking, BusinessHour } from "@/lib/types";
import { addDays, formatClp, formatDateTime, formatShortDate, formatTime, localParts, mondayOf, todayIso } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";
import { RescheduleModal } from "@/components/RescheduleModal";
import { WeekView } from "./WeekView";

type View = "day" | "week";

interface Props {
  slug: string;
  hours: BusinessHour[];
}

/**
 * Pedimos un día extra a cada lado y luego filtramos por la fecha local de Chile.
 * Así no hay que calcular en el navegador el desfase horario (que cambia en verano/invierno).
 */
function rangeFor(view: View, date: string) {
  const first = view === "day" ? date : mondayOf(date);
  const days = view === "day" ? 1 : 7;
  return {
    first,
    days: Array.from({ length: days }, (_, i) => addDays(first, i)),
    from: `${addDays(first, -1)}T00:00:00Z`,
    to: `${addDays(first, days + 1)}T00:00:00Z`,
  };
}

export function BookingsTab({ slug, hours }: Props) {
  const [view, setView] = useState<View>("day");
  const [date, setDate] = useState(todayIso());
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Booking | null>(null);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);

  const range = rangeFor(view, date);

  const load = useCallback(() => {
    const { from, to, days } = rangeFor(view, date);
    setBookings(null);
    setSelected(null);
    api<{ bookings: Booking[] }>(`/owner/bookings?from=${from}&to=${to}`)
      .then((d) => setBookings(d.bookings.filter((b) => days.includes(localParts(b.startsAt).date))))
      .catch((err) => setError((err as Error).message));
  }, [view, date]);

  useEffect(load, [load]);

  async function cancel(id: string) {
    if (!confirm("¿Cancelar esta reserva? Le avisaremos al cliente por correo.")) return;
    try {
      await api(`/bookings/${id}/cancel`, { method: "PATCH" });
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const step = view === "day" ? 1 : 7;
  const active = bookings?.filter((b) => b.status !== "CANCELLED") ?? [];
  const total = active.reduce((sum, b) => sum + b.service.priceClp, 0);
  const title =
    view === "day"
      ? formatShortDate(date)
      : `${formatShortDate(range.days[0])} – ${formatShortDate(range.days[6])}`;

  return (
    <div className="space-y-4">
      {rescheduling && (
        <RescheduleModal
          booking={rescheduling}
          slug={slug}
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            load();
          }}
        />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="mr-2 flex rounded-lg bg-slate-100 p-1 text-sm">
          {(["day", "week"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={`rounded-md px-3 py-1 font-medium ${view === v ? "bg-white shadow-sm" : "text-slate-500"}`}
            >
              {v === "day" ? "Día" : "Semana"}
            </button>
          ))}
        </div>
        <button className="btn-secondary" aria-label="Anterior" onClick={() => setDate(addDays(date, -step))}>←</button>
        <input type="date" className="input max-w-44" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="btn-secondary" aria-label="Siguiente" onClick={() => setDate(addDays(date, step))}>→</button>
        <button className="btn-secondary" onClick={() => setDate(todayIso())}>Hoy</button>
        <span className="ml-auto text-sm font-medium capitalize text-slate-600">{title}</span>
      </div>

      <ErrorMessage message={error} />

      {bookings === null ? (
        <p className="text-slate-500">Cargando…</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            {active.length} reserva{active.length === 1 ? "" : "s"} · ingreso estimado {formatClp(total)}
          </p>

          {view === "week" ? (
            <>
              <WeekView days={range.days} bookings={active} hours={hours} selectedId={selected?.id} onSelect={setSelected} />
              {selected && (
                <div className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-medium">{selected.service.name} · {formatClp(selected.service.priceClp)}</p>
                    <p className="text-sm capitalize text-slate-600">{formatDateTime(selected.startsAt)}</p>
                    <p className="text-sm text-slate-500">{selected.client?.name} · {selected.client?.email}</p>
                  </div>
                  <div className="flex gap-2">
                    <button className="btn-secondary" onClick={() => setRescheduling(selected)}>Reprogramar</button>
                    <button className="btn-secondary text-red-600" onClick={() => cancel(selected.id)}>Cancelar</button>
                  </div>
                </div>
              )}
            </>
          ) : bookings.length === 0 ? (
            <p className="card text-slate-500">No hay reservas para este día.</p>
          ) : (
            <ul className="space-y-2">
              {bookings.map((b) => (
                <li
                  key={b.id}
                  className={`flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${
                    b.status === "CANCELLED" ? "opacity-50" : ""
                  }`}
                >
                  <div className="flex items-center gap-4">
                    <span className="w-24 font-mono text-sm font-semibold">
                      {formatTime(b.startsAt)}–{formatTime(b.endsAt)}
                    </span>
                    <div>
                      <p className="font-medium">{b.service.name}</p>
                      <p className="text-sm text-slate-500">{b.client?.name} · {b.client?.email}</p>
                    </div>
                  </div>
                  {b.status === "CANCELLED" ? (
                    <span className="text-sm text-slate-500">Cancelada</span>
                  ) : (
                    <div className="flex gap-3 text-sm">
                      <button className="text-brand-600 hover:underline" onClick={() => setRescheduling(b)}>Reprogramar</button>
                      <button className="text-red-600 hover:underline" onClick={() => cancel(b.id)}>Cancelar</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
