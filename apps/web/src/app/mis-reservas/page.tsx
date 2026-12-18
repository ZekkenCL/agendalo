"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Booking } from "@/lib/types";
import { formatClp, formatDateTime } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";
import { RescheduleModal } from "@/components/RescheduleModal";

const STATUS_LABEL = { PENDING: "Pendiente", CONFIRMED: "Confirmada", CANCELLED: "Cancelada" } as const;

export default function MyBookingsPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState<Booking | null>(null);

  const load = useCallback(() => {
    api<{ bookings: Booking[] }>("/bookings/mine")
      .then((d) => setBookings(d.bookings))
      .catch((err) => setError((err as Error).message));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/mis-reservas");
    else load();
  }, [user, loading, router, load]);

  async function cancel(id: string) {
    if (!confirm("¿Seguro que quieres cancelar esta reserva?")) return;
    try {
      await api(`/bookings/${id}/cancel`, { method: "PATCH" });
      load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  if (!bookings) return <p className="text-slate-500">Cargando…</p>;

  const now = Date.now();
  const upcoming = bookings.filter((b) => b.status !== "CANCELLED" && new Date(b.startsAt).getTime() > now).reverse();
  const past = bookings.filter((b) => !upcoming.includes(b));

  return (
    <div className="space-y-8">
      {rescheduling && rescheduling.business && (
        <RescheduleModal
          booking={rescheduling}
          slug={rescheduling.business.slug}
          onlyLater
          onClose={() => setRescheduling(null)}
          onDone={() => {
            setRescheduling(null);
            load();
          }}
        />
      )}
      <h1 className="text-2xl font-bold">Mis reservas</h1>
      <ErrorMessage message={error} />

      <section>
        <h2 className="mb-3 font-semibold">Próximas</h2>
        {upcoming.length === 0 ? (
          <p className="text-slate-500">
            No tienes reservas próximas. <Link href="/" className="text-brand-600 hover:underline">Buscar un negocio</Link>
          </p>
        ) : (
          <ul className="space-y-3">
            {upcoming.map((b) => (
              <li key={b.id} className="card flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium">{b.service.name} · {b.business?.name}</p>
                  <p className="text-sm capitalize text-slate-600">{formatDateTime(b.startsAt)}</p>
                  <p className="text-sm text-slate-500">{b.business?.address} · {formatClp(b.service.priceClp)}</p>
                </div>
                <div className="flex gap-2">
                  <button className="btn-secondary" onClick={() => setRescheduling(b)}>Reprogramar</button>
                  <button className="btn-secondary text-red-600" onClick={() => cancel(b.id)}>Cancelar</button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {past.length > 0 && (
        <section>
          <h2 className="mb-3 font-semibold">Historial</h2>
          <ul className="space-y-2">
            {past.map((b) => (
              <li key={b.id} className="flex justify-between rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm">
                <span>
                  {b.service.name} · {b.business?.name} · <span className="capitalize">{formatDateTime(b.startsAt)}</span>
                </span>
                <span className="text-slate-500">{STATUS_LABEL[b.status]}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
