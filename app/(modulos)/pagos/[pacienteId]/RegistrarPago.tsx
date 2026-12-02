"use client";

import { Plus, Wallet } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { soles } from "@/lib/dinero";
import { hoyIso } from "@/lib/fechas";
import { Modal } from "@/components/Modal";
import { ModalDocumento } from "@/components/documentos/VisorDocumento";
import { botonBorde, botonPrimario } from "@/components/Panel";
import { registrarPago } from "../actions";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";

export interface PlanOpcion { plan_id: string; etiqueta: string; saldo: number }
export interface CitaOpcion { id: string; etiqueta: string }

const campo =
  "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-[13px] font-normal outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100";
const etiqueta = "block text-[12px] font-semibold text-slate-700";

function Formulario({ pacienteId, planes, citas, metodos, onCerrar, onRegistrado }: {
  pacienteId: string; planes: PlanOpcion[]; citas: CitaOpcion[]; metodos: MetodoOpcion[]; onCerrar: () => void; onRegistrado: (pagoId: string) => void;
}) {
  const router = useRouter();
  const conSaldo = planes.filter((p) => p.saldo > 0);
  const [plan, setPlan] = useState(conSaldo[0]?.plan_id ?? "");
  const [cita, setCita] = useState("");
  const [monto, setMonto] = useState("");
  const [fecha, setFecha] = useState(hoyIso());
  const [medio, setMedio] = useState<string>(metodos[0]?.codigo ?? "");
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  const saldoPlan = planes.find((p) => p.plan_id === plan)?.saldo;

  function guardar() {
    setError(null);
    iniciar(async () => {
      const r = await registrarPago({
        paciente_id: pacienteId, plan_id: plan || null, cita_id: cita || null,
        monto: Number(monto.replace(",", ".")), fecha, medio_pago: medio, observacion: obs,
      });
      if (!r.ok) return setError(r.error);
      router.refresh();
      onRegistrado(r.pagoId ?? "");
    });
  }

  return (
    <div className="space-y-4">
      <div>
        <span className={etiqueta}>Tratamiento</span>
        <Select className="mt-1.5" value={plan} onChange={setPlan}
          opciones={[{ value: "", label: "Pago a cuenta (sin tratamiento)" }, ...planes.map((p) => ({ value: p.plan_id, label: `${p.etiqueta} · saldo ${soles(p.saldo)}` }))]} />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>Monto (S/)
          <input className={campo} inputMode="decimal" placeholder="0.00" value={monto} onChange={(e) => setMonto(e.target.value)} />
          {saldoPlan !== undefined && saldoPlan > 0 && (
            <button type="button" className="mt-1 text-[11.5px] font-semibold text-marca-700 hover:underline" onClick={() => setMonto(String(saldoPlan))}>
              Pagar saldo completo ({soles(saldoPlan)})
            </button>
          )}
        </label>
        <div>
          <span className={etiqueta}>Fecha</span>
          <DatePicker className="mt-1.5" value={fecha} max={hoyIso()} onChange={setFecha} />
        </div>
      </div>
      <fieldset>
        <legend className={etiqueta}>Medio de pago</legend>
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {metodos.map(({ codigo: v, nombre: t }) => (
            <button key={v} type="button" aria-pressed={medio === v} onClick={() => setMedio(v)}
              className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-semibold ${medio === v ? "border-marca-600 bg-marca-600 text-white" : "border-slate-300 bg-white text-slate-600 hover:bg-slate-50"}`}>
              {t}
            </button>
          ))}
        </div>
      </fieldset>
      <div>
        <span className={etiqueta}>Cita relacionada (opcional)</span>
        <Select className="mt-1.5" value={cita} onChange={setCita}
          opciones={[{ value: "", label: "— ninguna —" }, ...citas.map((c) => ({ value: c.id, label: c.etiqueta }))]} />
      </div>
      <label className={etiqueta}>Observación (opcional)
        <input className={campo} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={300} />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
        <button type="button" disabled={pendiente || !monto} className={botonPrimario} onClick={guardar}>
          <Plus size={16} /> {pendiente ? "Registrando…" : "Registrar y emitir recibo"}
        </button>
      </div>
    </div>
  );
}

/** Botón «Registrar pago»: abre el formulario en un modal y, al guardar, muestra el recibo (también en un modal). */
export interface MetodoOpcion { codigo: string; nombre: string }

export function RegistrarPago({ pacienteId, planes, citas, metodos }: { pacienteId: string; planes: PlanOpcion[]; citas: CitaOpcion[]; metodos: MetodoOpcion[] }) {
  const [abierto, setAbierto] = useState(false);
  const [recibo, setRecibo] = useState<string | null>(null);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)} className={botonPrimario}><Wallet size={16} /> Registrar pago</button>
      {abierto && (
        <Modal titulo="Registrar pago" ancho="max-w-lg" onCerrar={() => setAbierto(false)}>
          <Formulario pacienteId={pacienteId} planes={planes} citas={citas} metodos={metodos} onCerrar={() => setAbierto(false)}
            onRegistrado={(id) => { setAbierto(false); if (id) setRecibo(id); }} />
        </Modal>
      )}
      {recibo && <ModalDocumento href={`/pagos/${pacienteId}/recibo/${recibo}`} titulo="Recibo de pago" ancho="max-w-3xl" onCerrar={() => setRecibo(null)} />}
    </>
  );
}
