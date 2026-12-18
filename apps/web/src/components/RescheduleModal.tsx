"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { Booking } from "@/lib/types";
import { formatDateTime, localParts, todayIso } from "@/lib/format";
import { SlotPicker } from "./SlotPicker";
import { ErrorMessage } from "./ErrorMessage";

interface Props {
  booking: Booking;
  slug: string;
  onClose: () => void;
  onDone: () => void;
  /** Los clientes solo pueden mover su reserva a una hora posterior; el dueño, a cualquiera. */
  onlyLater?: boolean;
}

export function RescheduleModal({ booking, slug, onClose, onDone, onlyLater = false }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const bookingDate = localParts(booking.startsAt).date;
  const initialDate = bookingDate < todayIso() ? todayIso() : bookingDate;

  async function save() {
    if (!selected) return;
    setSubmitting(true);
    setError(null);
    try {
      await api(`/bookings/${booking.id}/reschedule`, {
        method: "PATCH",
        body: JSON.stringify({ startsAt: selected }),
      });
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setRefreshKey((k) => k + 1);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-title"
        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="reschedule-title" className="text-lg font-semibold">Reprogramar reserva</h2>
        <p className="mb-4 mt-1 text-sm text-slate-500">
          {booking.service.name} · ahora: <span className="capitalize">{formatDateTime(booking.startsAt)}</span>
        </p>
        {onlyLater && (
          <p className="-mt-2 mb-4 text-xs text-slate-500">Solo puedes moverla a una hora posterior a la actual.</p>
        )}
        <SlotPicker
          slug={slug}
          serviceId={booking.serviceId}
          excludeBookingId={booking.id}
          initialDate={initialDate}
          selected={selected}
          onSelect={setSelected}
          refreshKey={refreshKey}
          notBefore={onlyLater ? booking.startsAt : undefined}
        />
        <div className="mt-4">
          <ErrorMessage message={error} />
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-secondary" onClick={onClose}>Volver</button>
          <button className="btn" onClick={save} disabled={!selected || submitting}>
            {submitting ? "Guardando…" : selected ? `Mover a ${formatDateTime(selected)}` : "Elige una hora"}
          </button>
        </div>
      </div>
    </div>
  );
}
