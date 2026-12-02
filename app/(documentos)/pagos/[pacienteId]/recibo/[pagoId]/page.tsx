/* eslint-disable @next/next/no-img-element */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { notFound } from "next/navigation";
import { PanelDocumento } from "@/components/documentos/Documento";
import { requerirPermiso, requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { urlFirma } from "@/lib/firma";
import { montoEnLetras, numeroRecibo, soles } from "@/lib/dinero";
import { listarMetodosPago } from "@/lib/metodos-pago";
import { formatearFecha, nombreCompleto } from "@/lib/formato";
import { hora12 } from "@/lib/fechas";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";

/** Recibo interno en el diseño del talonario (membrete, doble línea azul, marca de agua y «Fecha:»). */
export default async function ReciboInterno({ params }: { params: Promise<{ pacienteId: string; pagoId: string }> }) {
  await requerirPermiso(await requerirRol(...ROLES_OPERATIVOS), "pagos");
  const { pacienteId, pagoId } = await params;
  const config = await obtenerConfiguracion();
  const supabase = await createClient();

  const { data: g } = await supabase.from("pagos")
    .select(`id, numero_recibo, fecha, monto, medio_pago, observacion, anulado, motivo_anulacion, plan_id, paciente_id,
      cita:citas ( fecha, hora_inicio, motivo )`)
    .eq("id", pagoId).maybeSingle();
  const pago = g as any;
  if (!pago || pago.paciente_id !== pacienteId) notFound();

  const { data: p } = await supabase.from("pacientes").select("dni, nombres, apellido_paterno, apellido_materno").eq("id", pacienteId).maybeSingle();
  if (!p) notFound();

  // Estado de cuenta del tratamiento hasta este recibo
  let cuenta: { presupuesto: number; acumulado: number } | null = null;
  if (pago.plan_id) {
    const [{ data: s }, { data: previos }] = await Promise.all([
      supabase.from("v_saldo_plan").select("presupuesto").eq("plan_id", pago.plan_id).maybeSingle(),
      supabase.from("pagos").select("monto").eq("plan_id", pago.plan_id).eq("anulado", false).lte("numero_recibo", pago.numero_recibo),
    ]);
    if (s) cuenta = { presupuesto: Number(s.presupuesto), acumulado: (previos ?? []).reduce((t, x) => t + Number(x.monto), 0) };
  }

  const firmaUrl = await urlFirma();
  const metodos = await listarMetodosPago();
  const monto = Number(pago.monto);
  return (
    <div className="mx-auto max-w-[210mm] space-y-4 p-4 sm:p-6 print:max-w-none print:space-y-0 print:p-0">
      <style>{`@media print { @page { size: A4 portrait; margin: 6mm; } }`}</style>

      <article className="relative overflow-hidden rounded-xl border border-slate-300 print:rounded-none print:border-0">
        {pago.anulado && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span className="-rotate-12 rounded-xl border-4 border-red-500 px-6 py-2 text-[42px] font-black tracking-widest text-red-500/70">ANULADO</span>
          </div>
        )}
        <PanelDocumento membrete={config.membrete} titulo={`RECIBO DE PAGO  N.° ${numeroRecibo(pago.numero_recibo)}`} fecha={pago.fecha} className="min-h-[640px] print:min-h-[270mm]">
          {config.ruc && <p className="mb-3 text-[12px] text-slate-600">{config.razon_social} · RUC {config.ruc}</p>}

          <dl className="mb-5 grid grid-cols-[120px_1fr] gap-y-1.5 text-[13px] text-slate-900">
            <dt className="text-slate-500">Paciente</dt><dd className="font-semibold">{nombreCompleto(p)}</dd>
            <dt className="text-slate-500">DNI</dt><dd>{p.dni}</dd>
            <dt className="text-slate-500">Medio de pago</dt><dd>{metodos.find((m) => m.codigo === pago.medio_pago)?.nombre ?? pago.medio_pago}</dd>
            {pago.cita && (<><dt className="text-slate-500">Cita</dt><dd>{formatearFecha(pago.cita.fecha)} {hora12(String(pago.cita.hora_inicio).slice(0, 5))} · {pago.cita.motivo}</dd></>)}
            {pago.observacion && (<><dt className="text-slate-500">Observación</dt><dd>{pago.observacion}</dd></>)}
          </dl>

          <div className="mb-5 rounded-xl border border-slate-300 bg-white/70 p-4">
            <p className="text-[12px] text-slate-500">Monto recibido</p>
            <p className="text-[28px] font-bold text-slate-900">{soles(monto)}</p>
            <p className="text-[11.5px] text-slate-600">SON: {montoEnLetras(monto)}</p>
          </div>

          {cuenta && !pago.anulado && (
            <dl className="mb-5 grid grid-cols-[1fr_auto] gap-y-1 text-[13px] text-slate-900">
              <dt className="text-slate-500">Presupuesto del tratamiento</dt><dd className="text-right">{soles(cuenta.presupuesto)}</dd>
              <dt className="text-slate-500">Pagado a la fecha de este recibo</dt><dd className="text-right">{soles(cuenta.acumulado)}</dd>
              <dt className="font-semibold">Saldo pendiente</dt><dd className="text-right font-semibold">{soles(Math.max(0, cuenta.presupuesto - cuenta.acumulado))}</dd>
            </dl>
          )}
          {pago.anulado && <p className="mb-5 text-[12.5px] font-semibold text-red-600">Pago anulado: {pago.motivo_anulacion}</p>}

          <div className="mt-10 flex items-end justify-between text-[12px] text-slate-600">
            <div>
              {config.mensaje_pie_recibo && <p className="mt-1">{config.mensaje_pie_recibo}</p>}
            </div>
            <div className="w-52 text-center">
              {firmaUrl && <img src={firmaUrl} alt="Firma" className="mx-auto mb-1 h-14 object-contain" />}
              <div className={`border-t border-slate-500 pt-1 ${firmaUrl ? "" : "mt-10"}`}>{config.firma_nombre ?? "Firma / sello"}</div>
            </div>
          </div>
        </PanelDocumento>
      </article>
    </div>
  );
}
