"use client";

import { Mail, MapPin, Pencil, Phone, Search, Trash2, TriangleAlert, Users } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde } from "@/components/Panel";
import { FilaVacia, Paginacion, TablaCard, TarjetaMovil, fila, tabla, tbody, td, th, thead, usePaginacion } from "@/components/ui/Tabla";
import { formatearFecha } from "@/lib/formato";
import type { DatosPersonales } from "./CamposPaciente";
import { EditarPaciente } from "./EditarPaciente";
import { eliminarPaciente, listarPacientes, type PacienteTarjeta } from "./actions";

const COLORES = [
  "bg-marca-100 text-marca-700", "bg-amber-50 text-amber-700", "bg-emerald-50 text-emerald-700", "bg-rose-50 text-rose-600", "bg-violet-50 text-violet-600",
];
const colorDe = (id: string) => COLORES[[...id].reduce((t, c) => t + c.charCodeAt(0), 0) % COLORES.length];
const iniciales = (p: PacienteTarjeta) => `${p.nombres[0] ?? ""}${p.apellido_paterno[0] ?? ""}`.toUpperCase();
const nombreLista = (p: PacienteTarjeta) => `${p.apellido_paterno} ${p.apellido_materno ?? ""}, ${p.nombres}`.replace(/\s+,/, ",");
const tieneAlergias = (a: string | null) => (a ?? "").split(/[,;\n]+/).some((x) => x.trim());

function Avatar({ p, grande = false }: { p: PacienteTarjeta; grande?: boolean }) {
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-full font-bold ${grande ? "h-11 w-11 text-[14px]" : "h-9 w-9 text-[12px]"} ${colorDe(p.id)}`}>
      {iniciales(p)}
    </span>
  );
}

function Alergias() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-red-400 px-1.5 py-0.5 text-[10px] font-semibold text-red-600">
      <TriangleAlert size={10} /> Alergias
    </span>
  );
}

function ModalEliminar({ p, onCerrar, onEliminado }: { p: PacienteTarjeta; onCerrar: () => void; onEliminado: () => void }) {
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();
  function confirmar() {
    setError(null);
    iniciar(async () => {
      const r = await eliminarPaciente(p.id);
      if (!r.ok) { setError(r.error ?? "No se pudo eliminar."); return; }
      onEliminado();
    });
  }
  return (
    <Modal titulo="Eliminar paciente" ancho="max-w-md" onCerrar={onCerrar}>
      <div className="space-y-4">
        <p className="text-[13px] text-slate-600">
          ¿Eliminar a <strong className="text-slate-900">{nombreLista(p)}</strong> (DNI {p.dni})? Se borrará su ficha y su anamnesis. Esta acción no se puede deshacer.
        </p>
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-500">
          Si ya tiene citas, tratamientos, odontogramas o pagos, no se podrá eliminar (la historia clínica se conserva): use «Desactivar» en su ficha.
        </p>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" disabled={pendiente} onClick={confirmar}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">
            <Trash2 size={15} /> {pendiente ? "Eliminando…" : "Eliminar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Pacientes en tabla (estilo clínico): pestañas Activos e Inactivos, búsqueda en el servidor (mín. 2 caracteres, 400 ms),
 * contacto, fecha de registro y último tratamiento culminado, y acciones por fila. En móvil pasa a tarjetas.
 */
export function ListaPacientes({ inicial, accion, puedeEliminar, terminoInicial = "" }: {
  inicial: PacienteTarjeta[]; accion: React.ReactNode; puedeEliminar: boolean; terminoInicial?: string;
}) {
  const [termino, setTermino] = useState(terminoInicial);
  const [filas, setFilas] = useState(inicial);
  const [pestana, setPestana] = useState<"activos" | "inactivos">("activos");
  const [error, setError] = useState<string | null>(null);
  const [buscando, iniciar] = useTransition();
  const [aEliminar, setAEliminar] = useState<PacienteTarjeta | null>(null);

  useEffect(() => {
    const q = termino.trim();
    if (q.length < 2) { setFilas(inicial); return; } // menos de 2 caracteres: no se consulta
    const t = setTimeout(() => {
      iniciar(async () => {
        try { setFilas(await listarPacientes(q)); setError(null); }
        catch { setError("No se pudo buscar. Intente de nuevo."); }
      });
    }, 400);
    return () => clearTimeout(t);
  }, [termino, inicial]);

  const activos = filas.filter((p) => p.activo);
  const inactivos = filas.filter((p) => !p.activo);
  const visiblesPestana = pestana === "activos" ? activos : inactivos;
  const { pagina, paginas, visibles, setPagina, total } = usePaginacion(visiblesPestana, 10);

  const alEditar = (id: string) => (d: DatosPersonales) =>
    setFilas((f) => f.map((x) => x.id === id
      ? { ...x, ...d, apellido_materno: d.apellido_materno || null, celular: d.celular || null, correo: d.correo || null, direccion: d.direccion || null }
      : x));
  const datosEdicion = (p: PacienteTarjeta): DatosPersonales => ({
    nombres: p.nombres, apellido_paterno: p.apellido_paterno, apellido_materno: p.apellido_materno ?? "", dni: p.dni,
    fecha_nacimiento: p.fecha_nacimiento, sexo: p.sexo, celular: p.celular ?? "", correo: p.correo ?? "", direccion: p.direccion ?? "",
  });
  const ultimo = (p: PacienteTarjeta) => (p.ultimo_tratamiento ? `${p.ultimo_tratamiento.nombre} · ${formatearFecha(p.ultimo_tratamiento.fecha)}` : "—");

  return (
    <div className="space-y-4">
      <div className="flex gap-6 border-b border-slate-200" role="tablist" aria-label="Estado del paciente">
        {([["activos", "Activos", activos.length], ["inactivos", "Inactivos", inactivos.length]] as const).map(([id, texto, n]) => (
          <button key={id} type="button" role="tab" aria-selected={pestana === id} onClick={() => setPestana(id)}
            className={`-mb-px border-b-2 px-1 pb-3 text-[13.5px] font-semibold ${pestana === id ? "border-marca-600 text-marca-700" : "border-transparent text-slate-400 hover:text-slate-700"}`}>
            {texto} <span className="ml-1 text-[12px] font-medium text-slate-400">{n}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-500"><Users size={17} /></span>
          <span>
            <b className="text-[18px] text-slate-900">{visiblesPestana.length}</b>{" "}
            <span className="text-[13px] text-slate-400">{visiblesPestana.length === 1 ? "paciente" : "pacientes"}</span>
          </span>
        </span>
        <div className="relative ml-auto w-full max-w-xs">
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={termino} onChange={(e) => setTermino(e.target.value)} placeholder="Buscar por DNI, nombres o apellidos…"
            aria-label="Buscar paciente" autoComplete="off"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-[13px] outline-none focus:border-marca-400 focus:bg-white focus:ring-2 focus:ring-marca-100" />
        </div>
        {accion}
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      <TablaCard cargando={buscando} pie={<Paginacion pagina={pagina} paginas={paginas} onCambiar={setPagina} total={total} />}
        movil={visibles.length === 0
          ? <p className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-[13px] text-slate-500">No se encontraron pacientes.</p>
          : visibles.map((p) => (
            <TarjetaMovil key={p.id} href={`/pacientes/${p.id}`} cabecera={`DNI ${p.dni}`} icono={<Avatar p={p} grande />}
              titulo={nombreLista(p)} subtitulo={p.celular ?? "Sin celular"}
              estado={tieneAlergias(p.alergias) ? <Alergias /> : undefined} />
          ))}>
        <table className={tabla} style={{ minWidth: 980 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Paciente</th>
              <th className={th}>Teléfono</th>
              <th className={th}>Correo</th>
              <th className={th}>Dirección</th>
              <th className={th}>Registrado</th>
              <th className={th}>Último tratamiento</th>
              <th className={`${th} text-right`}>Acciones</th>
            </tr>
          </thead>
          <tbody className={tbody}>
            {visibles.length === 0 && <FilaVacia columnas={7}>No se encontraron pacientes.</FilaVacia>}
            {visibles.map((p) => (
              <tr key={p.id} className={fila}>
                <td className={td}>
                  <Link href={`/pacientes/${p.id}`} className="flex items-center gap-3">
                    <Avatar p={p} />
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-semibold text-slate-900">{nombreLista(p)}</span>
                        {tieneAlergias(p.alergias) && <Alergias />}
                      </span>
                      <span className="block font-mono text-[11.5px] text-slate-400">DNI {p.dni}</span>
                    </span>
                  </Link>
                </td>
                <td className={`${td} whitespace-nowrap text-slate-600`}>
                  {p.celular ? <span className="inline-flex items-center gap-1.5"><Phone size={13} className="text-slate-400" />{p.celular}</span> : "—"}
                </td>
                <td className={`${td} text-slate-600`}>
                  {p.correo ? <span className="inline-flex items-center gap-1.5"><Mail size={13} className="shrink-0 text-slate-400" /><span className="max-w-[180px] truncate">{p.correo}</span></span> : "—"}
                </td>
                <td className={`${td} text-slate-600`}>
                  {p.direccion ? <span className="inline-flex items-center gap-1.5"><MapPin size={13} className="shrink-0 text-slate-400" /><span className="max-w-[180px] truncate">{p.direccion}</span></span> : "—"}
                </td>
                <td className={`${td} whitespace-nowrap text-slate-600`}>{formatearFecha(p.created_at)}</td>
                <td className={`${td} text-slate-600`}><span className="block max-w-[220px] truncate" title={ultimo(p)}>{ultimo(p)}</span></td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    <EditarPaciente id={p.id} inicial={datosEdicion(p)} onGuardado={alEditar(p.id)}
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-marca-50 hover:text-marca-600">
                      <Pencil size={16} />
                    </EditarPaciente>
                    {puedeEliminar && (
                      <button type="button" title="Eliminar" aria-label={`Eliminar a ${p.nombres}`} onClick={() => setAEliminar(p)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600">
                        <Trash2 size={16} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>

      {aEliminar && (
        <ModalEliminar p={aEliminar} onCerrar={() => setAEliminar(null)}
          onEliminado={() => { setFilas((f) => f.filter((x) => x.id !== aEliminar.id)); setAEliminar(null); }} />
      )}
    </div>
  );
}
