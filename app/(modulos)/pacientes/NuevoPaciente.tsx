"use client";

import { Check, ChevronLeft, ChevronRight, Plus, UserPlus, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { calcularEdad, formatearFecha } from "@/lib/formato";
import { CamposPaciente, DATOS_VACIOS, validarDatosPersonales, type DatosPersonales } from "./CamposPaciente";
import { registrarPaciente } from "./actions";

/** Campo de lista con etiquetas: se escribe, se pulsa «Añadir» (o Enter) y queda como etiqueta. */
function Etiquetas({ etiquetaTexto, ejemplo, valores, onCambiar }: { etiquetaTexto: string; ejemplo: string; valores: string[]; onCambiar: (v: string[]) => void }) {
  const [texto, setTexto] = useState("");
  function anadir() {
    const t = texto.replace(/[,;\n]+/g, " ").trim();
    if (t && !valores.some((v) => v.toLowerCase() === t.toLowerCase())) onCambiar([...valores, t]);
    setTexto("");
  }
  return (
    <div>
      <span className={etiqueta}>{etiquetaTexto}</span>
      <div className="mt-1.5 flex gap-2">
        <input className={`${campo} !mt-0 flex-1`} value={texto} placeholder={`Ej: ${ejemplo}`} maxLength={80}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); anadir(); } }} />
        <button type="button" onClick={anadir} disabled={!texto.trim()} className={`${botonBorde} text-marca-700`}>Añadir</button>
      </div>
      {valores.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {valores.map((v) => (
            <span key={v} className="inline-flex items-center gap-1 rounded-full bg-marca-50 py-0.5 pl-2.5 pr-1 text-[12px] font-semibold text-marca-700">
              {v}
              <button type="button" aria-label={`Quitar ${v}`} onClick={() => onCambiar(valores.filter((x) => x !== v))}
                className="flex h-4 w-4 items-center justify-center rounded-full hover:bg-marca-100"><X size={11} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function Pasos({ actual, total }: { actual: number; total: number }) {
  return (
    <div className="flex items-center" aria-label={`Paso ${actual + 1} de ${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <div key={i} className="flex flex-1 items-center last:flex-none">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 text-[12px] font-bold ${
            i < actual ? "border-marca-600 bg-marca-600 text-white" : i === actual ? "border-marca-600 bg-white text-marca-700" : "border-slate-200 bg-white text-slate-300"}`}>
            {i < actual ? <Check size={15} /> : i + 1}
          </span>
          {i < total - 1 && <span className={`mx-2 h-0.5 flex-1 rounded-full ${i < actual ? "bg-marca-600" : "bg-slate-200"}`} />}
        </div>
      ))}
    </div>
  );
}

function Formulario({ puedeAnamnesis, onCerrar }: { puedeAnamnesis: boolean; onCerrar: () => void }) {
  const router = useRouter();
  const titulos = puedeAnamnesis ? ["Datos personales", "Datos médicos", "Confirmar"] : ["Datos personales", "Confirmar"];
  const [paso, setPaso] = useState(0);
  const [d, setD] = useState<DatosPersonales>(DATOS_VACIOS);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [alergias, setAlergias] = useState<string[]>([]);
  const [antecedentes, setAntecedentes] = useState<string[]>([]);
  const [medicamentos, setMedicamentos] = useState<string[]>([]);
  const [odonto, setOdonto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const esUltimo = paso === titulos.length - 1;

  function validarDatos(): boolean {
    const e = validarDatosPersonales(d);
    setErrores(e);
    return Object.keys(e).length === 0;
  }

  function guardar() {
    setError(null);
    iniciar(async () => {
      const r = await registrarPaciente(d, puedeAnamnesis ? {
        alergias: alergias.join(", "), antecedentes_medicos: antecedentes.join(", "),
        medicamentos_actuales: medicamentos.join(", "), antecedentes_odontologicos: odonto,
      } : null);
      if (r.ok) { router.push(`/pacientes/${r.id}`); router.refresh(); onCerrar(); return; }
      if (r.errores) { setErrores(r.errores); setPaso(0); }
      setError(r.error ?? null);
    });
  }

  return (
    <div className="space-y-4">
      <Pasos actual={paso} total={titulos.length} />
      <p className="text-[12px] text-slate-500">Paso {paso + 1}: {titulos[paso]}</p>

      {paso === 0 && <CamposPaciente d={d} onCambiar={(p) => setD((x) => ({ ...x, ...p }))} errores={errores} />}

      {puedeAnamnesis && paso === 1 && (
        <div className="space-y-4">
          <Etiquetas etiquetaTexto="Alergias" ejemplo="Penicilina" valores={alergias} onCambiar={setAlergias} />
          <Etiquetas etiquetaTexto="Antecedentes médicos" ejemplo="Hipertensión" valores={antecedentes} onCambiar={setAntecedentes} />
          <Etiquetas etiquetaTexto="Medicamentos actuales" ejemplo="Enalapril 5 mg" valores={medicamentos} onCambiar={setMedicamentos} />
          <label className={etiqueta}>Antecedentes odontológicos
            <input className={campo} value={odonto} maxLength={500} onChange={(e) => setOdonto(e.target.value)} placeholder="Ej: Ortodoncia previa" />
          </label>
          <p className="text-[12px] text-slate-500">Opcional: la anamnesis completa se puede llenar o ajustar después desde la ficha del paciente.</p>
        </div>
      )}

      {esUltimo && (
        <div className="space-y-4">
          <div className="flex flex-col items-center gap-2 py-1 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-marca-50 text-marca-600"><UserPlus size={26} /></span>
            <p className="text-[15px] font-bold text-slate-900">Revise y guarde al paciente</p>
            <p className="max-w-sm text-[12.5px] text-slate-500">Al guardar se crea la ficha del paciente y se abre para continuar.</p>
          </div>
          <dl className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 text-[13px]">
            {[
              ["Paciente", `${d.apellido_paterno} ${d.apellido_materno}, ${d.nombres}`.replace(/\s+,/, ",")],
              ["DNI", d.dni],
              ["Edad", d.fecha_nacimiento ? `${calcularEdad(d.fecha_nacimiento)} años (${formatearFecha(d.fecha_nacimiento)})` : "—"],
              ["Celular", d.celular || "—"],
              ...(puedeAnamnesis ? [["Alergias", alergias.join(", ") || "Ninguna indicada"]] : []),
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between gap-4 px-4 py-2.5"><dt className="text-slate-500">{k}</dt><dd className="text-right font-semibold text-slate-900">{v}</dd></div>
            ))}
          </dl>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        {paso === 0
          ? <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          : <button type="button" className={botonBorde} onClick={() => setPaso(paso - 1)}><ChevronLeft size={15} /> Atrás</button>}
        {esUltimo
          ? <button type="button" className={botonPrimario} disabled={pendiente} onClick={guardar}><Check size={15} /> {pendiente ? "Guardando…" : "Guardar paciente"}</button>
          : <button type="button" className={botonPrimario} onClick={() => { if (paso !== 0 || validarDatos()) setPaso(paso + 1); }}>Continuar <ChevronRight size={15} /></button>}
      </div>
    </div>
  );
}

/** Botón «Nuevo paciente»: abre el registro por pasos en un modal. */
export function NuevoPaciente({ puedeAnamnesis }: { puedeAnamnesis: boolean }) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setAbierto(true)}
        className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-marca-600 px-4 text-[13px] font-semibold text-white hover:bg-marca-700">
        <Plus size={16} /> Nuevo paciente
      </button>
      {abierto && (
        <Modal titulo="Nuevo paciente" ancho="max-w-xl" onCerrar={() => setAbierto(false)}>
          <Formulario puedeAnamnesis={puedeAnamnesis} onCerrar={() => setAbierto(false)} />
        </Modal>
      )}
    </>
  );
}
