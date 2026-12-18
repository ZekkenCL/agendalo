"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Business } from "@/lib/types";
import { CreateBusinessForm } from "@/components/panel/CreateBusinessForm";
import { BookingsTab } from "@/components/panel/BookingsTab";
import { ServicesTab } from "@/components/panel/ServicesTab";
import { HoursTab } from "@/components/panel/HoursTab";

const TABS = [
  { id: "bookings", label: "Reservas" },
  { id: "services", label: "Servicios" },
  { id: "hours", label: "Horario" },
] as const;

type TabId = (typeof TABS)[number]["id"];

export default function PanelPage() {
  const { user, loading } = useAuth();
  const router = useRouter();
  const [business, setBusiness] = useState<Business | null | undefined>(undefined);
  const [tab, setTab] = useState<TabId>("bookings");

  const load = useCallback(() => {
    api<{ business: Business | null }>("/owner/business").then((d) => setBusiness(d.business));
  }, []);

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/login?next=/panel");
    else if (user.role !== "OWNER") router.replace("/");
    else load();
  }, [user, loading, router, load]);

  if (business === undefined) return <p className="text-slate-500">Cargando…</p>;
  if (business === null) return <CreateBusinessForm onCreated={load} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">{business.name}</h1>
          <p className="text-sm text-slate-500">Panel de administración</p>
        </div>
        <Link href={`/b/${business.slug}`} className="text-sm text-brand-600 hover:underline" target="_blank">
          Ver página pública → /b/{business.slug}
        </Link>
      </div>

      <div className="flex gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm font-medium ${
              tab === t.id ? "border-brand-600 text-brand-600" : "border-transparent text-slate-500 hover:text-slate-700"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "bookings" && <BookingsTab slug={business.slug} hours={business.hours ?? []} />}
      {tab === "services" && <ServicesTab services={business.services ?? []} onChange={load} />}
      {tab === "hours" && <HoursTab hours={business.hours ?? []} onChange={load} />}
    </div>
  );
}
