"use client";

import { Check, Save, X } from "lucide-react";
import { useActionState, useEffect, useState } from "react";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { Select } from "@/components/ui/Select";
import type { EstadoForm } from "../actions";

type Inicial = { alergias: string | null; antecedentes_medicos: string | null; antecedentes_odontologicos: string | null; medicamentos_actuales: string | null } | null;

/** Las alergias y medicamentos se guardan como texto separado por comas; aquí se editan como etiquetas. */
function partir(texto: string | null | undefined): string[] {
  return (texto ?? "").split(/[,;\n]+/).map((s) => s.trim()).filter(Boolean);
}

function Etiquetas({
  nombre, valor, onChange, placeholder, tono,
}: {
  nombre: string;
  valor: string[];
  onChange: (v: string[]) => void;
  placeholder: string;
  tono: "rojo" | "marca";
}) {
  const [borrador, setBorrador] = useState("");
  const agregar = () => {
    const limpio = borrador.trim().replace(/[,;]+$/, "");
    if (limpio && !valor.some((v) => v.toLowerCase() === limpio.toLowerCase())) onChange([...valor, limpio]);
    setBorrador("");
  };
  const chip = tono === "rojo" ? "border-red-400 text-red-600" : "border-marca-300 bg-marca-50 text-marca-800";
  return (
    <div>
      <input type="hidden" name={nombre} value={valor.join(", ")} />
      <input
        value={borrador}
        onChange={(e) => setBorrador(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") { e.preventDefault(); agregar(); }
          if (e.key === "Backspace" && !borrador && valor.length) onChange(valor.slice(0, -1));
        }}
        onBlur={agregar}
        placeholder={placeholder}
        className={campo}
      />
      <p className="mt-1 text-[11px] text-slate-400">Escriba y presione Enter o coma para agregar.</p>
      {valor.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {valor.map((v) => (
            <span key={v} className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[12px] font-semibold ${chip}`}>
              {v}
              <button type="button" aria-label={`Quitar ${v}`} onClick={() => onChange(valor.filter((x) => x !== v))} className="opacity-60 hover:opacity-100">
                <X size={13} />
              </button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Formulario de anamnesis para el modal: al guardar con éxito avisa a quien lo abrió. */
export function FormularioAnamnesis({
  accion, inicial, tipos, onGuardado, onCancelar,
}: {
  tipos: { codigo: string; nombre: string }[];
  accion: (prev: EstadoForm, fd: FormData) => Promise<EstadoForm>;
  inicial: Inicial;
  onGuardado: () => void;
  onCancelar: () => void;
}) {
  const [estado, enviar, pendiente] = useActionState<EstadoForm, FormData>(accion, {});
  const [alergias, setAlergias] = useState(() => partir(inicial?.alergias));
  const [medicamentos, setMedicamentos] = useState(() => partir(inicial?.medicamentos_actuales));
  const [tipo, setTipo] = useState(tipos.find((t) => t.codigo === "primera_consulta")?.codigo ?? tipos[0]?.codigo ?? "");

  useEffect(() => { if (estado.ok) onGuardado(); }, [estado.ok, onGuardado]);

  return (
    <form action={enviar} className="space-y-4">
      <input type="hidden" name="tipo" value={tipo} />
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className={etiqueta}>Tipo de consulta</span>
          <Select className="mt-1.5" value={tipo} onChange={setTipo} opciones={tipos.map((t) => ({ value: t.codigo, label: t.nombre }))} />
        </div>
        <label className={etiqueta}>Motivo (opcional)
          <input name="motivo" className={campo} maxLength={300} placeholder="Ej. Dolor en molar inferior" defaultValue={estado.valores?.motivo ?? ""} />
        </label>
      </div>
      <label className={etiqueta}>Antecedentes médicos
        <textarea name="antecedentes_medicos" rows={3} className={campo} defaultValue={estado.valores?.antecedentes_medicos ?? inicial?.antecedentes_medicos ?? ""}
          placeholder="Enfermedades crónicas, cirugías, hospitalizaciones, embarazo…" />
      </label>
      <label className={etiqueta}>Antecedentes odontológicos
        <textarea name="antecedentes_odontologicos" rows={3} className={campo} defaultValue={estado.valores?.antecedentes_odontologicos ?? inicial?.antecedentes_odontologicos ?? ""}
          placeholder="Tratamientos previos, extracciones, sensibilidad, hábitos (bruxismo, higiene)…" />
      </label>
      <div>
        <span className={etiqueta}>Alergias</span>
        <div className="mt-1.5"><Etiquetas nombre="alergias" valor={alergias} onChange={setAlergias} tono="rojo" placeholder="Ej. Penicilina, látex, anestésicos…" /></div>
      </div>
      <div>
        <span className={etiqueta}>Medicación actual</span>
        <div className="mt-1.5"><Etiquetas nombre="medicamentos_actuales" valor={medicamentos} onChange={setMedicamentos} tono="marca" placeholder="Ej. Losartán 50 mg, metformina…" /></div>
      </div>

      {estado.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{estado.error}</p>}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <button type="button" className={botonBorde} onClick={onCancelar}>Cancelar</button>
        <button disabled={pendiente} className={botonPrimario}>
          {estado.ok ? <Check size={15} /> : <Save size={15} />} {pendiente ? "Guardando…" : "Guardar anamnesis"}
        </button>
      </div>
    </form>
  );
}
