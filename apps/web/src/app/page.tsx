"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import type { Business } from "@/lib/types";

export default function HomePage() {
  const [businesses, setBusinesses] = useState<Business[] | null>(null);

  useEffect(() => {
    api<{ businesses: Business[] }>("/businesses")
      .then((d) => setBusinesses(d.businesses))
      .catch(() => setBusinesses([]));
  }, []);

  return (
    <div className="space-y-10">
      <section className="rounded-2xl bg-gradient-to-br from-brand-600 to-brand-700 px-6 py-12 text-white sm:px-10">
        <h1 className="text-3xl font-bold sm:text-4xl">Reserva tu hora en segundos</h1>
        <p className="mt-3 max-w-xl text-brand-100">
          Peluquerías, barberías, centros de estética y más. Sin llamadas ni mensajes: elige el servicio, el día y
          la hora.
        </p>
        <Link href="/registro" className="mt-6 inline-block rounded-lg bg-white px-4 py-2 text-sm font-medium text-brand-700 hover:bg-brand-50">
          ¿Tienes un negocio? Regístralo gratis
        </Link>
      </section>

      <section>
        <h2 className="mb-4 text-xl font-semibold">Negocios</h2>
        {businesses === null ? (
          <p className="text-slate-500">Cargando…</p>
        ) : businesses.length === 0 ? (
          <p className="text-slate-500">Todavía no hay negocios registrados.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {businesses.map((b) => (
              <Link key={b.id} href={`/b/${b.slug}`} className="card transition hover:border-brand-500">
                <h3 className="font-semibold">{b.name}</h3>
                {b.address && <p className="mt-1 text-sm text-slate-500">{b.address}</p>}
                {b.description && <p className="mt-2 text-sm text-slate-600">{b.description}</p>}
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
