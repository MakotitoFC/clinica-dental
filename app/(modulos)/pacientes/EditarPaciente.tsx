"use client";

import { Save } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario } from "@/components/Panel";
import { CamposPaciente, validarDatosPersonales, type DatosPersonales } from "./CamposPaciente";
import { modificarPaciente } from "./actions";

function Formulario({ id, inicial, onCerrar, onGuardado }: {
  id: string; inicial: DatosPersonales; onCerrar: () => void; onGuardado?: (d: DatosPersonales) => void;
}) {
  const router = useRouter();
  const [d, setD] = useState(inicial);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar() {
    const e = validarDatosPersonales(d);
    setErrores(e);
    if (Object.keys(e).length) return;
    setError(null);
    iniciar(async () => {
      const r = await modificarPaciente(id, d);
      if (!r.ok) { if (r.errores) setErrores(r.errores); setError(r.error ?? null); return; }
      onGuardado?.(d);
      router.refresh();
      onCerrar();
    });
  }

  return (
    <div className="space-y-4">
      <CamposPaciente d={d} onCambiar={(p) => setD((x) => ({ ...x, ...p }))} errores={errores} />
      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
      <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
        <button type="button" className={botonPrimario} disabled={pendiente} onClick={guardar}><Save size={15} /> {pendiente ? "Guardando…" : "Guardar cambios"}</button>
      </div>
    </div>
  );
}

/** Edición de los datos personales en un modal centrado. `children` es el contenido del botón que lo abre. */
export function EditarPaciente({ id, inicial, className, children, onGuardado }: {
  id: string; inicial: DatosPersonales; className?: string; children: React.ReactNode; onGuardado?: (d: DatosPersonales) => void;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>{children}</button>
      {abierto && (
        <Modal titulo="Editar paciente" ancho="max-w-xl" onCerrar={() => setAbierto(false)}>
          <Formulario id={id} inicial={inicial} onCerrar={() => setAbierto(false)} onGuardado={onGuardado} />
        </Modal>
      )}
    </>
  );
}
