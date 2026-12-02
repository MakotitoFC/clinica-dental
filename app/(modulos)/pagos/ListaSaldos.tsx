"use client";

import { ChevronRight, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { FilaVacia, IconoFila, Paginacion, Pildora, TablaCard, TarjetaMovil, accionFila, fila, tabla, tbody, td, th, thead, usePaginacion } from "@/components/ui/Tabla";
import { Select } from "@/components/ui/Select";
import { soles } from "@/lib/dinero";
import { listarSaldos, type FilaSaldo } from "./actions";

export function ListaSaldos({ inicial }: { inicial: FilaSaldo[] }) {
  const [termino, setTermino] = useState("");
  const [filtro, setFiltro] = useState<"todos" | "pendiente" | "aldia">("todos");
  const soloPendientes = filtro === "pendiente";
  const [filas, setFilas] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(filas, 10);

  useEffect(() => {
    const q = termino.trim().length >= 2 ? termino.trim() : ""; // menos de 2 caracteres: no se busca por texto
    if (q === "" && filtro === "todos") { setFilas(inicial); return; }
    const t = setTimeout(() => {
      iniciar(async () => {
        try {
          const r = await listarSaldos(q, soloPendientes);
          setFilas(filtro === "aldia" ? r.filter((f) => f.saldo <= 0) : r);
          setError(null);
        }
        catch { setError("No se pudo cargar. Intente de nuevo."); }
      });
    }, 400);
    return () => clearTimeout(t);
  }, [termino, filtro, soloPendientes, inicial]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-[380px]">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={termino} onChange={(e) => setTermino(e.target.value)} placeholder="Buscar paciente por DNI o nombre…"
            aria-label="Buscar paciente" autoComplete="off"
            className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-[13px] outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100" />
        </div>
        <Select className="w-52" ariaLabel="Filtrar por saldo" value={filtro} onChange={(v) => setFiltro(v as typeof filtro)}
          opciones={[{ value: "todos", label: "Todos los saldos" }, { value: "pendiente", label: "Con saldo pendiente" }, { value: "aldia", label: "Al día" }]} />
      </div>
      {error && <p role="alert" className="text-[12.5px] text-red-600">{error}</p>}

      <TablaCard cargando={pendiente} pie={<Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />}
        movil={visibles.length === 0
          ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No hay registros de pagos para mostrar.</p>
          : visibles.map((f) => (
            <TarjetaMovil key={f.paciente_id} href={`/pagos/${f.paciente_id}`}
              cabecera={<>Presupuesto {soles(f.presupuesto)} · Pagado {soles(f.pagado)}</>}
              icono={<IconoFila><UserRound size={18} /></IconoFila>}
              titulo={f.nombre} subtitulo={`DNI ${f.dni}`}
              estado={<Pildora tono={f.saldo > 0 ? "ambar" : "verde"}>{f.saldo > 0 ? soles(f.saldo) : "Al día"}</Pildora>} />
          ))}>
        <table className={tabla} style={{ minWidth: 680 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Paciente</th>
              <th className={`${th} text-right`}>Presupuesto</th>
              <th className={`${th} text-right`}>Pagado</th>
              <th className={`${th} text-center`}>Saldo</th>
              <th className={th} aria-label="Ver pagos" />
            </tr>
          </thead>
          <tbody className={tbody}>
            {visibles.length === 0 && <FilaVacia columnas={5}>No hay registros de pagos para mostrar.</FilaVacia>}
            {visibles.map((f) => (
              <tr key={f.paciente_id} className={fila}>
                <td className={td}>
                  <Link href={`/pagos/${f.paciente_id}`} className="flex items-center gap-3">
                    <IconoFila><UserRound size={18} /></IconoFila>
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-slate-800">{f.nombre}</span>
                      <span className="block font-mono text-[12px] text-slate-500">DNI {f.dni}</span>
                    </span>
                  </Link>
                </td>
                <td className={`${td} text-right font-mono text-slate-700`}>{soles(f.presupuesto)}</td>
                <td className={`${td} text-right font-mono text-emerald-700`}>{soles(f.pagado)}</td>
                <td className={`${td} text-center`}>
                  <Pildora tono={f.saldo > 0 ? "ambar" : "verde"}>{f.saldo > 0 ? soles(f.saldo) : "Al día"}</Pildora>
                </td>
                <td className={td}>
                  <Link href={`/pagos/${f.paciente_id}`} aria-label={`Ver pagos de ${f.nombre}`} className={accionFila}><ChevronRight size={16} /></Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>
    </div>
  );
}
