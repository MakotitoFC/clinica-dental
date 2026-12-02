"use client";

import { Check, Lock, Minus, Save, ShieldCheck } from "lucide-react";
import { useState, useTransition } from "react";
import { botonPrimario } from "@/components/Panel";
import { PERMISOS, llavePermiso, tienePermiso, type MapaPermisos } from "@/lib/permisos";
import { CARGO_ROL, ROLES, type Rol } from "@/lib/roles";
import { guardarPermisos } from "./actions";

type Nivel = "si" | "lectura" | "no";
/** Accesos fijos: los define la base de datos (RLS) y no se pueden cambiar desde la pantalla. */
const FIJOS: { modulo: string; detalle?: string; niveles: Record<Rol, Nivel> }[] = [
  { modulo: "Calendario de citas", niveles: { odontologo: "si", asistente: "si", administrador: "si" } },
  { modulo: "Pacientes (datos y búsqueda)", niveles: { odontologo: "si", asistente: "si", administrador: "si" } },
  { modulo: "Atenciones, diagnósticos, plan, recetas y exámenes", niveles: { odontologo: "si", asistente: "no", administrador: "no" } },
  { modulo: "Equipo, auditoría y configuración", detalle: "La firma solo la gestiona el odontólogo.", niveles: { odontologo: "no", asistente: "no", administrador: "si" } },
];

function Celda({ n }: { n: Nivel }) {
  if (n === "si") return <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-emerald-700"><Check size={15} /> Completo</span>;
  if (n === "lectura") return <span className="inline-flex items-center gap-1 text-[12px] font-semibold text-amber-700"><Check size={15} /> Solo lectura</span>;
  return <span className="inline-flex items-center gap-1 text-[12px] text-slate-400"><Minus size={15} /> Sin acceso</span>;
}

function Interruptor({ activo, onCambiar, deshabilitado, etiqueta }: { activo: boolean; onCambiar: (v: boolean) => void; deshabilitado: boolean; etiqueta: string }) {
  return (
    <button type="button" role="switch" aria-checked={activo} aria-label={etiqueta} disabled={deshabilitado} onClick={() => onCambiar(!activo)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors disabled:opacity-60 ${activo ? "bg-marca-600" : "bg-slate-300"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${activo ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

/**
 * Permisos por rol. Los accesos fijos vienen de la base de datos; los marcados con interruptor los puede ajustar el
 * administrador (restringen más, nunca amplían lo que la base de datos prohíbe).
 */
export function PermisosPorRol({ inicial, puedeEditar }: { inicial: MapaPermisos; puedeEditar: boolean }) {
  const [mapa, setMapa] = useState<MapaPermisos>(inicial);
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const cambiado = JSON.stringify(mapa) !== JSON.stringify(inicial);

  function guardar() {
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await guardarPermisos(mapa);
        setAviso(r.ok ? { ok: true, texto: "Permisos guardados." } : { ok: false, texto: r.error });
      } catch {
        setAviso({ ok: false, texto: "No tiene permiso para guardar o su sesión expiró." });
      }
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-600"><ShieldCheck size={18} /></span>
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">Permisos por rol</h2>
          <p className="text-[12px] text-slate-500">
            {puedeEditar ? "Active o desactive lo que puede hacer cada rol. " : "Solo el administrador puede cambiarlos. "}
            Los accesos con candado los fija la base de datos.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-[13px]" style={{ minWidth: 640 }}>
          <thead>
            <tr className="border-b border-slate-200 text-[11px] font-bold uppercase tracking-wide text-slate-500">
              <th className="py-2.5 pr-3">Módulo / acción</th>
              {ROLES.map((r) => <th key={r} className="px-3 py-2.5">{CARGO_ROL[r]}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {FIJOS.map((f) => (
              <tr key={f.modulo}>
                <td className="py-3 pr-3 font-medium text-slate-800">
                  <span className="flex items-center gap-1.5"><Lock size={12} className="text-slate-300" />{f.modulo}</span>
                  {f.detalle && <span className="block pl-[18px] text-[11.5px] font-normal text-slate-500">{f.detalle}</span>}
                </td>
                {ROLES.map((r) => <td key={r} className="px-3 py-3"><Celda n={f.niveles[r]} /></td>)}
              </tr>
            ))}
            {PERMISOS.map((p) => (
              <tr key={p.clave}>
                <td className="py-3 pr-3 font-medium text-slate-800">{p.nombre}<span className="block text-[11.5px] font-normal text-slate-500">{p.detalle}</span></td>
                {ROLES.map((r) => (
                  <td key={r} className="px-3 py-3">
                    {r === "administrador"
                      ? <Celda n={p.clave === "historia_lectura" ? "lectura" : "si"} />
                      : (p.roles as readonly Rol[]).includes(r)
                      ? <Interruptor activo={tienePermiso(mapa, r, p.clave)} deshabilitado={!puedeEditar || pendiente} etiqueta={`${p.nombre} — ${CARGO_ROL[r]}`}
                          onCambiar={(v) => setMapa((m) => ({ ...m, [llavePermiso(r, p.clave)]: v }))} />
                      : <span className="inline-flex items-center gap-1 text-[12px] text-slate-400"><Minus size={15} /> —</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {puedeEditar && (
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
          <button type="button" className={botonPrimario} disabled={pendiente || !cambiado} onClick={guardar}>
            <Save size={15} /> {pendiente ? "Guardando…" : "Guardar permisos"}
          </button>
          {aviso && <span role={aviso.ok ? "status" : "alert"} className={`text-[12.5px] ${aviso.ok ? "text-emerald-700" : "text-red-600"}`}>{aviso.texto}</span>}
        </div>
      )}
    </section>
  );
}
