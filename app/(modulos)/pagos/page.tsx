/* eslint-disable @typescript-eslint/no-explicit-any */
import Link from "next/link";
import { Kpi, filaKpi } from "@/components/ui/Kpi";
import { Pildora } from "@/components/ui/Tabla";
import { requerirPermiso, requerirRol } from "@/lib/auth";
import { soles } from "@/lib/dinero";
import { nombreMes } from "@/lib/fechas";
import { listarMetodosPago } from "@/lib/metodos-pago";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { listarSaldos } from "./actions";
import { GastosCaja, type GastoFila } from "./GastosCaja";
import { GraficoIngresosGastos, type MesResumen } from "./GraficoIngresosGastos";
import { ListaSaldos } from "./ListaSaldos";
import { PresupuestosTabla, type PresupuestoFila } from "./PresupuestosTabla";
import { SelectorFechaCaja } from "./SelectorFechaCaja";

type Vista = "pacientes" | "caja" | "presupuestos";
const PESTANAS: [Vista, string][] = [["pacientes", "Pacientes"], ["caja", "Caja"], ["presupuestos", "Presupuestos"]];

const limaHoy = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());

function Pestanas({ activa }: { activa: Vista }) {
  return (
    <div className="flex gap-6 border-b border-slate-200" role="tablist" aria-label="Secciones de pagos">
      {PESTANAS.map(([id, texto]) => (
        <Link key={id} href={id === "pacientes" ? "/pagos" : `/pagos?vista=${id}`} role="tab" aria-selected={activa === id}
          className={`-mb-px border-b-2 px-1 pb-3 text-[13.5px] font-semibold ${activa === id ? "border-marca-600 text-marca-700" : "border-transparent text-slate-400 hover:text-slate-700"}`}>
          {texto}
        </Link>
      ))}
    </div>
  );
}

export default async function PaginaPagos({ searchParams }: { searchParams: Promise<{ vista?: string; fecha?: string }> }) {
  const perfil = await requerirRol(...ROLES_OPERATIVOS);
  await requerirPermiso(perfil, "pagos");
  const { vista: v, fecha: f } = await searchParams;
  const vista: Vista = v === "caja" || v === "presupuestos" ? v : "pacientes";
  const esAdmin = perfil.rol === "administrador";

  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
      <Pestanas activa={vista} />
      {vista === "pacientes" && <VistaPacientes />}
      {vista === "caja" && <VistaCaja esAdmin={esAdmin} fecha={/^\d{4}-\d{2}-\d{2}$/.test(f ?? "") ? f! : limaHoy()} />}
      {vista === "presupuestos" && <VistaPresupuestos />}
    </div>
  );
}

async function VistaPacientes() {
  const inicial = await listarSaldos("", false).catch(() => []);
  const presupuesto = inicial.reduce((s, x) => s + x.presupuesto, 0);
  const pagado = inicial.reduce((s, x) => s + x.pagado, 0);
  const porCobrar = inicial.reduce((s, x) => s + Math.max(0, x.saldo), 0);
  const conSaldo = inicial.filter((x) => x.saldo > 0).length;
  return (
    <>
      <div className={filaKpi}>
        <Kpi etiqueta="Presupuesto total" valor={soles(presupuesto)} color="#016d94" nota={`${inicial.length} ${inicial.length === 1 ? "paciente listado" : "pacientes listados"}`} />
        <Kpi etiqueta="Total pagado" valor={soles(pagado)} color="#27ae60" />
        <Kpi etiqueta="Saldo por cobrar" valor={soles(porCobrar)} color="#f39c12" nota={`${conSaldo} ${conSaldo === 1 ? "paciente con saldo" : "pacientes con saldo"}`} />
      </div>
      <ListaSaldos inicial={inicial} />
    </>
  );
}

async function VistaPresupuestos() {
  const supabase = await createClient();
  const { data: planes } = await supabase
    .from("v_saldo_plan").select("plan_id, paciente_id, estado, presupuesto, pagado, saldo").neq("estado", "cancelado").limit(500);
  const ids = [...new Set((planes ?? []).map((p) => p.paciente_id as string))];
  const [{ data: pacs }, { data: fechas }] = ids.length === 0 ? [{ data: [] }, { data: [] }] : await Promise.all([
    supabase.from("pacientes").select("id, dni, nombres, apellido_paterno, apellido_materno").in("id", ids),
    supabase.from("planes_tratamiento").select("id, fecha").in("id", (planes ?? []).map((p) => p.plan_id as string)),
  ]);
  const porPaciente = new Map((pacs ?? []).map((p) => [p.id, p]));
  const porFecha = new Map((fechas ?? []).map((p) => [p.id, p.fecha as string]));
  const filas: PresupuestoFila[] = (planes ?? []).map((p: any) => {
    const pa: any = porPaciente.get(p.paciente_id);
    return {
      plan_id: p.plan_id, paciente_id: p.paciente_id, dni: pa?.dni ?? "—", fecha: porFecha.get(p.plan_id) ?? "", estado: p.estado,
      paciente: pa ? `${pa.apellido_paterno} ${pa.apellido_materno ?? ""}, ${pa.nombres}`.replace(/\s+,/, ",") : "—",
      presupuesto: Number(p.presupuesto), pagado: Number(p.pagado), saldo: Number(p.saldo),
    };
  }).sort((a, b) => b.fecha.localeCompare(a.fecha));
  const total = filas.reduce((s, x) => s + x.presupuesto, 0);
  const cobrado = filas.reduce((s, x) => s + x.pagado, 0);
  return (
    <>
      <div className={filaKpi}>
        <Kpi etiqueta="Presupuestado" valor={soles(total)} color="#016d94" nota={`${filas.length} ${filas.length === 1 ? "plan" : "planes"}`} />
        <Kpi etiqueta="Cobrado" valor={soles(cobrado)} color="#27ae60" nota={total > 0 ? `${Math.round((cobrado / total) * 100)} % del presupuesto` : undefined} />
        <Kpi etiqueta="Por cobrar" valor={soles(Math.max(0, total - cobrado))} color="#f39c12" />
      </div>
      <PresupuestosTabla filas={filas} />
    </>
  );
}

async function VistaCaja({ esAdmin, fecha }: { esAdmin: boolean; fecha: string }) {
  const supabase = await createClient();
  const hoy = limaHoy();
  const [anio, mes] = hoy.split("-").map(Number);
  // Últimos 6 meses (incluye el actual)
  const meses: MesResumen[] = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(anio, mes - 1 - (5 - i), 1));
    return { clave: d.toISOString().slice(0, 7), etiqueta: nombreMes(d.getUTCMonth()).slice(0, 3), ingresos: 0, gastos: 0 };
  });
  const desde = `${meses[0].clave}-01`;

  const [metodos, delDia, hist, gastosDia, gastosHist] = await Promise.all([
    listarMetodosPago(),
    supabase.from("pagos").select("id, numero_recibo, monto, medio_pago, anulado, paciente:pacientes ( nombres, apellido_paterno )").eq("fecha", fecha).order("numero_recibo"),
    supabase.from("pagos").select("fecha, monto").eq("anulado", false).gte("fecha", desde).limit(10000),
    esAdmin ? supabase.from("gastos").select("id, fecha, concepto, categoria, monto, medio_pago, anulado, motivo_anulacion").eq("fecha", fecha).order("created_at") : Promise.resolve({ data: [] as any[] }),
    esAdmin ? supabase.from("gastos").select("fecha, monto").eq("anulado", false).gte("fecha", desde).limit(10000) : Promise.resolve({ data: [] as any[] }),
  ]);
  const nombreMetodo = (c: string | null) => (c ? metodos.find((m) => m.codigo === c)?.nombre ?? c : null);

  const pagos = ((delDia.data ?? []) as any[]).filter((p) => !p.anulado);
  const ingresosDia = pagos.reduce((s, p) => s + Number(p.monto), 0);
  const gastos: GastoFila[] = ((gastosDia.data ?? []) as any[]).map((g) => ({
    id: g.id, fecha: g.fecha, concepto: g.concepto, categoria: g.categoria, monto: Number(g.monto), metodo: nombreMetodo(g.medio_pago), anulado: g.anulado, motivo: g.motivo_anulacion,
  }));
  const gastosDiaTotal = gastos.filter((g) => !g.anulado).reduce((s, g) => s + g.monto, 0);

  for (const p of (hist.data ?? []) as any[]) { const m = meses.find((x) => x.clave === String(p.fecha).slice(0, 7)); if (m) m.ingresos += Number(p.monto); }
  for (const g of (gastosHist.data ?? []) as any[]) { const m = meses.find((x) => x.clave === String(g.fecha).slice(0, 7)); if (m) m.gastos += Number(g.monto); }

  // Ingresos del día por método de pago
  const porMetodo = new Map<string, number>();
  for (const p of pagos) porMetodo.set(p.medio_pago, (porMetodo.get(p.medio_pago) ?? 0) + Number(p.monto));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-slate-500">{fecha === hoy ? "Caja de hoy" : "Caja del día seleccionado"}</p>
        <SelectorFechaCaja fecha={fecha} hoy={hoy} />
      </div>

      <div className={filaKpi}>
        <Kpi etiqueta="Ingresos del día" valor={soles(ingresosDia)} color="#27ae60" nota={`${pagos.length} ${pagos.length === 1 ? "pago" : "pagos"}`} />
        {esAdmin ? <Kpi etiqueta="Gastos del día" valor={soles(gastosDiaTotal)} color="#f39c12" /> : <Kpi etiqueta="Anulados" valor={String(((delDia.data ?? []) as any[]).filter((p) => p.anulado).length)} color="#94a3b8" />}
        {esAdmin ? <Kpi etiqueta="Saldo del día" valor={soles(ingresosDia - gastosDiaTotal)} color="#016d94" nota="Ingresos menos gastos" />
          : <Kpi etiqueta="Métodos usados" valor={String(porMetodo.size)} color="#016d94" />}
      </div>

      <section>
        <h3 className="mb-3 text-[15px] font-bold text-slate-900">Ingresos por método de pago</h3>
        {porMetodo.size === 0 ? (
          <p className="rounded-2xl border border-slate-200 px-6 py-8 text-center text-[13px] text-slate-500">No hay pagos registrados en esta fecha.</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[...porMetodo.entries()].map(([codigo, monto]) => (
              <div key={codigo} className="rounded-2xl border border-slate-200 p-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{nombreMetodo(codigo)}</p>
                <p className="text-[20px] font-bold text-slate-900">{soles(monto)}</p>
              </div>
            ))}
          </div>
        )}
      </section>

      <section>
        <h3 className="mb-3 text-[15px] font-bold text-slate-900">Pagos del día</h3>
        {((delDia.data ?? []) as any[]).length === 0 ? (
          <p className="rounded-2xl border border-slate-200 px-6 py-8 text-center text-[13px] text-slate-500">Sin pagos en esta fecha.</p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200">
            {((delDia.data ?? []) as any[]).map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13px]">
                <span className="min-w-0">
                  <span className="font-mono text-slate-400">{String(p.numero_recibo).padStart(6, "0")}</span>{" "}
                  <span className={p.anulado ? "text-slate-400 line-through" : "font-semibold text-slate-800"}>{p.paciente ? `${p.paciente.nombres} ${p.paciente.apellido_paterno}` : "—"}</span>
                  <span className="ml-2 text-slate-500">{nombreMetodo(p.medio_pago)}</span>
                </span>
                {p.anulado ? <Pildora tono="gris">Anulado</Pildora> : <span className="font-mono font-semibold">{soles(p.monto)}</span>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {esAdmin && (
        <>
          <GastosCaja gastos={gastos} fecha={fecha} metodos={metodos.filter((m) => m.activo).map(({ codigo, nombre }) => ({ codigo, nombre }))} />
          <section className="rounded-2xl border border-slate-200 p-4 sm:p-5"><GraficoIngresosGastos meses={meses} /></section>
        </>
      )}
    </div>
  );
}
