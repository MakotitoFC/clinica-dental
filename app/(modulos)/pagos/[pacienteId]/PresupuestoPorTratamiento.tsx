"use client";

import { Paginacion, usePaginacion } from "@/components/ui/Tabla";
import { soles } from "@/lib/dinero";

export interface PlanResumen { id: string; etiqueta: string; presupuesto: number; pagado: number; saldo: number; mensualidad?: number | null; fase?: string }
export interface ProcedimientoFila { id: string; plan: string; procedimiento: string; pieza: number | null; estado: string; costo: number }

/** Presupuesto por tratamiento: resumen de cada plan y sus procedimientos, con desplazamiento interno y paginación. */
export function PresupuestoPorTratamiento({ planes, filas }: { planes: PlanResumen[]; filas: ProcedimientoFila[] }) {
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(filas, 6);
  const variosPlanes = planes.length > 1;

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="mb-3 text-[13px] font-bold text-slate-900">Presupuesto por tratamiento</h3>
      {planes.length === 0 ? (
        <p className="py-3 text-center text-[12.5px] text-slate-400">El odontólogo aún no registró un plan de tratamiento con costos.</p>
      ) : (
        <>
          <div className="max-h-[32rem] space-y-3 overflow-y-auto overscroll-contain pr-1">
            {planes.map((p) => (
              <div key={p.id}>
                <p className="mb-1.5 flex flex-wrap items-center gap-2 text-[12.5px] font-bold text-slate-800">
                  {p.etiqueta}
                  {p.mensualidad ? <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10.5px] font-semibold text-slate-600">Ortodoncia · {p.fase === "retencion" ? "retención" : "tratamiento"}</span> : null}
                </p>
                {p.mensualidad ? (
                  <p className="mb-1.5 text-[12px] text-slate-500">
                    Mensualidad {soles(p.mensualidad)} · cuotas cubiertas <b className="text-slate-700">{Math.floor(p.pagado / p.mensualidad)}</b>
                    {p.saldo > 0 && p.pagado % p.mensualidad > 0 ? ` · faltan ${soles(p.mensualidad - (p.pagado % p.mensualidad))} para la siguiente` : ""}
                  </p>
                ) : null}
                <div className="grid grid-cols-3 gap-2">
                  {([
                    ["Presupuesto", p.presupuesto, "#016d94", "text-slate-900"],
                    ["Pagado", p.pagado, "#27ae60", "text-emerald-700"],
                    ["Saldo", p.saldo, p.saldo > 0 ? "#f39c12" : "#27ae60", p.saldo > 0 ? "text-amber-700" : "text-emerald-700"],
                  ] as const).map(([etiqueta, valor, color, texto]) => (
                    <div key={etiqueta} className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
                      <span className="h-7 w-1 shrink-0 rounded-full" style={{ background: color }} />
                      <div className="min-w-0">
                        <p className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">{etiqueta}</p>
                        <p className={`truncate text-[13px] font-bold ${texto}`}>{soles(valor)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <ul className="divide-y divide-slate-100 text-[13px]">
              {visibles.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                  <span className="min-w-0">
                    {d.procedimiento}{d.pieza ? <span className="ml-1 font-mono text-[11px] text-slate-400">pieza {d.pieza}</span> : null}
                    <span className={`ml-2 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold ${d.estado === "culminado" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                      {d.estado === "culminado" ? "culminado" : "pendiente"}
                    </span>
                    {variosPlanes && <span className="block text-[11px] text-slate-400">{d.plan}</span>}
                  </span>
                  <span className="shrink-0 font-medium">{soles(d.costo)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="-mx-4 -mb-4 mt-3 sm:-mx-5 sm:-mb-5">
            <Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />
          </div>
        </>
      )}
    </section>
  );
}
