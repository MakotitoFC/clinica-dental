"use client";

import { UserRound } from "lucide-react";
import { Fragment, useEffect, useRef, useState, useTransition } from "react";
import { consultarAuditoria, type FilaAuditoria, type FiltrosAuditoria, type ResultadoAuditoria } from "./actions";
import { TABLAS_AUDITADAS, TAMANO_PAGINA_AUDITORIA } from "./constantes";
import { Select } from "@/components/ui/Select";
import { DatePicker } from "@/components/ui/DatePicker";
import { FilaVacia, IconoFila, Paginacion, Pildora, TablaCard, TarjetaMovil, accionFila, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";

const OPERACION = {
  INSERT: { texto: "Creó", clase: "bg-emerald-50 text-emerald-700" },
  UPDATE: { texto: "Modificó", clase: "bg-amber-50 text-amber-700" },
  DELETE: { texto: "Eliminó", clase: "bg-red-50 text-red-700" },
} as const;

const control =
  "rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[12.5px] text-slate-700 outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-100";

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString("es-PE", { timeZone: "America/Lima", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

function Detalle({ fila }: { fila: FilaAuditoria }) {
  if (fila.cambios.length === 0) return <p className="text-[12px] text-slate-500">Sin cambios en campos visibles.</p>;
  return (
    <table className="w-full text-left text-[12px]">
      <thead className="text-slate-500">
        <tr><th className="py-1 pr-3 font-semibold">Campo</th>
          {fila.operacion !== "INSERT" && <th className="py-1 pr-3 font-semibold">Antes</th>}
          {fila.operacion !== "DELETE" && <th className="py-1 font-semibold">{fila.operacion === "UPDATE" ? "Después" : "Valor"}</th>}
        </tr>
      </thead>
      <tbody>
        {fila.cambios.map((c) => (
          <tr key={c.campo} className="border-t border-slate-200 align-top">
            <td className="py-1 pr-3 font-mono text-slate-600">{c.campo}</td>
            {fila.operacion !== "INSERT" && <td className="max-w-[320px] break-words py-1 pr-3 text-red-700">{c.antes ?? "—"}</td>}
            {fila.operacion !== "DELETE" && <td className="max-w-[320px] break-words py-1 text-emerald-700">{c.despues ?? "—"}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function ConsultaAuditoria({ inicial }: { inicial: ResultadoAuditoria }) {
  const [datos, setDatos] = useState(inicial);
  const [filtros, setFiltros] = useState<FiltrosAuditoria>({ tabla: null, operacion: null, usuarioId: null, desde: null, hasta: null, pagina: 0 });
  const [abierta, setAbierta] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  const previos = useRef(filtros);

  useEffect(() => {
    if (previos.current === filtros) return; // carga inicial (y re-ejecución del modo estricto)
    previos.current = filtros;
    iniciar(async () => {
      try {
        const r = await consultarAuditoria(filtros);
        if (r.ok) { setDatos(r.datos); setError(null); setAbierta(null); } else setError(r.error);
      } catch {
        setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
      }
    });
  }, [filtros]);

  const cambiar = (parcial: Partial<FiltrosAuditoria>) => setFiltros((f) => ({ ...f, ...parcial, pagina: 0 }));
  const paginas = Math.max(1, Math.ceil(datos.total / TAMANO_PAGINA_AUDITORIA));
  const pagina = filtros.pagina ?? 0;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-3">
        <div className="w-52">
          <span className="text-[11.5px] font-semibold text-slate-600">Tabla</span>
          <Select compacto className="mt-1" value={filtros.tabla ?? ""} onChange={(v) => cambiar({ tabla: v || null })}
            opciones={[{ value: "", label: "Todas" }, ...Object.entries(TABLAS_AUDITADAS).map(([k, v]) => ({ value: k, label: v }))]} />
        </div>
        <div className="w-36">
          <span className="text-[11.5px] font-semibold text-slate-600">Operación</span>
          <Select compacto className="mt-1" value={filtros.operacion ?? ""} onChange={(v) => cambiar({ operacion: (v || null) as FiltrosAuditoria["operacion"] })}
            opciones={[{ value: "", label: "Todas" }, { value: "INSERT", label: "Creó" }, { value: "UPDATE", label: "Modificó" }, { value: "DELETE", label: "Eliminó" }]} />
        </div>
        <div className="w-52">
          <span className="text-[11.5px] font-semibold text-slate-600">Usuario</span>
          <Select compacto className="mt-1" value={filtros.usuarioId ?? ""} onChange={(v) => cambiar({ usuarioId: v || null })}
            opciones={[{ value: "", label: "Todos" }, ...datos.usuarios.map((u) => ({ value: u.id, label: u.nombre }))]} />
        </div>
        <div className="w-40">
          <span className="text-[11.5px] font-semibold text-slate-600">Desde</span>
          <DatePicker compacto limpiable className="mt-1" placeholder="Cualquiera" value={filtros.desde ?? ""} max={filtros.hasta ?? undefined} onChange={(v) => cambiar({ desde: v || null })} />
        </div>
        <div className="w-40">
          <span className="text-[11.5px] font-semibold text-slate-600">Hasta</span>
          <DatePicker compacto limpiable className="mt-1" placeholder="Cualquiera" value={filtros.hasta ?? ""} min={filtros.desde ?? undefined} onChange={(v) => cambiar({ hasta: v || null })} />
        </div>
        <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-[12.5px] font-semibold text-slate-600 hover:bg-slate-50"
          onClick={() => setFiltros({ tabla: null, operacion: null, usuarioId: null, desde: null, hasta: null, pagina: 0 })}>Limpiar</button>
        <p className="ml-auto text-[12px] text-slate-500">{datos.total.toLocaleString("es-PE")} registro{datos.total === 1 ? "" : "s"}</p>
      </div>

      {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}

      <TablaCard cargando={pendiente} pie={<Paginacion pagina={pagina + 1} paginas={paginas} total={datos.total} onCambiar={(n) => setFiltros((f) => ({ ...f, pagina: n - 1 }))} />}
        movil={datos.filas.length === 0
          ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No hay registros con estos filtros.</p>
          : datos.filas.map((f) => (
            <TarjetaMovil key={f.id} activa={abierta === f.id} onClick={() => setAbierta(abierta === f.id ? null : f.id)}
              cabecera={fechaHora(f.fecha)}
              icono={<IconoFila tono="gris"><UserRound size={16} /></IconoFila>}
              titulo={f.usuario}
              subtitulo={`${TABLAS_AUDITADAS[f.tabla] ?? f.tabla}${f.usuario_rol ? ` · ${f.usuario_rol}` : ""}`}
              estado={<Pildora tono={f.operacion === "INSERT" ? "verde" : f.operacion === "UPDATE" ? "ambar" : "rojo"}>{OPERACION[f.operacion].texto}</Pildora>}
              pie={abierta === f.id ? <div className="overflow-x-auto py-1"><Detalle fila={f} /></div> : undefined} />
          ))}>
        <table className={tabla} style={{ minWidth: 720 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Fecha (Lima)</th><th className={th}>Usuario</th><th className={`${th} text-center`}>Acción</th>
              <th className={th}>Tabla</th><th className={th}>Registro</th>
            </tr>
          </thead>
          <tbody className={tbody}>
            {datos.filas.length === 0 && <FilaVacia columnas={5}>No hay registros con estos filtros.</FilaVacia>}
            {datos.filas.map((f) => {
              const op = OPERACION[f.operacion];
              const abierto = abierta === f.id;
              return (
                <Fragment key={f.id}>
                  <tr className={`${fila} cursor-pointer`} onClick={() => setAbierta(abierto ? null : f.id)} aria-expanded={abierto}>
                    <td className={`${td} whitespace-nowrap font-mono text-[12px] text-slate-600`}>{fechaHora(f.fecha)}</td>
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <IconoFila tono="gris"><UserRound size={16} /></IconoFila>
                        <span><span className="block font-bold text-slate-800">{f.usuario}</span>{f.usuario_rol && <span className="block text-[11.5px] text-slate-400">{f.usuario_rol}</span>}</span>
                      </div>
                    </td>
                    <td className={`${td} text-center`}><Pildora tono={f.operacion === "INSERT" ? "verde" : f.operacion === "UPDATE" ? "ambar" : "rojo"}>{op.texto}</Pildora></td>
                    <td className={td}>{TABLAS_AUDITADAS[f.tabla] ?? f.tabla}</td>
                    <td className={`${td} font-mono text-[11.5px] text-slate-400`}>{f.registro_id?.slice(0, 8) ?? "—"}</td>
                  </tr>
                  {abierto && <tr className="bg-slate-50"><td colSpan={5} className="px-6 py-4"><Detalle fila={f} /></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </TablaCard>
    </div>
  );
}
