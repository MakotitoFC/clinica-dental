"use client";

import Link from "next/link";
import { ChevronRight, UserRound } from "lucide-react";
import { FilaVacia, IconoFila, Paginacion, Pildora, TablaCard, TarjetaMovil, accionFila, fila, tabla, tbody, td, th, thead, usePaginacion } from "@/components/ui/Tabla";
import { soles } from "@/lib/dinero";
import { formatearFecha } from "@/lib/formato";

export interface PresupuestoFila {
  plan_id: string; paciente_id: string; paciente: string; dni: string; fecha: string; estado: string;
  presupuesto: number; pagado: number; saldo: number;
}

const ESTADO: Record<string, [string, "marca" | "verde" | "gris" | "rojo" | "ambar"]> = {
  propuesto: ["Propuesto", "gris"], aprobado: ["Aprobado", "marca"], en_curso: ["En curso", "ambar"], culminado: ["Culminado", "verde"], cancelado: ["Cancelado", "rojo"],
};

/** Presupuestos (planes de tratamiento con su costo): cuánto se presupuestó, cuánto se cobró y el saldo. */
export function PresupuestosTabla({ filas }: { filas: PresupuestoFila[] }) {
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(filas, 10);
  const estado = (e: string) => ESTADO[e] ?? [e, "gris" as const];
  return (
    <TablaCard pie={<Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />}
      movil={visibles.length === 0
        ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No hay presupuestos registrados.</p>
        : visibles.map((f) => (
          <TarjetaMovil key={f.plan_id} href={`/pagos/${f.paciente_id}`} cabecera={`${formatearFecha(f.fecha)} · Presupuesto ${soles(f.presupuesto)}`}
            icono={<IconoFila><UserRound size={18} /></IconoFila>} titulo={f.paciente} subtitulo={`Pagado ${soles(f.pagado)}`}
            estado={<Pildora tono={f.saldo > 0 ? "ambar" : "verde"}>{f.saldo > 0 ? soles(f.saldo) : "Al día"}</Pildora>} />
        ))}>
      <table className={tabla} style={{ minWidth: 760 }}>
        <thead className={thead}>
          <tr>
            <th className={th}>Paciente</th><th className={th}>Fecha</th><th className={`${th} text-center`}>Plan</th>
            <th className={`${th} text-right`}>Presupuesto</th><th className={`${th} text-right`}>Pagado</th><th className={`${th} text-center`}>Saldo</th><th className={th} aria-label="Abrir" />
          </tr>
        </thead>
        <tbody className={tbody}>
          {visibles.length === 0 && <FilaVacia columnas={7}>No hay presupuestos registrados.</FilaVacia>}
          {visibles.map((f) => {
            const [texto, tono] = estado(f.estado);
            return (
              <tr key={f.plan_id} className={fila}>
                <td className={td}>
                  <Link href={`/pagos/${f.paciente_id}`} className="flex items-center gap-3">
                    <IconoFila><UserRound size={18} /></IconoFila>
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-slate-800">{f.paciente}</span>
                      <span className="block font-mono text-[12px] text-slate-500">DNI {f.dni}</span>
                    </span>
                  </Link>
                </td>
                <td className={`${td} whitespace-nowrap text-slate-600`}>{formatearFecha(f.fecha)}</td>
                <td className={`${td} text-center`}><Pildora tono={tono}>{texto}</Pildora></td>
                <td className={`${td} text-right font-mono text-slate-700`}>{soles(f.presupuesto)}</td>
                <td className={`${td} text-right font-mono text-emerald-700`}>{soles(f.pagado)}</td>
                <td className={`${td} text-center`}><Pildora tono={f.saldo > 0 ? "ambar" : "verde"}>{f.saldo > 0 ? soles(f.saldo) : "Al día"}</Pildora></td>
                <td className={td}><Link href={`/pagos/${f.paciente_id}`} aria-label={`Ver pagos de ${f.paciente}`} className={accionFila}><ChevronRight size={16} /></Link></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </TablaCard>
  );
}
