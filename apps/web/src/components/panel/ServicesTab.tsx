"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { Service } from "@/lib/types";
import { formatClp } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";

export function ServicesTab({ services, onChange }: { services: Service[]; onChange: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    setSubmitting(true);
    setError(null);
    try {
      await api("/owner/services", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          durationMin: Number(form.get("durationMin")),
          priceClp: Number(form.get("priceClp")),
        }),
      });
      formEl.reset();
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function remove(id: string) {
    if (!confirm("¿Eliminar este servicio? Las reservas existentes se mantienen.")) return;
    try {
      await api(`/owner/services/${id}`, { method: "DELETE" });
      onChange();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-2">
        {services.length === 0 ? (
          <p className="card text-slate-500">Aún no tienes servicios. Agrega el primero.</p>
        ) : (
          services.map((s) => (
            <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-4 py-3">
              <div>
                <p className="font-medium">{s.name}</p>
                <p className="text-sm text-slate-500">{s.durationMin} min · {formatClp(s.priceClp)}</p>
              </div>
              <button className="text-sm text-red-600 hover:underline" onClick={() => remove(s.id)}>Eliminar</button>
            </div>
          ))
        )}
      </div>

      <form onSubmit={handleAdd} className="card space-y-4">
        <h2 className="font-semibold">Agregar servicio</h2>
        <div>
          <label className="label" htmlFor="name">Nombre</label>
          <input id="name" name="name" required className="input" placeholder="Ej: Corte de pelo" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label" htmlFor="durationMin">Duración (min)</label>
            <input id="durationMin" name="durationMin" type="number" min={5} max={480} step={5} defaultValue={30} required className="input" />
          </div>
          <div>
            <label className="label" htmlFor="priceClp">Precio (CLP)</label>
            <input id="priceClp" name="priceClp" type="number" min={0} step={500} required className="input" />
          </div>
        </div>
        <ErrorMessage message={error} />
        <button className="btn" disabled={submitting}>{submitting ? "Guardando…" : "Agregar"}</button>
      </form>
    </div>
  );
}
