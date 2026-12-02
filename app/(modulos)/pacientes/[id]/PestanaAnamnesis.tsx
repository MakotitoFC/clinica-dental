"use client";

import { Plus } from "lucide-react";
import { useCallback, useState } from "react";
import { Modal } from "@/components/Modal";
import { botonPrimario } from "@/components/Panel";
import { IconoTipo } from "@/components/ui/IconosTipo";
import { formatearFecha } from "@/lib/formato";
import { guardarAnamnesis } from "../actions";
import { FormularioAnamnesis } from "./formulario-anamnesis";

export interface ConsultaAnamnesis {
  id: string; fecha: string; tipo: string; tipo_nombre: string; tipo_color: string; tipo_icono: string; motivo: string | null;
  alergias: string | null; antecedentes_medicos: string | null; antecedentes_odontologicos: string | null; medicamentos_actuales: string | null;
}
const partir = (t: string | null | undefined) => (t ?? "").split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);

function Bloque({ titulo, texto }: { titulo: string; texto: string | null }) {
  return (
    <div className="min-w-0">
      <dt className="text-[12.5px] font-bold text-slate-800">{titulo}</dt>
      <dd className="whitespace-pre-wrap break-words text-[12.5px] text-slate-600">{texto?.trim() ? texto : "—"}</dd>
    </div>
  );
}

function Tarjeta({ c }: { c: ConsultaAnamnesis }) {
  const alergias = partir(c.alergias);
  const medicamentos = partir(c.medicamentos_actuales);
  return (
    <li className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-start justify-between gap-3 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: c.tipo_color }}>
            <IconoTipo nombre={c.tipo_icono} size={20} />
          </span>
          <div className="min-w-0">
            <p className="text-[15px] font-bold text-slate-900">{c.tipo_nombre}</p>
            <p className="text-[12px] text-slate-500">el {formatearFecha(c.fecha)}{c.motivo ? ` · ${c.motivo}` : ""}</p>
          </div>
        </div>
        {alergias.length > 0 && (
          <span className="shrink-0 rounded-full border border-red-400 px-2.5 py-0.5 text-[11px] font-semibold text-red-600">{alergias.length} {alergias.length === 1 ? "alergia" : "alergias"}</span>
        )}
      </div>
      <div className="mx-4 mt-3 border-t border-slate-100" />
      <dl className="grid gap-3 px-4 py-3 sm:grid-cols-3">
        <Bloque titulo="Antecedentes médicos" texto={c.antecedentes_medicos} />
        <Bloque titulo="Antecedentes odontológicos" texto={c.antecedentes_odontologicos} />
        <Bloque titulo="Medicación" texto={medicamentos.join(", ")} />
      </dl>
      {alergias.length > 0 && (
        <>
          <div className="mx-4 border-t border-slate-100" />
          <div className="flex flex-wrap items-center gap-1.5 px-4 py-3">
            <span className="mr-1 text-[12.5px] font-bold text-slate-800">Alergias</span>
            {alergias.map((a) => <span key={a} className="rounded-full border border-red-400 px-2.5 py-0.5 text-[12px] font-semibold text-red-600">{a}</span>)}
          </div>
        </>
      )}
    </li>
  );
}

/** Anamnesis por consulta: cada visita (primera vez, urgencia…) tiene la suya. El odontólogo registra una nueva desde un modal. */
export function PestanaAnamnesis({
  pacienteId, consultas, tipos, puedeEditar,
}: {
  pacienteId: string;
  consultas: ConsultaAnamnesis[];
  tipos: { codigo: string; nombre: string }[];
  puedeEditar: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const cerrar = useCallback(() => setAbierto(false), []);
  const ultima = consultas[0] ?? null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">Anamnesis</h2>
          <p className="text-[12px] text-slate-500">
            {consultas.length === 0 ? "Aún no se registró ninguna anamnesis." : `${consultas.length} ${consultas.length === 1 ? "consulta registrada" : "consultas registradas"}.`}
          </p>
        </div>
        {puedeEditar && <button className={botonPrimario} onClick={() => setAbierto(true)}><Plus size={16} /> Registrar anamnesis</button>}
      </div>

      {consultas.length === 0 ? (
        <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">
          {puedeEditar ? "Registre la anamnesis de la consulta con «Registrar anamnesis»." : "La anamnesis aún no fue registrada por el odontólogo."}
        </p>
      ) : (
        <ul className="grid items-start gap-4 lg:grid-cols-2 max-h-[calc(100dvh-19rem)] min-h-64 overflow-y-auto overscroll-contain pr-1">{consultas.map((c) => <Tarjeta key={c.id} c={c} />)}</ul>
      )}

      {abierto && (
        <Modal titulo="Registrar anamnesis" ancho="max-w-xl" onCerrar={cerrar}>
          <FormularioAnamnesis accion={guardarAnamnesis.bind(null, pacienteId)} inicial={ultima} tipos={tipos} onGuardado={cerrar} onCancelar={cerrar} />
        </Modal>
      )}
    </div>
  );
}
