"use client";

import { Pencil, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { FilaVacia, Pildora, TablaCard, accionFila, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";
import { soles } from "@/lib/dinero";
import { IconoTipo, SelectorIcono } from "@/components/ui/IconosTipo";
import { SelectorColor } from "@/components/ui/SelectorColor";
import { eliminarMetodoPago, eliminarTipoCita, eliminarTratamiento, guardarMetodoPago, guardarTipoCita, guardarTratamiento } from "./actions";

export interface MetodoFila { codigo: string; nombre: string; activo: boolean }
export interface TratamientoFila { id: string; nombre: string; precio: number; duracion_min: number | null; color: string; activo: boolean }
export interface TipoCitaFila { codigo: string; nombre: string; cobra: boolean; color: string; icono: string; activo: boolean }

function useEnvio() {
  const router = useRouter();
  const [pendiente, iniciar] = useTransition();
  const [error, setError] = useState<string | null>(null);
  function enviar(fn: () => Promise<{ ok: boolean; error?: string }>, alTerminar: () => void) {
    setError(null);
    iniciar(async () => {
      try {
        const r = await fn();
        if (!r.ok) { setError(r.error ?? "No se pudo guardar."); return; }
        router.refresh();
        alTerminar();
      } catch { setError("Su sesión expiró o no tiene permiso."); }
    });
  }
  return { pendiente, error, enviar };
}

const Encabezado = ({ titulo, descripcion, accion }: { titulo: string; descripcion: string; accion?: React.ReactNode }) => (
  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
    <div>
      <h2 className="text-[15px] font-bold text-slate-900">{titulo}</h2>
      <p className="text-[12px] text-slate-500">{descripcion}</p>
    </div>
    {accion}
  </div>
);

/* ---------------------------------------------------------------- Métodos de pago */
function ModalMetodo({ m, onCerrar }: { m: MetodoFila | null; onCerrar: () => void }) {
  const { pendiente, error, enviar } = useEnvio();
  const [nombre, setNombre] = useState(m?.nombre ?? "");
  const [activo, setActivo] = useState(m?.activo ?? true);
  return (
    <Modal titulo={m ? "Editar método de pago" : "Nuevo método de pago"} ancho="max-w-md" onCerrar={onCerrar}>
      <div className="space-y-4">
        <label className={etiqueta}>Nombre
          <input className={campo} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Yape, Plin, Tarjeta…" />
        </label>
        <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#016d94]" />
          Disponible al registrar pagos
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente || !nombre.trim()}
            onClick={() => enviar(() => guardarMetodoPago({ codigo: m?.codigo ?? null, nombre, activo }), onCerrar)}>
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function MetodosPagoSeccion({ metodos, puedeEditar }: { metodos: MetodoFila[]; puedeEditar: boolean }) {
  const [editando, setEditando] = useState<MetodoFila | null | "nuevo">(null);
  const [aEliminar, setAEliminar] = useState<MetodoFila | null>(null);
  const { pendiente, error, enviar } = useEnvio();
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <Encabezado titulo="Métodos de pago" descripcion="Los que se ofrecen al registrar un pago. Un método ya usado no se borra: se desactiva."
        accion={puedeEditar ? <button className={botonPrimario} onClick={() => setEditando("nuevo")}><Plus size={16} /> Agregar método</button> : undefined} />
      <TablaCard>
        <table className={tabla}>
          <thead className={thead}><tr><th className={th}>Nombre</th><th className={`${th} text-center`}>Estado</th>{puedeEditar && <th className={`${th} text-right`}>Acciones</th>}</tr></thead>
          <tbody className={tbody}>
            {metodos.length === 0 && <FilaVacia columnas={3}>No hay métodos de pago.</FilaVacia>}
            {metodos.map((m) => (
              <tr key={m.codigo} className={fila}>
                <td className={`${td} font-semibold text-slate-800`}>{m.nombre}</td>
                <td className={`${td} text-center`}><Pildora tono={m.activo ? "verde" : "gris"}>{m.activo ? "Activo" : "Inactivo"}</Pildora></td>
                {puedeEditar && (
                  <td className={td}><div className="flex justify-end gap-1">
                    <button aria-label={`Editar ${m.nombre}`} className={accionFila} onClick={() => setEditando(m)}><Pencil size={16} /></button>
                    <button aria-label={`Eliminar ${m.nombre}`} className={`${accionFila} hover:!bg-red-50 hover:!text-red-600`} onClick={() => setAEliminar(m)}><Trash2 size={16} /></button>
                  </div></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>
      {editando && <ModalMetodo m={editando === "nuevo" ? null : editando} onCerrar={() => setEditando(null)} />}
      {aEliminar && (
        <ModalConfirmar titulo="Eliminar método de pago" texto={`¿Quitar «${aEliminar.nombre}»? Si ya se usó en pagos, no se podrá eliminar: desactívelo.`} error={error} pendiente={pendiente}
          onCancelar={() => setAEliminar(null)} onConfirmar={() => enviar(() => eliminarMetodoPago(aEliminar.codigo), () => setAEliminar(null))} />
      )}
    </section>
  );
}

/* ---------------------------------------------------------------- Catálogo de tratamientos */
function ModalTratamiento({ t, onCerrar }: { t: TratamientoFila | null; onCerrar: () => void }) {
  const { pendiente, error, enviar } = useEnvio();
  const [nombre, setNombre] = useState(t?.nombre ?? "");
  const [precio, setPrecio] = useState(t ? String(t.precio) : "");
  const [duracion, setDuracion] = useState(t?.duracion_min ? String(t.duracion_min) : "");
  const [color, setColor] = useState(t?.color ?? "#016d94");
  const [activo, setActivo] = useState(t?.activo ?? true);
  return (
    <Modal titulo={t ? "Editar tratamiento" : "Nuevo tratamiento"} ancho="max-w-md" onCerrar={onCerrar}>
      <div className="space-y-4">
        <label className={etiqueta}>Nombre
          <input className={campo} value={nombre} maxLength={120} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Resina compuesta" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiqueta}>Precio de referencia (S/)
            <input className={campo} inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} placeholder="0.00" />
          </label>
          <label className={etiqueta}>Duración estimada (min)
            <input className={campo} inputMode="numeric" value={duracion} onChange={(e) => setDuracion(e.target.value.replace(/\D/g, ""))} placeholder="Opcional" />
          </label>
        </div>
        <div><span className={etiqueta}>Color</span><SelectorColor valor={color} onChange={setColor} /></div>
        <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#016d94]" />
          Disponible al armar un plan
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente || !nombre.trim() || !precio.trim()}
            onClick={() => enviar(() => guardarTratamiento({ id: t?.id ?? null, nombre, precio: Number(precio.replace(",", ".")), duracion_min: duracion ? Number(duracion) : null, color, activo }), onCerrar)}>
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function TratamientosSeccion({ tratamientos, puedeEditar }: { tratamientos: TratamientoFila[]; puedeEditar: boolean }) {
  const [editando, setEditando] = useState<TratamientoFila | null | "nuevo">(null);
  const [aEliminar, setAEliminar] = useState<TratamientoFila | null>(null);
  const { pendiente, error, enviar } = useEnvio();
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <Encabezado titulo="Catálogo de tratamientos" descripcion="Nombre y precio de referencia; se eligen al agregar procedimientos al plan (el costo se puede ajustar)."
        accion={puedeEditar ? <button className={botonPrimario} onClick={() => setEditando("nuevo")}><Plus size={16} /> Agregar tratamiento</button> : undefined} />
      <TablaCard>
        <table className={tabla} style={{ minWidth: 520 }}>
          <thead className={thead}>
            <tr><th className={th}>Tratamiento</th><th className={`${th} text-right`}>Precio</th><th className={th}>Duración</th><th className={`${th} text-center`}>Estado</th>{puedeEditar && <th className={`${th} text-right`}>Acciones</th>}</tr>
          </thead>
          <tbody className={tbody}>
            {tratamientos.length === 0 && <FilaVacia columnas={5}>Aún no hay tratamientos en el catálogo.</FilaVacia>}
            {tratamientos.map((t) => (
              <tr key={t.id} className={fila}>
                <td className={`${td} font-semibold text-slate-800`}><span className="inline-flex items-center gap-2"><i className="h-3 w-3 rounded-full" style={{ background: t.color }} />{t.nombre}</span></td>
                <td className={`${td} text-right font-mono`}>{soles(t.precio)}</td>
                <td className={`${td} text-slate-600`}>{t.duracion_min ? `${t.duracion_min} min` : "—"}</td>
                <td className={`${td} text-center`}><Pildora tono={t.activo ? "verde" : "gris"}>{t.activo ? "Activo" : "Inactivo"}</Pildora></td>
                {puedeEditar && (
                  <td className={td}>
                    <div className="flex justify-end gap-1">
                      <button aria-label={`Editar ${t.nombre}`} className={accionFila} onClick={() => setEditando(t)}><Pencil size={16} /></button>
                      <button aria-label={`Eliminar ${t.nombre}`} className={`${accionFila} hover:!bg-red-50 hover:!text-red-600`} onClick={() => setAEliminar(t)}><Trash2 size={16} /></button>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>
      {editando && <ModalTratamiento t={editando === "nuevo" ? null : editando} onCerrar={() => setEditando(null)} />}
      {aEliminar && (
        <Modal titulo="Eliminar tratamiento" ancho="max-w-md" onCerrar={() => setAEliminar(null)}>
          <div className="space-y-4">
            <p className="text-[13px] text-slate-600">¿Quitar <strong className="text-slate-900">{aEliminar.nombre}</strong> del catálogo? Los planes ya creados no se modifican.</p>
            {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
            <div className="flex justify-end gap-2">
              <button className={botonBorde} onClick={() => setAEliminar(null)}>Cancelar</button>
              <button disabled={pendiente} onClick={() => enviar(() => eliminarTratamiento(aEliminar.id), () => setAEliminar(null))}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"><Trash2 size={15} /> Eliminar</button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}


function ModalConfirmar({ titulo, texto, error, pendiente, onCancelar, onConfirmar }: {
  titulo: string; texto: string; error: string | null; pendiente: boolean; onCancelar: () => void; onConfirmar: () => void;
}) {
  return (
    <Modal titulo={titulo} ancho="max-w-md" onCerrar={onCancelar}>
      <div className="space-y-4">
        <p className="text-[13px] text-slate-600">{texto}</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button className={botonBorde} onClick={onCancelar}>Cancelar</button>
          <button disabled={pendiente} onClick={onConfirmar}
            className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50"><Trash2 size={15} /> Eliminar</button>
        </div>
      </div>
    </Modal>
  );
}

/* ---------------------------------------------------------------- Tipos de cita */
function ModalTipoCita({ t, onCerrar }: { t: TipoCitaFila | null; onCerrar: () => void }) {
  const { pendiente, error, enviar } = useEnvio();
  const [nombre, setNombre] = useState(t?.nombre ?? "");
  const [cobra, setCobra] = useState(t?.cobra ?? true);
  const [color, setColor] = useState(t?.color ?? "#016d94");
  const [icono, setIcono] = useState(t?.icono ?? "diente");
  const [activo, setActivo] = useState(t?.activo ?? true);
  return (
    <Modal titulo={t ? "Editar tipo de cita" : "Nuevo tipo de cita"} ancho="max-w-md" onCerrar={onCerrar}>
      <div className="space-y-4">
        <label className={etiqueta}>Nombre
          <input className={campo} value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} placeholder="Ej. Primera consulta, Control, Urgencia…" />
        </label>
        <div><span className={etiqueta}>Ícono</span><SelectorIcono valor={icono} onChange={setIcono} color={color} /></div>
        <div><span className={etiqueta}>Color en el calendario</span><SelectorColor valor={color} onChange={setColor} /></div>
        <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
          <input type="checkbox" checked={cobra} onChange={(e) => setCobra(e.target.checked)} className="h-4 w-4 accent-[#016d94]" />
          Se espera un cobro en esta cita
        </label>
        <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
          <input type="checkbox" checked={activo} onChange={(e) => setActivo(e.target.checked)} className="h-4 w-4 accent-[#016d94]" />
          Disponible al agendar
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <button type="button" className={botonBorde} onClick={onCerrar}>Cancelar</button>
          <button type="button" className={botonPrimario} disabled={pendiente || !nombre.trim()}
            onClick={() => enviar(() => guardarTipoCita({ codigo: t?.codigo ?? null, nombre, cobra, color, icono, activo }), onCerrar)}>
            {pendiente ? "Guardando…" : "Guardar"}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export function TiposCitaSeccion({ tipos, puedeEditar }: { tipos: TipoCitaFila[]; puedeEditar: boolean }) {
  const [editando, setEditando] = useState<TipoCitaFila | null | "nuevo">(null);
  const [aEliminar, setAEliminar] = useState<TipoCitaFila | null>(null);
  const { pendiente, error, enviar } = useEnvio();
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <Encabezado titulo="Tipos de cita" descripcion="Se eligen al agendar. El color se ve en el calendario y «se espera cobro» indica si la cita se cobra."
        accion={puedeEditar ? <button className={botonPrimario} onClick={() => setEditando("nuevo")}><Plus size={16} /> Agregar tipo</button> : undefined} />
      <TablaCard>
        <table className={tabla} style={{ minWidth: 480 }}>
          <thead className={thead}>
            <tr><th className={th}>Tipo</th><th className={`${th} text-center`}>Cobro</th><th className={`${th} text-center`}>Estado</th>{puedeEditar && <th className={`${th} text-right`}>Acciones</th>}</tr>
          </thead>
          <tbody className={tbody}>
            {tipos.length === 0 && <FilaVacia columnas={4}>Aún no hay tipos de cita.</FilaVacia>}
            {tipos.map((t) => (
              <tr key={t.codigo} className={fila}>
                <td className={`${td} font-semibold text-slate-800`}><span className="inline-flex items-center gap-2.5"><span className="flex h-8 w-8 items-center justify-center rounded-lg text-white" style={{ background: t.color }}><IconoTipo nombre={t.icono} size={16} /></span>{t.nombre}</span></td>
                <td className={`${td} text-center`}><Pildora tono={t.cobra ? "marca" : "gris"}>{t.cobra ? "Se cobra" : "Sin cobro"}</Pildora></td>
                <td className={`${td} text-center`}><Pildora tono={t.activo ? "verde" : "gris"}>{t.activo ? "Activo" : "Inactivo"}</Pildora></td>
                {puedeEditar && (
                  <td className={td}><div className="flex justify-end gap-1">
                    <button aria-label={`Editar ${t.nombre}`} className={accionFila} onClick={() => setEditando(t)}><Pencil size={16} /></button>
                    <button aria-label={`Eliminar ${t.nombre}`} className={`${accionFila} hover:!bg-red-50 hover:!text-red-600`} onClick={() => setAEliminar(t)}><Trash2 size={16} /></button>
                  </div></td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>
      {editando && <ModalTipoCita t={editando === "nuevo" ? null : editando} onCerrar={() => setEditando(null)} />}
      {aEliminar && (
        <ModalConfirmar titulo="Eliminar tipo de cita" texto={`¿Quitar «${aEliminar.nombre}»? Si ya hay citas con este tipo, no se podrá eliminar: desactívelo.`} error={error} pendiente={pendiente}
          onCancelar={() => setAEliminar(null)} onConfirmar={() => enviar(() => eliminarTipoCita(aEliminar.codigo), () => setAEliminar(null))} />
      )}
    </section>
  );
}
