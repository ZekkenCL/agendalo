"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { ErrorMessage } from "@/components/ErrorMessage";

export function CreateBusinessForm({ onCreated }: { onCreated: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    setError(null);
    try {
      await api("/owner/business", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          address: form.get("address") || undefined,
          description: form.get("description") || undefined,
        }),
      });
      onCreated();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg card">
      <h1 className="text-xl font-semibold">Crea tu negocio</h1>
      <p className="mb-6 mt-1 text-sm text-slate-500">
        Después podrás agregar tus servicios y tu horario de atención.
      </p>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="name">Nombre del negocio</label>
          <input id="name" name="name" required className="input" placeholder="Ej: Peluquería Ana" />
        </div>
        <div>
          <label className="label" htmlFor="address">Dirección</label>
          <input id="address" name="address" className="input" placeholder="Ej: Av. Providencia 123" />
        </div>
        <div>
          <label className="label" htmlFor="description">Descripción</label>
          <textarea id="description" name="description" rows={3} className="input" />
        </div>
        <ErrorMessage message={error} />
        <button className="btn" disabled={submitting}>{submitting ? "Creando…" : "Crear negocio"}</button>
      </form>
    </div>
  );
}
