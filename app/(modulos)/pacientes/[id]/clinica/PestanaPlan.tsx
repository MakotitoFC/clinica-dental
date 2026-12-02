"use client";

import { useState } from "react";
import { formatearFecha } from "@/lib/formato";
import {
  agregarProcedimiento, cambiarEstadoPlan, configurarOrtodoncia, crearPlan, culminarProcedimiento, eliminarProcedimiento,
} from "./actions";
import type { Fila } from "./datos";
import { Plus, Printer } from "lucide-react";
import { Modal } from "@/components/Modal";
import { VisorDocumento } from "@/components/documentos/VisorDocumento";
import { Aviso, ChipsSuperficies, Encabezado, PieModal, SelectPieza, Seccion, Vacio, botonBorde, botonPrimario, etiqueta, input, soles, useAccion } from "./ui";
import { Select } from "@/components/ui/Select";
import { FilaVacia, Pildora, TablaCard, TarjetaMovil, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";

const ESTADOS_PLAN = [
  ["propuesto", "Propuesto"], ["aprobado", "Aprobado"], ["en_curso", "En curso"], ["culminado", "Culminado"], ["cancelado", "Cancelado"],
] as const;

function TablaDetalle({ plan, pacienteId, editable }: { plan: Fila; pacienteId: string; editable: boolean }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const total = plan.detalle.reduce((s: number, d: Fila) => s + Number(d.costo), 0);
  return (
    <div className="space-y-2">
      <Aviso aviso={aviso} />
      <TablaCard movil={
        <>
          {plan.detalle.length === 0 && <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">Sin procedimientos.</p>}
          {plan.detalle.map((d: Fila) => (
            <TarjetaMovil key={d.id}
              cabecera={<>{d.pieza_fdi ? `Pieza ${d.pieza_fdi}` : "Sin pieza"}{d.superficies.length > 0 ? ` · ${d.superficies.join(" ")}` : ""}</>}
              titulo={d.procedimiento} subtitulo={soles(d.costo)}
              estado={<Pildora tono={d.estado === "culminado" ? "verde" : "gris"}>{d.estado === "culminado" ? "Culminado" : "Pendiente"}</Pildora>}
              pie={editable && d.estado === "pendiente" ? (
                <div className="flex gap-4">
                  <button className="text-[12.5px] font-semibold text-marca-700" disabled={pendiente}
                    onClick={() => ejecutar(() => culminarProcedimiento(pacienteId, d.id), "Procedimiento culminado.")}>Culminar</button>
                  <button className="text-[12.5px] font-semibold text-red-600" disabled={pendiente}
                    onClick={() => ejecutar(() => eliminarProcedimiento(pacienteId, d.id))}>Quitar</button>
                </div>
              ) : undefined} />
          ))}
          <p className="flex justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 text-[13px] font-bold text-slate-800">
            <span>Presupuesto total</span><span className="font-mono">{soles(total)}</span>
          </p>
        </>
      }>
        <table className={tabla} style={{ minWidth: 640 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Procedimiento</th><th className={th}>Pieza</th><th className={th}>Superf.</th>
              <th className={`${th} text-right`}>Costo</th><th className={`${th} text-center`}>Estado</th><th className={th} aria-label="Acciones" />
            </tr>
          </thead>
          <tbody className={tbody}>
            {plan.detalle.length === 0 && <FilaVacia columnas={6}>Sin procedimientos.</FilaVacia>}
            {plan.detalle.map((d: Fila) => (
              <tr key={d.id} className={fila}>
                <td className={`${td} font-semibold text-slate-800`}>{d.procedimiento}</td>
                <td className={`${td} font-mono`}>{d.pieza_fdi ?? "—"}</td>
                <td className={td}>{d.superficies.join(" ") || "—"}</td>
                <td className={`${td} text-right font-mono`}>{soles(d.costo)}</td>
                <td className={`${td} text-center`}>
                  <Pildora tono={d.estado === "culminado" ? "verde" : "gris"}>{d.estado === "culminado" ? `Culminado ${formatearFecha(d.fecha_culminacion)}` : "Pendiente"}</Pildora>
                </td>
                <td className={`${td} whitespace-nowrap text-right`}>
                  {editable && d.estado === "pendiente" && (
                    <>
                      <button className="mr-3 text-[12.5px] font-semibold text-marca-700 hover:underline" disabled={pendiente}
                        onClick={() => ejecutar(() => culminarProcedimiento(pacienteId, d.id), "Procedimiento culminado.")}>Culminar</button>
                      <button className="text-[12.5px] font-semibold text-red-600 hover:underline" disabled={pendiente}
                        onClick={() => ejecutar(() => eliminarProcedimiento(pacienteId, d.id))}>Quitar</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-slate-200 bg-slate-50 font-bold text-slate-800">
              <td className={td} colSpan={3}>Presupuesto total</td>
              <td className={`${td} text-right font-mono`}>{soles(total)}</td><td colSpan={2} />
            </tr>
          </tfoot>
        </table>
      </TablaCard>
    </div>
  );
}

function OrtodonciaPlan({ plan, pacienteId }: { plan: Fila; pacienteId: string }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [es, setEs] = useState<boolean>(!!plan.es_ortodoncia);
  const [mensualidad, setMensualidad] = useState(plan.mensualidad ? String(plan.mensualidad) : "");
  const retencion = plan.fase === "retencion";
  const guardar = (fase: "tratamiento" | "retencion", exito: string) =>
    ejecutar(() => configurarOrtodoncia(pacienteId, plan.id, { es_ortodoncia: es, mensualidad: es && mensualidad ? Number(mensualidad.replace(",", ".")) : null, fase }), exito);
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 p-4">
      <label className="flex items-center gap-2 text-[13px] font-semibold text-slate-800">
        <input type="checkbox" checked={es} onChange={(e) => setEs(e.target.checked)} className="h-4 w-4 accent-[#016d94]" />
        Es un plan de ortodoncia (brackets)
      </label>
      {es && (
        <>
          <div className="grid max-w-md grid-cols-2 gap-3">
            <label className={etiqueta}>Mensualidad (S/)
              <input className={input} inputMode="decimal" value={mensualidad} onChange={(e) => setMensualidad(e.target.value)} placeholder="0.00" />
            </label>
            <div>
              <span className={etiqueta}>Fase</span>
              <p className="mt-1.5 flex h-[42px] items-center">
                <Pildora tono={retencion ? "verde" : "marca"}>{retencion ? "Retención" : "Tratamiento"}</Pildora>
              </p>
            </div>
          </div>
          <p className="text-[11.5px] text-slate-500">
            La mensualidad es una referencia para que la deuda no se acumule: el paciente puede pagar más o todo de una vez.
            {retencion && " En retención, las citas de control no se cobran."}
          </p>
        </>
      )}
      <Aviso aviso={aviso} />
      <div className="flex flex-wrap gap-2">
        <button disabled={pendiente} className={botonBorde} onClick={() => guardar(retencion ? "retencion" : "tratamiento", "Plan de ortodoncia guardado.")}>Guardar ortodoncia</button>
        {es && !retencion && <button disabled={pendiente} className={botonBorde} onClick={() => guardar("retencion", "El plan pasó a retención.")}>Pasar a retención</button>}
        {es && retencion && <button disabled={pendiente} className={botonBorde} onClick={() => guardar("tratamiento", "El plan volvió a tratamiento.")}>Volver a tratamiento</button>}
      </div>
    </div>
  );
}

export interface TratamientoCatalogo { id: string; nombre: string; precio: number }

function ModalProcedimiento({ plan, pacienteId, diagnosticos, tratamientos, onCerrar }: { plan: Fila; pacienteId: string; diagnosticos: Fila[]; tratamientos: TratamientoCatalogo[]; onCerrar: () => void }) {
  const { pendiente, aviso, ejecutar } = useAccion();
  const [proc, setProc] = useState("");
  const [pieza, setPieza] = useState<number | null>(null);
  const [sup, setSup] = useState<string[]>([]);
  const [costo, setCosto] = useState("");
  const [diag, setDiag] = useState("");

  return (
    <Modal titulo="Agregar procedimiento" ancho="max-w-xl" onCerrar={onCerrar}>
      <div className="space-y-4">
        {tratamientos.length > 0 && (
          <div>
            <span className={etiqueta}>Del catálogo de tratamientos (opcional)</span>
            <Select className="mt-1.5" value="" placeholder="— elegir para completar nombre y costo —"
              onChange={(id) => { const t = tratamientos.find((x) => x.id === id); if (t) { setProc(t.nombre); setCosto(String(t.precio)); } }}
              opciones={tratamientos.map((t) => ({ value: t.id, label: `${t.nombre} · ${soles(t.precio)}` }))} />
          </div>
        )}
        <label className={etiqueta}>Procedimiento
          <input className={input} value={proc} onChange={(e) => setProc(e.target.value)} maxLength={200} />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <div><span className={etiqueta}>Pieza dentaria</span><SelectPieza valor={pieza} onChange={setPieza} /></div>
          <label className={etiqueta}>Costo (S/)
            <input className={input} value={costo} onChange={(e) => setCosto(e.target.value)} inputMode="decimal" placeholder="0.00" />
          </label>
        </div>
        <div><span className={etiqueta}>Superficies</span><ChipsSuperficies valor={sup} onChange={setSup} /></div>
        <div>
          <span className={etiqueta}>Diagnóstico relacionado</span>
          <Select className="mt-1.5" value={diag} onChange={setDiag}
            opciones={[{ value: "", label: "— ninguno —" }, ...diagnosticos.map((d) => ({ value: d.id, label: `${d.pieza_fdi ? `${d.pieza_fdi} · ` : ""}${d.descripcion}` }))]} />
        </div>
        <Aviso aviso={aviso} />
        <PieModal onCerrar={onCerrar}>
          <button disabled={pendiente || !proc.trim()} className={botonPrimario}
            onClick={() => ejecutar(
              () => agregarProcedimiento(pacienteId, {
                plan_id: plan.id, diagnostico_id: diag || null, procedimiento: proc, pieza_fdi: pieza,
                superficies: sup as never, costo: Number(costo.replace(",", ".")) || 0,
              }),
              undefined, onCerrar,
            )}>
            {pendiente ? "Guardando…" : "Agregar al plan"}
          </button>
        </PieModal>
      </div>
    </Modal>
  );
}

export function PestanaPlan({ pacienteId, episodios, tratamientos = [] }: { pacienteId: string; episodios: Fila[]; tratamientos?: TratamientoCatalogo[] }) {
  const activo = episodios.find((e) => e.estado === "activo");
  const { pendiente, aviso, ejecutar } = useAccion();
  const [agregando, setAgregando] = useState(false);
  const anteriores = episodios.filter((e) => e.estado !== "activo" && e.plan);

  if (!activo && anteriores.length === 0) {
    return (
      <div className="space-y-4">
        <Encabezado titulo="Plan de tratamiento" descripcion="Procedimientos propuestos, costos y avance." />
        <Vacio>Inicie un episodio de tratamiento (pestaña Atenciones) para crear un plan.</Vacio>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Encabezado titulo="Plan de tratamiento" descripcion="Procedimientos propuestos, costos y avance. El cobro se gestiona en Pagos."
        accion={activo?.plan ? (
          <div className="flex flex-wrap gap-2">
            <VisorDocumento href={`/pacientes/${pacienteId}/plan/${activo.plan.id}`} titulo="Plan de tratamiento y presupuesto" ancho="max-w-3xl" className={botonBorde}>
              <Printer size={15} /> Ver / imprimir
            </VisorDocumento>
            <button className={botonPrimario} onClick={() => setAgregando(true)}><Plus size={16} /> Agregar procedimiento</button>
          </div>
        ) : activo ? (
          <button disabled={pendiente} className={botonPrimario} onClick={() => ejecutar(() => crearPlan(pacienteId, activo.id), "Plan creado.")}>
            <Plus size={16} /> Crear plan de tratamiento
          </button>
        ) : undefined} />
      <Aviso aviso={aviso} />

      {activo && !activo.plan && <Vacio>El episodio activo aún no tiene plan de tratamiento.</Vacio>}

      {activo?.plan && (
        <Seccion titulo={`Plan del ${formatearFecha(activo.plan.fecha)}`}>
          <div className="max-w-xs">
            <span className={etiqueta}>Estado del plan</span>
            <Select className="mt-1.5" value={activo.plan.estado} disabled={pendiente}
              onChange={(v) => ejecutar(() => cambiarEstadoPlan(pacienteId, activo.plan.id, v), "Estado actualizado.")}
              opciones={ESTADOS_PLAN.map(([v, t]) => ({ value: v, label: t }))} />
          </div>
          <OrtodonciaPlan key={`${activo.plan.id}-${activo.plan.fase}-${activo.plan.mensualidad}-${activo.plan.es_ortodoncia}`} plan={activo.plan} pacienteId={pacienteId} />
          <TablaDetalle plan={activo.plan} pacienteId={pacienteId} editable />
          <p className="text-[11.5px] text-slate-500">Al culminar un procedimiento, podrá registrarlo en el odontograma de evolución.</p>
        </Seccion>
      )}

      {anteriores.map((e) => (
        <Seccion key={e.id} titulo={`Episodio anterior · ${formatearFecha(e.fecha_inicio)} (solo lectura)`}>
          <TablaDetalle plan={e.plan} pacienteId={pacienteId} editable={false} />
        </Seccion>
      ))}

      {agregando && activo?.plan && (
        <ModalProcedimiento plan={activo.plan} pacienteId={pacienteId} tratamientos={tratamientos} onCerrar={() => setAgregando(false)}
          diagnosticos={activo.atenciones.flatMap((a: Fila) => a.diagnosticos)} />
      )}
    </div>
  );
}
