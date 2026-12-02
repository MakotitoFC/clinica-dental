"use client";

const PALETA = ["#016d94", "#0ea5e9", "#27ae60", "#14b8a6", "#f39c12", "#e67e22", "#e74c3c", "#e11d74", "#8e5ea2", "#64748b"];

/** Elegir un color: paleta rápida más un selector libre. Devuelve «#rrggbb». */
export function SelectorColor({ valor, onChange }: { valor: string; onChange: (v: string) => void }) {
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-2">
      {PALETA.map((c) => (
        <button key={c} type="button" aria-label={`Color ${c}`} aria-pressed={valor.toLowerCase() === c} onClick={() => onChange(c)}
          className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-110 ${valor.toLowerCase() === c ? "border-slate-900" : "border-white shadow-sm ring-1 ring-slate-200"}`}
          style={{ background: c }} />
      ))}
      <label className="ml-1 flex items-center gap-1.5 text-[12px] text-slate-500">
        Otro
        <input type="color" value={valor} onChange={(e) => onChange(e.target.value)} className="h-7 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5" />
      </label>
    </div>
  );
}
