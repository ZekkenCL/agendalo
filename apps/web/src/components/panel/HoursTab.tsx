"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import type { BusinessHour } from "@/lib/types";
import { minToTime, timeToMin, WEEKDAYS } from "@/lib/format";
import { ErrorMessage } from "@/components/ErrorMessage";

interface Row {
  weekday: number;
  open: boolean;
  from: string;
  to: string;
}

const ORDER = [1, 2, 3, 4, 5, 6, 0]; // lunes primero

export function HoursTab({ hours, onChange }: { hours: BusinessHour[]; onChange: () => void }) {
  const [rows, setRows] = useState<Row[]>(() =>
    ORDER.map((weekday) => {
      const h = hours.find((x) => x.weekday === weekday);
      return {
        weekday,
        open: !!h,
        from: h ? minToTime(h.openMin) : "10:00",
        to: h ? minToTime(h.closeMin) : "19:00",
      };
    }),
  );
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  function update(weekday: number, patch: Partial<Row>) {
    setSaved(false);
    setRows((rs) => rs.map((r) => (r.weekday === weekday ? { ...r, ...patch } : r)));
  }

  async function save() {
    setSubmitting(true);
    setError(null);
    try {
      await api("/owner/hours", {
        method: "PUT",
        body: JSON.stringify(
          rows.filter((r) => r.open).map((r) => ({ weekday: r.weekday, openMin: timeToMin(r.from), closeMin: timeToMin(r.to) })),
        ),
      });
      setSaved(true);
      onChange();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="card max-w-xl space-y-4">
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.weekday} className="flex items-center gap-3">
            <label className="flex w-32 items-center gap-2 text-sm">
              <input type="checkbox" checked={r.open} onChange={(e) => update(r.weekday, { open: e.target.checked })} />
              {WEEKDAYS[r.weekday]}
            </label>
            {r.open ? (
              <>
                <input type="time" className="input max-w-32" value={r.from} onChange={(e) => update(r.weekday, { from: e.target.value })} />
                <span className="text-slate-400">a</span>
                <input type="time" className="input max-w-32" value={r.to} onChange={(e) => update(r.weekday, { to: e.target.value })} />
              </>
            ) : (
              <span className="text-sm text-slate-400">Cerrado</span>
            )}
          </li>
        ))}
      </ul>
      <ErrorMessage message={error} />
      <div className="flex items-center gap-3">
        <button className="btn" onClick={save} disabled={submitting}>{submitting ? "Guardando…" : "Guardar horario"}</button>
        {saved && <span className="text-sm text-green-700">Horario guardado ✓</span>}
      </div>
    </div>
  );
}
