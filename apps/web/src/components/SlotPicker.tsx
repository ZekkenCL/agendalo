"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { addDays, formatTime, todayIso } from "@/lib/format";

interface Props {
  slug: string;
  serviceId: string;
  selected: string | null;
  onSelect: (slot: string | null) => void;
  /** Al reprogramar: la reserva que se mueve no bloquea sus propios horarios. */
  excludeBookingId?: string;
  initialDate?: string;
  /** Cambia este valor para volver a pedir la disponibilidad (por ejemplo tras un 409). */
  refreshKey?: number;
}

export function SlotPicker({ slug, serviceId, selected, onSelect, excludeBookingId, initialDate, refreshKey }: Props) {
  const [date, setDate] = useState(initialDate ?? todayIso());
  const [slots, setSlots] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setSlots(null);
    setError(null);
    onSelect(null);
    const params = new URLSearchParams({ serviceId, date });
    if (excludeBookingId) params.set("excludeBookingId", excludeBookingId);
    api<{ slots: string[] }>(`/businesses/${slug}/availability?${params}`)
      .then((d) => setSlots(d.slots))
      .catch((err) => {
        setSlots([]);
        setError((err as Error).message);
      });
    // onSelect se omite a propósito: solo queremos recargar cuando cambia la consulta
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, serviceId, date, excludeBookingId, refreshKey]);

  return (
    <div>
      <input
        type="date"
        className="input mb-4 max-w-xs"
        value={date}
        min={todayIso()}
        max={addDays(todayIso(), 60)}
        onChange={(e) => e.target.value && setDate(e.target.value)}
      />
      {error ? (
        <p className="text-sm text-red-700">{error}</p>
      ) : slots === null ? (
        <p className="text-sm text-slate-500">Buscando horas disponibles…</p>
      ) : slots.length === 0 ? (
        <p className="text-sm text-slate-500">No hay horas disponibles este día. Prueba con otra fecha.</p>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
          {slots.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onSelect(s)}
              className={`rounded-lg border py-2 text-sm transition ${
                selected === s ? "border-brand-600 bg-brand-600 text-white" : "border-slate-200 hover:border-brand-500"
              }`}
            >
              {formatTime(s)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
