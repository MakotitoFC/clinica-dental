/* eslint-disable @typescript-eslint/no-explicit-any */
import { CalendarCheck, CalendarPlus, ChevronRight, Users } from "lucide-react";
import Link from "next/link";
import { requerirRol } from "@/lib/auth";
import { hora12, nombreMes } from "@/lib/fechas";
import { nombreCompleto } from "@/lib/formato";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { FilaVacia, IconoFila, Pildora, TablaCard, TarjetaMovil, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";
import { COLOR_ESTADO, ESTADOS_CITA, ETIQUETA_ESTADO, type EstadoCita } from "../citas/tipos";

const TONO: Record<EstadoCita, "marca" | "verde" | "gris" | "rojo" | "ambar"> = {
  programada: "marca", confirmada: "verde", llego: "marca", atendida: "gris", cancelada: "rojo", reprogramada: "ambar", no_asistio: "ambar",
};

/** Fecha y hora en Lima (el servidor puede estar en UTC). */
function ahoraLima() {
  const ahora = new Date();
  const hoy = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Lima", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora); // AAAA-MM-DD
  const hora = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "America/Lima", hour: "2-digit", hour12: false }).format(ahora));
  return { hoy, hora };
}

export default async function Dashboard() {
  const perfil = await requerirRol(...ROLES_OPERATIVOS);
  const supabase = await createClient();
  const { hoy, hora } = ahoraLima();
  const [anio, mes] = hoy.split("-").map(Number);
  const inicioMes = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const siguiente = mes === 12 ? `${anio + 1}-01-01` : `${anio}-${String(mes + 1).padStart(2, "0")}-01`;

  // Pocas consultas, todas en paralelo y solo al abrir la página (sin polling)
  const [total, nuevos, citasMes, citasHoy] = await Promise.all([
    supabase.from("pacientes").select("id", { count: "exact", head: true }),
    supabase.from("pacientes").select("id", { count: "exact", head: true }).gte("created_at", `${inicioMes}T00:00:00-05:00`),
    supabase.from("citas").select("estado").gte("fecha", inicioMes).lt("fecha", siguiente),
    supabase.from("citas")
      .select("id, hora_inicio, motivo, estado, paciente:pacientes ( id, dni, nombres, apellido_paterno, apellido_materno ), odontologo:perfiles!citas_odontologo_id_fkey ( nombres, apellidos )")
      .eq("fecha", hoy).order("hora_inicio").limit(30),
  ]);

  const porEstado = Object.fromEntries(ESTADOS_CITA.map((e) => [e, 0])) as Record<EstadoCita, number>;
  for (const c of citasMes.data ?? []) porEstado[c.estado as EstadoCita]++;
  const totalMes = (citasMes.data ?? []).length;
  const hoyCitas = (citasHoy.data ?? []) as any[];
  const enEspera = hoyCitas.filter((c) => c.estado === "llego");

  const saludo = hora < 12 ? "Buenos días" : hora < 19 ? "Buenas tardes" : "Buenas noches";
  const nombre = perfil.rol === "odontologo" ? `Dr. ${perfil.nombres}` : perfil.nombres;

  // Dona: citas del mes por estado
  let acumulado = 0;
  const tramos = ESTADOS_CITA.filter((e) => porEstado[e] > 0).map((e) => {
    const ini = (acumulado / totalMes) * 100;
    acumulado += porEstado[e];
    return `${COLOR_ESTADO[e].solido} ${ini}% ${(acumulado / totalMes) * 100}%`;
  });
  const dona = totalMes > 0 ? `conic-gradient(${tramos.join(", ")})` : "conic-gradient(#e2e8f0 0 100%)";

  const tarjeta = "rounded-2xl border border-slate-200 bg-white p-5";
  return (
    <div className="mx-auto max-w-[1400px] space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-slate-900">{saludo}, <span className="text-marca-700">{nombre}</span>!</h1>
          <p className="mt-0.5 flex items-center gap-1.5 text-[13px] text-marca-600">
            <CalendarCheck size={15} /> Revise su agenda de <strong className="capitalize">{nombreMes(mes - 1)}</strong>.
          </p>
        </div>
        <Link href="/citas" className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-marca-600 px-4 text-[13px] font-semibold text-white hover:bg-marca-700">
          <CalendarPlus size={16} /> Agendar
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_minmax(0,1.2fr)]">
        <section className={tarjeta}>
          <div className="flex items-center justify-between text-[12.5px] font-semibold text-slate-600">Pacientes <Users size={16} className="text-marca-600" /></div>
          <p className="mt-3 text-center text-[40px] font-bold leading-none text-slate-900">{total.count ?? 0}</p>
          <p className="mt-1 text-center text-[11.5px] text-slate-500">Total registrados</p>
          <p className="mt-4 border-t border-slate-100 pt-3 text-[12px] text-slate-500">
            <span className="font-semibold text-emerald-600">+{nuevos.count ?? 0}</span> nuevos este mes
          </p>
        </section>

        <section className={tarjeta}>
          <p className="text-[12.5px] font-semibold text-slate-600">Citas del mes</p>
          <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(["programada", "confirmada", "atendida", "cancelada"] as const).map((e) => (
              <div key={e} className="flex items-center gap-2.5">
                <span className="h-9 w-1.5 rounded-full" style={{ background: COLOR_ESTADO[e].solido }} />
                <div>
                  <p className="text-[26px] font-bold leading-none text-slate-900">{porEstado[e]}</p>
                  <p className="mt-1 text-[11.5px] text-slate-500">{ETIQUETA_ESTADO[e]}{porEstado[e] === 1 ? "" : "s"}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={`${tarjeta} flex items-center justify-between gap-4`}>
          <div>
            <p className="text-[12.5px] font-semibold text-slate-600">Citas por estado</p>
            <ul className="mt-3 grid grid-cols-2 gap-x-5 gap-y-1.5 text-[12px] text-slate-600">
              {ESTADOS_CITA.filter((e) => porEstado[e] > 0).map((e) => (
                <li key={e} className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full" style={{ background: COLOR_ESTADO[e].solido }} />
                  <strong className="text-slate-800">{porEstado[e]}</strong> {ETIQUETA_ESTADO[e]}
                </li>
              ))}
              {totalMes === 0 && <li className="col-span-2 text-slate-400">Sin citas este mes</li>}
            </ul>
          </div>
          <div className="relative h-[92px] w-[92px] shrink-0 rounded-full" style={{ background: dona }}>
            <div className="absolute inset-[13px] flex items-center justify-center rounded-full bg-white text-[20px] font-bold text-slate-900">{totalMes}</div>
          </div>
        </section>
      </div>

      {enEspera.length > 0 && (
        <section aria-label="Pacientes en espera">
          <h2 className="mb-3 flex items-center gap-2 text-[16px] font-bold text-slate-900">
            En espera <span className="rounded-full bg-sky-100 px-2 py-0.5 text-[11.5px] font-semibold text-sky-700">{enEspera.length}</span>
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {enEspera.map((c) => (
              <li key={c.id}>
                <Link href={`/pacientes/${c.paciente.id}`} className="flex items-center gap-3 rounded-2xl border border-sky-200 bg-sky-50/40 px-4 py-3 transition-colors hover:bg-sky-50">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-sky-100 text-[12px] font-bold text-sky-700">
                    {`${c.paciente.nombres[0] ?? ""}${c.paciente.apellido_paterno[0] ?? ""}`.toUpperCase()}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[13.5px] font-bold text-slate-900">{nombreCompleto(c.paciente)}</span>
                    <span className="block truncate text-[12px] text-slate-500">{hora12(String(c.hora_inicio).slice(0, 5))} · {c.motivo}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-[16px] font-bold text-slate-900">
            Citas de hoy <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11.5px] font-semibold text-slate-600">{hoyCitas.length}</span>
          </h2>
          <Link href="/citas" className="text-[12.5px] font-semibold text-marca-700 hover:underline">Ver calendario</Link>
        </div>
        <TablaCard movil={
          hoyCitas.length === 0
            ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No hay citas programadas para hoy.</p>
            : hoyCitas.map((c) => (
              <TarjetaMovil key={c.id} href={`/pacientes/${c.paciente.id}`}
                cabecera={hora12(String(c.hora_inicio).slice(0, 5))}
                icono={<IconoFila>{`${c.paciente.nombres[0] ?? ""}${c.paciente.apellido_paterno[0] ?? ""}`.toUpperCase()}</IconoFila>}
                titulo={nombreCompleto(c.paciente)} subtitulo={c.motivo}
                estado={<Pildora tono={TONO[c.estado as EstadoCita]}>{ETIQUETA_ESTADO[c.estado as EstadoCita]}</Pildora>} />
            ))
        }>
          <table className={tabla} style={{ minWidth: 680 }}>
            <thead className={thead}>
              <tr><th className={th}>Paciente</th><th className={th}>Motivo</th><th className={th}>Hora</th><th className={th}>Odontólogo</th><th className={`${th} text-center`}>Estado</th><th className={th} aria-label="Abrir" /></tr>
            </thead>
            <tbody className={tbody}>
              {hoyCitas.length === 0 && <FilaVacia columnas={6}>No hay citas programadas para hoy.</FilaVacia>}
              {hoyCitas.map((c) => (
                <tr key={c.id} className={fila}>
                  <td className={td}>
                    <Link href={`/pacientes/${c.paciente.id}`} className="flex items-center gap-3">
                      <IconoFila>{`${c.paciente.nombres[0] ?? ""}${c.paciente.apellido_paterno[0] ?? ""}`.toUpperCase()}</IconoFila>
                      <span className="min-w-0">
                        <span className="block truncate font-bold text-slate-800">{nombreCompleto(c.paciente)}</span>
                        <span className="block font-mono text-[12px] text-marca-600">DNI {c.paciente.dni}</span>
                      </span>
                    </Link>
                  </td>
                  <td className={`${td} text-slate-700`}>{c.motivo}</td>
                  <td className={`${td} font-mono text-slate-700`}>{hora12(String(c.hora_inicio).slice(0, 5))}</td>
                  <td className={`${td} text-slate-600`}>{c.odontologo ? `${c.odontologo.nombres} ${c.odontologo.apellidos}` : "—"}</td>
                  <td className={`${td} text-center`}><Pildora tono={TONO[c.estado as EstadoCita]}>{ETIQUETA_ESTADO[c.estado as EstadoCita]}</Pildora></td>
                  <td className={td}><Link href={`/pacientes/${c.paciente.id}`} aria-label="Abrir ficha" className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"><ChevronRight size={16} /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </TablaCard>
      </section>
    </div>
  );
}
