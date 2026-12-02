import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requerirPermiso, requerirRol } from "@/lib/auth";
import { Kpi, filaKpi } from "@/components/ui/Kpi";
import { soles } from "@/lib/dinero";
import { formatearFecha, nombreCompleto } from "@/lib/formato";
import { hora12 } from "@/lib/fechas";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { HistorialPagos, type PagoFila } from "./HistorialPagos";
import { PresupuestoPorTratamiento } from "./PresupuestoPorTratamiento";
import { listarMetodosPago } from "@/lib/metodos-pago";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { enlaceWhatsApp } from "../../citas/whatsapp";
import { MessageCircle } from "lucide-react";
import { RegistrarPago } from "./RegistrarPago";

/* eslint-disable @typescript-eslint/no-explicit-any */
export default async function DetallePagos({ params }: { params: Promise<{ pacienteId: string }> }) {
  const perfil = await requerirRol(...ROLES_OPERATIVOS);
  await requerirPermiso(perfil, "pagos");
  const { pacienteId } = await params;
  const supabase = await createClient();

  const { data: p } = await supabase.from("pacientes").select("id, dni, nombres, apellido_paterno, apellido_materno, celular").eq("id", pacienteId).maybeSingle();
  if (!p) notFound();

  const [{ data: saldos }, { data: pagosDb }, { data: citasDb }, { data: total }] = await Promise.all([
    supabase.from("v_saldo_plan").select("plan_id, episodio_id, estado, presupuesto, pagado, saldo").eq("paciente_id", pacienteId),
    supabase.from("pagos")
      .select("id, numero_recibo, fecha, monto, medio_pago, observacion, anulado, motivo_anulacion, plan_id, cita:citas ( fecha, hora_inicio, motivo )")
      .eq("paciente_id", pacienteId).order("numero_recibo", { ascending: false }),
    supabase.from("citas").select("id, fecha, hora_inicio, motivo").eq("paciente_id", pacienteId).order("fecha", { ascending: false }).limit(15),
    supabase.from("v_saldo_paciente").select("presupuesto, pagado, saldo").eq("paciente_id", pacienteId).maybeSingle(),
  ]);

  const planIds = (saldos ?? []).map((s) => s.plan_id).filter((x): x is string => x !== null);
  const { data: planes } = planIds.length
    ? await supabase.from("planes_tratamiento")
        .select("id, fecha, mensualidad, fase, plan_tratamiento_detalle ( id, procedimiento, pieza_fdi, costo, estado, created_at )").in("id", planIds)
    : { data: [] as any[] };

  const detalle = new Map((planes ?? []).map((pl: any) => [pl.id, pl]));
  const nombrePlan = (id: string | null) => {
    if (!id) return "Pago a cuenta";
    const pl: any = detalle.get(id);
    return pl ? `Tratamiento del ${formatearFecha(pl.fecha)}` : "Tratamiento";
  };

  const metodosTodos = await listarMetodosPago();
  const consultorio = (await obtenerConfiguracion()).nombre;
  const nombreMetodo = (c: string) => metodosTodos.find((m) => m.codigo === c)?.nombre ?? c;

  const pagos: PagoFila[] = (pagosDb ?? []).map((g: any) => ({
    id: g.id, numero_recibo: g.numero_recibo, fecha: g.fecha, monto: Number(g.monto), medio_pago: nombreMetodo(g.medio_pago),
    observacion: g.observacion, anulado: g.anulado, motivo_anulacion: g.motivo_anulacion,
    concepto: `${nombrePlan(g.plan_id)}${g.cita ? ` · cita ${formatearFecha(g.cita.fecha)} ${hora12(String(g.cita.hora_inicio).slice(0, 5))}` : ""}`,
  }));

  const opcionesPlan = (saldos ?? []).filter((s) => s.estado !== "cancelado")
    .map((s) => ({ plan_id: s.plan_id as string, etiqueta: nombrePlan(s.plan_id), saldo: Number(s.saldo) }));
  const opcionesCita = (citasDb ?? []).map((c) => ({ id: c.id as string, etiqueta: `${formatearFecha(c.fecha)} ${hora12(String(c.hora_inicio).slice(0, 5))} · ${c.motivo}` }));

  const presupuesto = Number(total?.presupuesto ?? 0), pagado = Number(total?.pagado ?? 0), saldo = Number(total?.saldo ?? 0);

  const deuda = Number(total?.saldo ?? 0);
  const avisoDeuda = deuda > 0
    ? enlaceWhatsApp((p as { celular?: string | null }).celular ?? null, `Hola ${p.nombres}, le recordamos que tiene un saldo pendiente de ${soles(deuda)} en ${consultorio}. Puede cancelarlo en su próxima visita o en el monto que le resulte cómodo. ¡Gracias!`)
    : null;

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-6">
      <nav aria-label="Ruta" className="flex items-center gap-1.5 text-[14px]">
        <Link href="/pagos" className="text-slate-500 hover:text-marca-700">Pagos</Link>
        <ChevronRight size={14} className="text-slate-300" aria-hidden />
        <strong className="font-bold text-slate-900">{p.nombres} {p.apellido_paterno}</strong>
      </nav>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[19px] font-bold text-slate-900">{nombreCompleto(p)}</h1>
          <p className="text-[12.5px] text-slate-500">DNI {p.dni} · <Link href={`/pacientes/${p.id}`} className="font-medium text-marca-700 hover:underline">Ver ficha</Link></p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {avisoDeuda && (
            <a href={avisoDeuda} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-50">
              <MessageCircle size={16} className="text-emerald-600" /> Avisar saldo
            </a>
          )}
        <RegistrarPago pacienteId={pacienteId} planes={opcionesPlan} citas={opcionesCita} metodos={metodosTodos.filter((m) => m.activo).map(({ codigo, nombre }) => ({ codigo, nombre }))} />
        </div>
      </div>

      <div className={filaKpi}>
        <Kpi etiqueta="Presupuesto total" valor={soles(presupuesto)} color="#016d94" />
        <Kpi etiqueta="Total pagado" valor={soles(pagado)} color="#27ae60" />
        <Kpi etiqueta="Saldo pendiente" valor={saldo > 0 ? soles(saldo) : "Al día"} color={saldo > 0 ? "#f39c12" : "#27ae60"} />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
      <PresupuestoPorTratamiento
        planes={(saldos ?? []).map((s) => ({ id: s.plan_id as string, etiqueta: nombrePlan(s.plan_id), presupuesto: Number(s.presupuesto ?? 0), pagado: Number(s.pagado ?? 0), saldo: Number(s.saldo ?? 0), mensualidad: (detalle.get(s.plan_id) as any)?.mensualidad ? Number((detalle.get(s.plan_id) as any).mensualidad) : null, fase: (detalle.get(s.plan_id) as any)?.fase }))}
        filas={(saldos ?? []).flatMap((s) => {
          const pl: any = detalle.get(s.plan_id);
          return [...(pl?.plan_tratamiento_detalle ?? [])].sort((x: any, y: any) => x.created_at.localeCompare(y.created_at))
            .map((d: any) => ({ id: d.id as string, plan: nombrePlan(s.plan_id), procedimiento: d.procedimiento as string, pieza: (d.pieza_fdi ?? null) as number | null, estado: d.estado as string, costo: Number(d.costo) }));
        })} />

        <HistorialPagos pacienteId={pacienteId} pagos={pagos} puedeAnular={perfil.rol !== "asistente"} />
      </div>
    </div>
  );
}
