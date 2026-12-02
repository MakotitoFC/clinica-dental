/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { notFound } from "next/navigation";
import { PanelDocumento } from "@/components/documentos/Documento";
import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { urlFirma } from "@/lib/firma";
import { soles } from "@/lib/dinero";
import { calcularEdad, formatearFecha, nombreCompleto } from "@/lib/formato";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

const ESTADO_PLAN: Record<string, string> = {
  propuesto: "Propuesto", aprobado: "Aprobado", en_curso: "En curso", culminado: "Culminado", cancelado: "Cancelado",
};

/** Plan de tratamiento y presupuesto en el diseño del talonario. */
export default async function PlanImprimible({ params }: { params: Promise<{ id: string; planId: string }> }) {
  await requerirRol(...ROLES_OPERATIVOS);
  const { id, planId } = await params;
  const config = await obtenerConfiguracion();
  const supabase = await createClient();

  const { data: pl } = await supabase
    .from("planes_tratamiento")
    .select(`id, fecha, estado, observaciones,
      episodios_tratamiento!inner ( paciente_id ),
      plan_tratamiento_detalle ( id, procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, created_at )`)
    .eq("id", planId)
    .maybeSingle();
  const plan = pl as any;
  // El plan debe pertenecer al paciente de la URL
  if (!plan || plan.episodios_tratamiento?.paciente_id !== id) notFound();

  const [{ data: p }, { data: saldo }] = await Promise.all([
    supabase.from("pacientes").select("dni, nombres, apellido_paterno, apellido_materno, fecha_nacimiento").eq("id", id).maybeSingle(),
    supabase.from("v_saldo_plan").select("presupuesto, pagado, saldo").eq("plan_id", planId).maybeSingle(),
  ]);
  if (!p) notFound();

  const firmaUrl = await urlFirma();

  const detalle = [...plan.plan_tratamiento_detalle].sort((a: any, b: any) => a.created_at.localeCompare(b.created_at));
  const total = detalle.reduce((t: number, d: any) => t + Number(d.costo), 0);

  return (
    <div className="mx-auto max-w-[210mm] space-y-4 p-4 sm:p-6 print:max-w-none print:space-y-0 print:p-0">
      <style>{`@media print { @page { size: A4 portrait; margin: 6mm; } }`}</style>

      <article className="overflow-hidden rounded-xl border border-slate-300 print:rounded-none print:border-0">
        <PanelDocumento
          membrete={config.membrete}
          titulo="PLAN DE TRATAMIENTO"
          fecha={plan.fecha}
          className="min-h-[640px] print:min-h-[270mm]"
          pie={
            <div className="text-center text-[12.5px]">
              {firmaUrl && <img src={firmaUrl} alt="Firma del odontólogo" className="mx-auto mb-1 h-14 object-contain" />}
              <div className={`mx-auto w-64 border-t border-slate-500 pt-1 ${firmaUrl ? "" : "mt-10"}`}>
                <p className="font-semibold">{config.firma_nombre ?? "Cirujano dentista"}</p>
              </div>
            </div>
          }
        >
          <p className="mb-4 text-[12.5px] text-slate-800">
            <span className="font-semibold">Paciente:</span> {nombreCompleto(p)} · <span className="font-semibold">DNI</span> {p.dni} · {calcularEdad(p.fecha_nacimiento)} años
            <span className="ml-3 text-slate-500">Estado: {ESTADO_PLAN[plan.estado] ?? plan.estado}</span>
          </p>

          <table className="w-full text-left text-[12.5px] text-slate-900">
            <thead>
              <tr className="border-b-2 border-slate-400 text-[11px] uppercase tracking-wide text-slate-600">
                <th className="py-2 pr-2">Procedimiento</th><th className="px-2 py-2">Pieza</th><th className="px-2 py-2">Superf.</th>
                <th className="px-2 py-2 text-right">Costo</th><th className="py-2 pl-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {detalle.length === 0 && <tr><td colSpan={5} className="py-6 text-center text-slate-500">Sin procedimientos.</td></tr>}
              {detalle.map((d: any) => (
                <tr key={d.id} className="border-b border-slate-200 align-top">
                  <td className="py-2 pr-2 font-semibold">{d.procedimiento}</td>
                  <td className="px-2 py-2 font-mono">{d.pieza_fdi ?? "—"}</td>
                  <td className="px-2 py-2">{d.superficies.join(" ") || "—"}</td>
                  <td className="px-2 py-2 text-right font-mono">{soles(d.costo)}</td>
                  <td className="py-2 pl-3">{d.estado === "culminado" ? `Culminado ${formatearFecha(d.fecha_culminacion)}` : "Pendiente"}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="ml-auto mt-4 grid w-72 grid-cols-[1fr_auto] gap-y-1 text-[13px] text-slate-900">
            <dt className="font-semibold">Presupuesto total</dt><dd className="text-right font-mono font-semibold">{soles(total)}</dd>
            {saldo && (<>
              <dt className="text-slate-600">Pagado</dt><dd className="text-right font-mono">{soles(saldo.pagado ?? 0)}</dd>
              <dt className="font-semibold">Saldo pendiente</dt><dd className="text-right font-mono font-semibold">{soles(Math.max(0, Number(saldo.saldo ?? 0)))}</dd>
            </>)}
          </dl>

          {plan.observaciones && <p className="mt-5 whitespace-pre-wrap text-[12.5px] text-slate-800"><span className="font-semibold">Observaciones: </span>{plan.observaciones}</p>}
        </PanelDocumento>
      </article>
    </div>
  );
}
