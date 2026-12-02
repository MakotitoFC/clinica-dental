"use client";

import { IconoDiente } from "@/components/ui/IconoDiente";
import { ChevronRight, Search, UserRound } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { FilaVacia, IconoFila, Paginacion, Pildora, TablaCard, TarjetaMovil, accionFila, fila, tabla, tbody, td, th, thead, usePaginacion } from "@/components/ui/Tabla";
import { buscarPacientes, type FilaPaciente } from "./actions";

export function BuscadorPacientes({ inicial, sufijoEnlace = "" }: { inicial: FilaPaciente[]; sufijoEnlace?: string }) {
  const [termino, setTermino] = useState("");
  const [filas, setFilas] = useState(inicial);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(filas, 10);

  useEffect(() => {
    const q = termino.trim();
    if (q.length < 2) {
      setFilas(inicial); // menos de 2 caracteres: no se consulta
      return;
    }
    const t = setTimeout(() => {
      iniciar(async () => {
        try {
          setFilas(await buscarPacientes(q));
          setError(null);
        } catch {
          setError("No se pudo buscar. Intente de nuevo.");
        }
      });
    }, 400);
    return () => clearTimeout(t);
  }, [termino, inicial]);

  return (
    <div className="space-y-3">
      <div className="relative w-full max-w-[400px]">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          value={termino}
          onChange={(e) => setTermino(e.target.value)}
          placeholder="Buscar por DNI, nombres o apellidos…"
          aria-label="Buscar paciente"
          autoComplete="off"
          className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-[13px] outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100"
        />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <TablaCard cargando={pendiente} pie={<Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />}
        movil={visibles.length === 0
          ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No se encontraron pacientes.</p>
          : visibles.map((p) => (
            <TarjetaMovil key={p.id} href={`/pacientes/${p.id}${sufijoEnlace}`}
              cabecera={`DNI ${p.dni}`}
              icono={<IconoFila><UserRound size={18} /></IconoFila>}
              titulo={`${p.apellido_paterno} ${p.apellido_materno ?? ""}, ${p.nombres}`.replace(/\s+,/, ",")}
              subtitulo={p.celular ? `Cel. ${p.celular}` : "Sin celular"}
              estado={<Pildora tono={p.activo ? "verde" : "gris"}>{p.activo ? "Activo" : "Inactivo"}</Pildora>} />
          ))}>
        <table className={tabla} style={{ minWidth: 640 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Paciente</th>
              <th className={th}>Celular</th>
              <th className={`${th} text-center`}>Estado</th>
              <th className={`${th} text-right`}>Odontograma</th>
              <th className={th} aria-label="Abrir ficha" />
            </tr>
          </thead>
          <tbody className={tbody}>
            {visibles.length === 0 && <FilaVacia columnas={5}>No se encontraron pacientes.</FilaVacia>}
            {visibles.map((p) => (
              <tr key={p.id} className={fila}>
                <td className={td}>
                  <Link href={`/pacientes/${p.id}${sufijoEnlace}`} className="flex items-center gap-3">
                    <IconoFila><UserRound size={18} /></IconoFila>
                    <span className="min-w-0">
                      <span className="block truncate font-bold text-slate-800">{p.apellido_paterno} {p.apellido_materno}, {p.nombres}</span>
                      <span className="block font-mono text-[12px] text-slate-500">DNI {p.dni}</span>
                    </span>
                  </Link>
                </td>
                <td className={`${td} text-slate-600`}>{p.celular ?? "—"}</td>
                <td className={`${td} text-center`}><Pildora tono={p.activo ? "verde" : "gris"}>{p.activo ? "Activo" : "Inactivo"}</Pildora></td>
                <td className={`${td} text-right`}>
                  <Link href={`/pacientes/${p.id}?tab=odontograma`} title="Ver odontograma" aria-label={`Ver odontograma de ${p.nombres}`}
                    className="ml-auto inline-flex h-8 w-8 items-center justify-center rounded-lg text-marca-700 transition-colors hover:bg-marca-50">
                    <IconoDiente size={18} />
                  </Link>
                </td>
                <td className={td}>
                  <Link href={`/pacientes/${p.id}${sufijoEnlace}`} aria-label={`Abrir ficha de ${p.nombres}`} className={accionFila}><ChevronRight size={16} /></Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>
    </div>
  );
}
