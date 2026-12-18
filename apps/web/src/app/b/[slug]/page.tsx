"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Booking, Business, Service } from "@/lib/types";
import { addDays, formatClp, formatDateTime, formatTime, minToTime, todayIso, WEEKDAYS } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";

export default function BusinessPage() {
  const { slug } = useParams<{ slug: string }>();
  const router = useRouter();
  const { user } = useAuth();

  const [business, setBusiness] = useState<Business | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [service, setService] = useState<Service | null>(null);
  const [date, setDate] = useState(todayIso());
  const [slots, setSlots] = useState<string[] | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api<{ business: Business }>(`/businesses/${slug}`)
      .then((d) => setBusiness(d.business))
      .catch(() => setNotFound(true));
  }, [slug]);

  useEffect(() => {
    if (!service) return;
    setSlots(null);
    setSelected(null);
    api<{ slots: string[] }>(`/businesses/${slug}/availability?serviceId=${service.id}&date=${date}`)
      .then((d) => setSlots(d.slots))
      .catch((err) => {
        setSlots([]);
        setError((err as Error).message);
      });
  }, [slug, service, date]);

  async function handleBook() {
    if (!service || !selected) return;
    if (!user) {
      router.push(`/login?next=/b/${slug}`);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const d = await api<{ booking: Booking }>("/bookings", {
        method: "POST",
        body: JSON.stringify({ serviceId: service.id, startsAt: selected }),
      });
      setBooking(d.booking);
    } catch (err) {
      setError((err as Error).message);
      // La hora pudo haberla tomado otra persona: refrescamos la disponibilidad
      setSlots((s) => s?.filter((x) => x !== selected) ?? null);
      setSelected(null);
    } finally {
      setSubmitting(false);
    }
  }

  if (notFound) return <p className="text-slate-500">No encontramos este negocio.</p>;
  if (!business) return <p className="text-slate-500">Cargando…</p>;

  if (booking) {
    return (
      <div className="mx-auto max-w-md card text-center">
        <p className="text-4xl">✅</p>
        <h1 className="mt-2 text-xl font-semibold">¡Reserva confirmada!</h1>
        <p className="mt-2 text-slate-600">
          {booking.service.name} en {business.name}
        </p>
        <p className="mt-1 font-medium capitalize">{formatDateTime(booking.startsAt)}</p>
        <div className="mt-6 flex justify-center gap-2">
          <Link href="/mis-reservas" className="btn">Ver mis reservas</Link>
          <button className="btn-secondary" onClick={() => { setBooking(null); setService(null); }}>
            Reservar otra
          </button>
        </div>
      </div>
    );
  }

  const isOwner = user?.role === "OWNER";

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <aside className="space-y-4 lg:col-span-1">
        <div className="card">
          <h1 className="text-2xl font-bold">{business.name}</h1>
          {business.address && <p className="mt-1 text-sm text-slate-500">{business.address}</p>}
          {business.description && <p className="mt-3 text-sm text-slate-600">{business.description}</p>}
        </div>
        <div className="card">
          <h2 className="mb-2 font-semibold">Horario</h2>
          <ul className="space-y-1 text-sm">
            {[1, 2, 3, 4, 5, 6, 0].map((wd) => {
              const h = business.hours?.find((x) => x.weekday === wd);
              return (
                <li key={wd} className="flex justify-between">
                  <span>{WEEKDAYS[wd]}</span>
                  <span className="text-slate-500">{h ? `${minToTime(h.openMin)} – ${minToTime(h.closeMin)}` : "Cerrado"}</span>
                </li>
              );
            })}
          </ul>
        </div>
      </aside>

      <section className="space-y-6 lg:col-span-2">
        <div className="card">
          <h2 className="mb-3 font-semibold">1. Elige un servicio</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {business.services?.map((s) => (
              <button
                key={s.id}
                onClick={() => { setService(s); setError(null); }}
                className={`rounded-lg border p-3 text-left transition ${
                  service?.id === s.id ? "border-brand-600 bg-brand-50" : "border-slate-200 hover:border-brand-500"
                }`}
              >
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-slate-500">{s.durationMin} min · {formatClp(s.priceClp)}</p>
              </button>
            ))}
          </div>
        </div>

        {service && (
          <div className="card">
            <h2 className="mb-3 font-semibold">2. Elige día y hora</h2>
            <input
              type="date"
              className="input mb-4 max-w-xs"
              value={date}
              min={todayIso()}
              max={addDays(todayIso(), 60)}
              onChange={(e) => e.target.value && setDate(e.target.value)}
            />
            {slots === null ? (
              <p className="text-sm text-slate-500">Buscando horas disponibles…</p>
            ) : slots.length === 0 ? (
              <p className="text-sm text-slate-500">No hay horas disponibles este día. Prueba con otra fecha.</p>
            ) : (
              <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                {slots.map((s) => (
                  <button
                    key={s}
                    onClick={() => setSelected(s)}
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
        )}

        <ErrorMessage message={error} />

        {selected && service && (
          <div className="card flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium">{service.name} · {formatClp(service.priceClp)}</p>
              <p className="text-sm capitalize text-slate-500">{formatDateTime(selected)}</p>
            </div>
            {isOwner ? (
              <p className="text-sm text-slate-500">Ingresa con una cuenta de cliente para reservar.</p>
            ) : (
              <button className="btn" onClick={handleBook} disabled={submitting}>
                {submitting ? "Reservando…" : user ? "Confirmar reserva" : "Ingresa para reservar"}
              </button>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
