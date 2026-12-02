"use client";

import { Ban, Printer } from "lucide-react";
import { VisorDocumento } from "@/components/documentos/VisorDocumento";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Paginacion, usePaginacion } from "@/components/ui/Tabla";
import { numeroRecibo, soles } from "@/lib/dinero";
import { formatearFecha } from "@/lib/formato";
import { anularPago } from "../actions";

export interface PagoFila {
  id: string;
  numero_recibo: number;
  fecha: string;
  monto: number;
  /** Nombre del método de pago (ya resuelto desde el catálogo). */
  medio_pago: string;
  observacion: string | null;
  anulado: boolean;
  motivo_anulacion: string | null;
  concepto: string;
}

export function HistorialPagos({ pacienteId, pagos, puedeAnular = true }: { pacienteId: string; pagos: PagoFila[]; puedeAnular?: boolean }) {
  const router = useRouter();
  const [anulando, setAnulando] = useState<string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(pagos, 4);

  function confirmar(id: string) {
    setError(null);
    iniciar(async () => {
      const r = await anularPago(pacienteId, id, motivo);
      if (!r.ok) return setError(r.error);
      setAnulando(null); setMotivo(""); router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="mb-3 text-[13px] font-bold text-slate-900">Historial de pagos</h3>
      {error && <p role="alert" className="mb-2 rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
      {pagos.length === 0 ? (
        <p className="py-4 text-center text-[12.5px] text-slate-400">Aún no hay pagos registrados.</p>
      ) : (
        <ul className="max-h-[32rem] space-y-2 overflow-y-auto overscroll-contain pr-1">
          {visibles.map((p) => (
            <li key={p.id} className={`rounded-xl border p-3 ${p.anulado ? "border-slate-200 bg-slate-50 opacity-70" : "border-slate-200"}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className={`text-[14px] font-bold ${p.anulado ? "text-slate-500 line-through" : "text-slate-900"}`}>{soles(p.monto)}</p>
                  <p className="text-[12px] text-slate-500">
                    {numeroRecibo(p.numero_recibo)} · {formatearFecha(p.fecha)} · {p.medio_pago}
                  </p>
                  <p className="text-[12px] text-slate-500">{p.concepto}{p.observacion ? ` · ${p.observacion}` : ""}</p>
                  {p.anulado && <p className="text-[11.5px] font-semibold text-red-600">ANULADO: {p.motivo_anulacion}</p>}
                </div>
                <div className="flex gap-1.5">
                  <VisorDocumento href={`/pagos/${pacienteId}/recibo/${p.id}`} titulo={`Recibo N.° ${numeroRecibo(p.numero_recibo)}`} ancho="max-w-3xl"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[12px] font-semibold text-slate-700 hover:bg-slate-50">
                    <Printer size={14} /> Recibo
                  </VisorDocumento>
                  {!p.anulado && puedeAnular && (
                    <button onClick={() => { setAnulando(p.id); setMotivo(""); setError(null); }}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-[12px] font-semibold text-red-700 hover:bg-red-50">
                      <Ban size={14} /> Anular
                    </button>
                  )}
                </div>
              </div>
              {anulando === p.id && (
                <div className="mt-3 flex flex-wrap gap-2 border-t pt-3">
                  <input value={motivo} onChange={(e) => setMotivo(e.target.value)} placeholder="Motivo de la anulación" maxLength={300} aria-label="Motivo"
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-[13px] outline-none focus:border-marca-500" />
                  <button disabled={pendiente} onClick={() => confirmar(p.id)}
                    className="rounded-lg bg-red-600 px-3 py-1.5 text-[12.5px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">Confirmar anulación</button>
                  <button onClick={() => setAnulando(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12.5px] font-semibold text-slate-700">Cancelar</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {pagos.length > 0 && (
        <div className="-mx-4 -mb-4 mt-3 sm:-mx-5 sm:-mb-5">
          <Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />
        </div>
      )}
    </section>
  );
}
