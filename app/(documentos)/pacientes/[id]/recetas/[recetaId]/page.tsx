/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { notFound } from "next/navigation";
import { COLORES_EXACTOS, PanelDocumento } from "@/components/documentos/Documento";
import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { urlFirma } from "@/lib/firma";
import { calcularEdad, nombreCompleto } from "@/lib/formato";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

/**
 * Receta en el diseño del talonario: dos hojas lado a lado, «RP.» (medicamentos) e «INDICACIONES»
 * (dosis, frecuencia, duración e indicaciones), cada una con su membrete, marca de agua y fecha.
 */
export default async function RecetaImprimible({ params }: { params: Promise<{ id: string; recetaId: string }> }) {
  await requerirRol(...ROLES_OPERATIVOS);
  const { id, recetaId } = await params;
  const config = await obtenerConfiguracion();
  const supabase = await createClient();

  const { data: r } = await supabase
    .from("recetas")
    .select(`id, fecha, indicaciones_generales,
      odontologo:perfiles!recetas_odontologo_id_fkey ( nombres, apellidos ),
      atenciones!inner ( episodios_tratamiento!inner ( paciente_id ) ),
      receta_detalle ( id, medicamento, dosis, frecuencia, duracion, indicaciones, created_at )`)
    .eq("id", recetaId)
    .maybeSingle();
  const receta = r as any;
  // La receta debe pertenecer al paciente de la URL
  if (!receta || receta.atenciones?.episodios_tratamiento?.paciente_id !== id) notFound();

  const { data: p } = await supabase.from("pacientes").select("dni, nombres, apellido_paterno, apellido_materno, fecha_nacimiento").eq("id", id).maybeSingle();
  if (!p) notFound();

  const firmaUrl = await urlFirma();

  const items = [...receta.receta_detalle].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const nombreFirma = config.firma_nombre ?? `C.D. ${receta.odontologo ? `${receta.odontologo.nombres} ${receta.odontologo.apellidos}` : ""}`.trim();

  const datosPaciente = (
    <p className="mb-3 text-[12.5px] text-slate-800">
      <span className="font-semibold">Paciente:</span> {nombreCompleto(p)} · <span className="font-semibold">DNI</span> {p.dni} · {calcularEdad(p.fecha_nacimiento)} años
    </p>
  );

  return (
    <div className="mx-auto max-w-[1180px] space-y-4 p-4 sm:p-6 print:max-w-none print:space-y-0 print:p-0">
      {/* Hoja apaisada al imprimir (el talonario tiene dos mitades) */}
      <style>{`@media print { @page { size: A4 landscape; margin: 6mm; } }`}</style>

      <div className="grid overflow-hidden rounded-xl border border-slate-300 bg-white md:grid-cols-2 md:divide-x md:divide-dashed md:divide-slate-300 print:grid-cols-2 print:divide-x print:divide-dashed print:rounded-none print:border-0" style={COLORES_EXACTOS}>
        <PanelDocumento membrete={config.membrete} titulo="RP." fecha={receta.fecha} className="min-h-[560px] print:min-h-[190mm]">
          {datosPaciente}
          <ol className="space-y-3 text-[14px] text-slate-900">
            {items.map((d: any, i: number) => (
              <li key={d.id} className="flex gap-2"><span className="font-semibold">{i + 1}.</span><span className="font-semibold">{d.medicamento}</span></li>
            ))}
          </ol>
        </PanelDocumento>

        <PanelDocumento
          membrete={config.membrete}
          titulo="INDICACIONES"
          fecha={receta.fecha}
          className="min-h-[560px] print:min-h-[190mm]"
          pie={
            <div className="text-center text-[12.5px]">
              {firmaUrl && <img src={firmaUrl} alt="Firma del odontólogo" className="mx-auto mb-1 h-14 object-contain" />}
              <div className={`mx-auto w-64 border-t border-slate-500 pt-1 ${firmaUrl ? "" : "mt-10"}`}>
                <p className="font-semibold">{nombreFirma}</p>
              </div>
            </div>
          }
        >
          <ol className="space-y-3 text-[13.5px] text-slate-900">
            {items.map((d: any, i: number) => (
              <li key={d.id} className="flex gap-2">
                <span className="font-semibold">{i + 1}.</span>
                <span>
                  {d.dosis}, {d.frecuencia}, durante {d.duracion}.
                  {d.indicaciones && <span className="block text-slate-700">{d.indicaciones}</span>}
                </span>
              </li>
            ))}
          </ol>
          {receta.indicaciones_generales && (
            <p className="mt-5 whitespace-pre-wrap border-t border-slate-200 pt-3 text-[13px] text-slate-800">{receta.indicaciones_generales}</p>
          )}
        </PanelDocumento>
      </div>
    </div>
  );
}
