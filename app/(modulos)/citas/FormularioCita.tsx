"use client";

import { Search, UserRound } from "lucide-react";
import { useEffect, useMemo, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { TimePicker } from "@/components/ui/TimePicker";
import { dentroDeHorario, horasDeInicio, textoHorario, type Horario } from "@/lib/horario";
import { buscarPacientes, type FilaPaciente } from "../pacientes/actions";
import { crearCita } from "./actions";
import type { Cita, Odontologo, TipoCita } from "./tipos";

const DURACIONES = [15, 30, 45, 60, 90, 120].map((d) => ({ value: String(d), label: `${d} minutos` }));
export function FormularioCita({
  odontologos, tiposCita, inicial, horario, duracionDefecto, onCerrar, onCreada,
}: {
  tiposCita: TipoCita[];
  horario: Horario;
  duracionDefecto: number;
  odontologos: Odontologo[];
  inicial: { fecha: string; hora: string; odontologoId: string };
  onCerrar: () => void;
  onCreada: (c: Cita) => void;
}) {
  const [termino, setTermino] = useState("");
  const [resultados, setResultados] = useState<FilaPaciente[]>([]);
  const [paciente, setPaciente] = useState<FilaPaciente | null>(null);
  const [odontologo, setOdontologo] = useState(inicial.odontologoId || odontologos[0]?.id || "");
  const [fecha, setFecha] = useState(inicial.fecha);
  const HORAS = useMemo(() => horasDeInicio(horario), [horario]);
  const [hora, setHora] = useState(HORAS.includes(inicial.hora) ? inicial.hora : HORAS[0] ?? "");
  const [duracion, setDuracion] = useState(String(duracionDefecto));
  const [motivo, setMotivo] = useState("");
  const [tipo, setTipo] = useState<string>(tiposCita.find((t) => t.codigo === "tratamiento")?.codigo ?? tiposCita[0]?.codigo ?? "");
  const [obs, setObs] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  useEffect(() => {
    if (paciente || termino.trim().length < 2) { setResultados([]); return; }
    const t = setTimeout(() => { buscarPacientes(termino.trim()).then(setResultados).catch(() => setResultados([])); }, 400);
    return () => clearTimeout(t);
  }, [termino, paciente]);

  function guardar() {
    if (!paciente) return setError("Seleccione un paciente.");
    if (!fecha) return setError("Seleccione la fecha.");
    if (!dentroDeHorario(horario, hora, Number(duracion))) {
      return setError(`La cita debe quedar dentro del horario de atención (${textoHorario(horario)}) y no cruzar un descanso.`);
    }
    setError(null);
    iniciar(async () => {
      try {
        const r = await crearCita({
          paciente_id: paciente.id, odontologo_id: odontologo, fecha, hora_inicio: hora,
          duracion_min: Number(duracion), motivo, tipo, observaciones: obs,
        });
        if (r.ok) onCreada(r.datos); else setError(r.error);
      } catch {
        setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
      }
    });
  }

  return (
    <Modal titulo="Nueva cita" onCerrar={onCerrar}>
      <div className="space-y-5">
        <div>
          <span className={etiqueta}>Paciente</span>
          {paciente ? (
            <div className="mt-1.5 flex items-center justify-between rounded-xl border border-marca-200 bg-marca-50 px-3 py-2.5">
              <span className="flex items-center gap-2 text-[13px] font-medium text-marca-800">
                <UserRound size={16} /> {paciente.apellido_paterno} {paciente.apellido_materno}, {paciente.nombres}
                <span className="font-mono text-[11px] text-marca-700">{paciente.dni}</span>
              </span>
              <button type="button" className="text-[12px] font-semibold text-marca-700 hover:underline" onClick={() => { setPaciente(null); setTermino(""); }}>Cambiar</button>
            </div>
          ) : (
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-[calc(50%+3px)] -translate-y-1/2 text-slate-400" />
              <input className={`${campo} pl-9`} placeholder="Buscar por DNI o nombre…" value={termino} onChange={(e) => setTermino(e.target.value)} autoComplete="off" />
              {resultados.length > 0 && (
                <ul className="absolute z-10 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
                  {resultados.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="flex w-full items-center justify-between px-3 py-2 text-left text-[13px] hover:bg-slate-50"
                        onClick={() => { setPaciente(p); setResultados([]); }}>
                        <span>{p.apellido_paterno} {p.apellido_materno}, {p.nombres}</span>
                        <span className="font-mono text-[11px] text-slate-500">{p.dni}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {odontologos.length > 1 ? (
          <div>
            <span className={etiqueta}>Odontólogo</span>
            <Select className="mt-1.5" value={odontologo} onChange={setOdontologo} opciones={odontologos.map((o) => ({ value: o.id, label: o.nombre }))} />
          </div>
        ) : (
          <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600">Odontólogo: <strong className="text-slate-800">{odontologos[0]?.nombre ?? "—"}</strong></p>
        )}

        <div className="grid grid-cols-2 gap-4">
          <div>
            <span className={etiqueta}>Fecha</span>
            <DatePicker className="mt-1.5" value={fecha} onChange={setFecha} />
          </div>
          <div>
            <span className={etiqueta}>Hora</span>
            <TimePicker className="mt-1.5" value={hora} onChange={setHora} opciones={HORAS} />
          </div>
        </div>
        <p className="-mt-3 text-[11.5px] text-slate-400">Horario de atención: {textoHorario(horario)}.</p>

        <div>
          <span className={etiqueta}>Duración</span>
          <Select className="mt-1.5" value={duracion} onChange={setDuracion} opciones={DURACIONES} />
        </div>
        <div>
          <span className={etiqueta}>Tipo de cita</span>
          <Select className="mt-1.5" value={tipo} onChange={setTipo} opciones={tiposCita.map((t) => ({ value: t.codigo, label: `${t.nombre}${t.cobra ? "" : " (sin cobro)"}` }))} />
        </div>

        <label className={`${etiqueta} block`}>Motivo
          <input className={campo} value={motivo} onChange={(e) => setMotivo(e.target.value)} maxLength={300} placeholder="Ej. Control, limpieza, dolor en molar…" />
        </label>
        <label className={`${etiqueta} block`}>Observaciones (opcional)
          <textarea className={`${campo} h-auto`} rows={2} value={obs} onChange={(e) => setObs(e.target.value)} maxLength={500} />
        </label>

        {error && <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente} onClick={guardar}>{pendiente ? "Guardando…" : "Agendar cita"}</button>
        </div>
      </div>
    </Modal>
  );
}
