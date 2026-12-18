"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Booking } from "@/lib/types";
import { addDays, formatClp, formatTime, todayIso } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";

/** Convierte un día local de Chile al rango UTC [inicio, fin) para consultar la API. */
function dayRange(date: string) {
  // Aproximación simple: pedimos desde el día anterior hasta el siguiente y filtramos
  // en el navegador por la fecha local, así no dependemos del cambio de horario.
  return { from: `${addDays(date, -1)}T00:00:00Z`, to: `${addDays(date, 2)}T00:00:00Z` };
}

function localDay(iso: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" }).format(new Date(iso));
}

export function BookingsTab() {
  const [date, setDate] = useState(todayIso());
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    setBookings(null);
    const { from, to } = dayRange(date);
    api<{ bookings: Booking[] }>(`/owner/bookings?from=${from}&to=${to}`)
      .then((d) => setBookings(d.bookings.filter((b) => localDay(b.startsAt) === date)))
      .catch((err) => setError((err as Error).message));
  }, [date]);

  useEffect(load, [load]);

  async function cancel(id: string) {
    if (!confirm("¿Cancelar esta reserva?")) return;
    try {
      await api(`/bookings/${id}/cancel`, { method: "PATCH" });
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  const active = bookings?.filter((b) => b.status !== "CANCELLED") ?? [];
  const total = active.reduce((sum, b) => sum + b.service.priceClp, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-secondary" onClick={() => setDate(addDays(date, -1))}>←</button>
        <input type="date" className="input max-w-xs" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        <button className="btn-secondary" onClick={() => setDate(addDays(date, 1))}>→</button>
        <button className="btn-secondary" onClick={() => setDate(todayIso())}>Hoy</button>
      </div>

      <ErrorMessage message={error} />

      {bookings === null ? (
        <p className="text-slate-500">Cargando…</p>
      ) : bookings.length === 0 ? (
        <p className="card text-slate-500">No hay reservas para este día.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">
            {active.length} reserva{active.length === 1 ? "" : "s"} · ingreso estimado {formatClp(total)}
          </p>
          <ul className="space-y-2">
            {bookings.map((b) => (
              <li
                key={b.id}
                className={`flex items-center justify-between rounded-lg border bg-white px-4 py-3 ${
                  b.status === "CANCELLED" ? "border-slate-200 opacity-50" : "border-slate-200"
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
                  <button className="text-sm text-red-600 hover:underline" onClick={() => cancel(b.id)}>Cancelar</button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
