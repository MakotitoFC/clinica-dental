"use client";

import { Ban, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { FilaVacia, Pildora, TablaCard, accionFila, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";
import { soles } from "@/lib/dinero";
import { formatearFecha } from "@/lib/formato";
import { anularGasto, registrarGasto } from "./actions";

export interface GastoFila { id: string; fecha: string; concepto: string; categoria: string | null; monto: number; metodo: string | null; anulado: boolean; motivo: string | null }
export interface MetodoOpc { codigo: string; nombre: string }

function ModalGasto({ fechaInicial, metodos, onCerrar }: { fechaInicial: string; metodos: MetodoOpc[]; onCerrar: () => void }) {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [fecha, setFecha] = useState(fechaInicial);
  const [concepto, setConcepto] = useState("");
  const [categoria, setCategoria] = useState("");
  const [monto, setMonto] = useState("");
  const [medio, setMedio] = useState("");
  const [obs, setObs] = useState("");

  function guardar() {
    setError(null);
    iniciar(async () => {
      const r = await registrarGasto({ fecha, concepto, categoria, monto: Number(monto.replace(",", ".")), medio_pago: medio, observacion: obs });
      if (!r.ok) { setError(r.error); return; }
      router.refresh();
      onCerrar();
    });
  }
  return (
    <Modal titulo="Registrar gasto" ancho="max-w-lg" onCerrar={onCerrar}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div><span className={etiqueta}>Fecha</span><DatePicker className="mt-1.5" value={fecha} onChange={setFecha} /></div>
          <label className={etiqueta}>Monto (S/)<input className={campo} inputMode="decimal" placeholder="0.00" value={monto} onChange={(e) => setMonto(e.target.value)} /></label>
        </div>
        <label className={etiqueta}>Concepto<input className={campo} maxLength={150} value={concepto} onChange={(e) => setConcepto(e.target.value)} placeholder="Ej. Alquiler, insumos, luz…" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiqueta}>Categoría (opcional)<input className={campo} maxLength={60} value={categoria} onChange={(e) => setCategoria(e.target.value)} placeholder="Ej. Insumos" /></label>
          <div>
            <span className={etiqueta}>Método de pago (opcional)</span>
            <Select className="mt-1.5" value={medio} onChange={setMedio} opciones={[{ value: "", label: "— sin indicar —" }, ...metodos.map((m) => ({ value: m.codigo, label: m.nombre }))]} />
          </div>
        </div>
        <label className={etiqueta}>Observación (opcional)<input className={campo} maxLength={300} value={obs} onChange={(e) => setObs(e.target.value)} /></label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente || !concepto.trim() || !monto} onClick={guardar}>{pendiente ? "Guardando…" : "Registrar gasto"}</button>
        </div>
      </div>
    </Modal>
  );
}

/** Gastos del día seleccionado: tabla, alta y anulación (solo administrador). */
export function GastosCaja({ gastos, fecha, metodos }: { gastos: GastoFila[]; fecha: string; metodos: MetodoOpc[] }) {
  const router = useRouter();
  const [nuevo, setNuevo] = useState(false);
  const [anulando, setAnulando] = useState<GastoFila | null>(null);
  const [motivo, setMotivo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function confirmar() {
    if (!anulando) return;
    setError(null);
    iniciar(async () => {
      const r = await anularGasto(anulando.id, motivo);
      if (!r.ok) { setError(r.error); return; }
      setAnulando(null); setMotivo(""); router.refresh();
    });
  }

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-[15px] font-bold text-slate-900">Gastos del día</h3>
        <button className={botonPrimario} onClick={() => setNuevo(true)}><Plus size={16} /> Registrar gasto</button>
      </div>
      <TablaCard>
        <table className={tabla} style={{ minWidth: 560 }}>
          <thead className={thead}>
            <tr><th className={th}>Concepto</th><th className={th}>Categoría</th><th className={th}>Método</th><th className={`${th} text-right`}>Monto</th><th className={`${th} text-right`}>Acciones</th></tr>
          </thead>
          <tbody className={tbody}>
            {gastos.length === 0 && <FilaVacia columnas={5}>No hay gastos registrados en esta fecha.</FilaVacia>}
            {gastos.map((g) => (
              <tr key={g.id} className={fila}>
                <td className={td}>
                  <span className={g.anulado ? "text-slate-400 line-through" : "font-semibold text-slate-800"}>{g.concepto}</span>
                  {g.anulado && <span className="block text-[11.5px] font-semibold text-red-600">ANULADO: {g.motivo}</span>}
                </td>
                <td className={`${td} text-slate-600`}>{g.categoria ?? "—"}</td>
                <td className={`${td} text-slate-600`}>{g.metodo ?? "—"}</td>
                <td className={`${td} text-right font-mono ${g.anulado ? "text-slate-400 line-through" : ""}`}>{soles(g.monto)}</td>
                <td className={td}>
                  <div className="flex justify-end">
                    {g.anulado ? <Pildora tono="gris">Anulado</Pildora> : (
                      <button aria-label="Anular gasto" title="Anular" className={`${accionFila} hover:!bg-red-50 hover:!text-red-600`}
                        onClick={() => { setAnulando(g); setMotivo(""); setError(null); }}><Ban size={16} /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>

      {nuevo && <ModalGasto fechaInicial={fecha} metodos={metodos} onCerrar={() => setNuevo(false)} />}
      {anulando && (
        <Modal titulo="Anular gasto" ancho="max-w-md" onCerrar={() => setAnulando(null)}>
          <div className="space-y-4">
            <p className="text-[13px] text-slate-600">
              Gasto: <strong className="text-slate-900">{anulando.concepto}</strong> ({soles(anulando.monto)} · {formatearFecha(anulando.fecha)}). El gasto no se borra: queda marcado como anulado.
            </p>
            <label className={etiqueta}>Motivo<input className={campo} maxLength={300} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></label>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className={botonBorde} onClick={() => setAnulando(null)}>Cancelar</button>
              <button disabled={pendiente || motivo.trim().length < 3} onClick={confirmar}
                className="rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">Anular gasto</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
