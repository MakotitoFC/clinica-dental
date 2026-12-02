"use client";

import { Check, Copy, KeyRound, Pencil, Trash2, UserPlus, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Modal } from "@/components/Modal";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { formatearFecha } from "@/lib/formato";
import { CARGO_ROL, ETIQUETA_ROL, ROLES, type Rol } from "@/lib/roles";
import { actualizarUsuario, crearUsuario, eliminarUsuario, restablecerClave, type FilaUsuario } from "./actions";
import { Select } from "@/components/ui/Select";
import { FilaVacia, IconoFila, Paginacion, Pildora, TablaCard, TarjetaMovil, accionFila, fila, tabla, tbody, td, th, thead } from "@/components/ui/Tabla";

const OPCIONES_ROL = ROLES.map((r) => ({ value: r, label: CARGO_ROL[r] }));

/** Muestra una contraseña temporal una sola vez. */
function ClaveTemporal({ correo, clave, onCerrar }: { correo: string; clave: string; onCerrar: () => void }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <Modal titulo="Contraseña temporal" onCerrar={onCerrar}>
      <div className="space-y-5">
        <p className="text-[13px] text-slate-600">
          Entregue estas credenciales a la persona. <strong>La contraseña no se volverá a mostrar</strong>; si la pierde, restablézcala desde la lista.
        </p>
        <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-[13px]">
          <p><span className="text-slate-500">Correo: </span><strong>{correo}</strong></p>
          <p className="flex items-center gap-2">
            <span className="text-slate-500">Contraseña: </span>
            <code className="rounded bg-white px-2 py-1 font-mono text-[14px] font-bold text-slate-900">{clave}</code>
          </p>
        </div>
        <div className="flex gap-2">
          <button className={botonPrimario}
            onClick={async () => { try { await navigator.clipboard.writeText(clave); setCopiado(true); } catch { /* sin portapapeles */ } }}>
            {copiado ? <Check size={15} /> : <Copy size={15} />} {copiado ? "Copiada" : "Copiar contraseña"}
          </button>
          <button className={botonBorde} onClick={onCerrar}>Listo</button>
        </div>
      </div>
    </Modal>
  );
}

function FormularioNuevo({ onCerrar, onClave }: { onCerrar: () => void; onClave: (correo: string, clave: string) => void }) {
  const router = useRouter();
  const [correo, setCorreo] = useState("");
  const [nombres, setNombres] = useState("");
  const [apellidos, setApellidos] = useState("");
  const [rol, setRol] = useState<Rol>("asistente");
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar() {
    setError(null);
    iniciar(async () => {
      try {
        const r = await crearUsuario({ correo, nombres, apellidos, rol });
        if (!r.ok) return setError(r.error);
        router.refresh();
        onClave(correo.trim().toLowerCase(), r.datos.clave);
      } catch {
        setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
      }
    });
  }

  return (
    <Modal titulo="Agregar miembro" onCerrar={onCerrar}>
      <div className="space-y-5">
        <label className={etiqueta}>Correo<input type="email" className={campo} value={correo} onChange={(e) => setCorreo(e.target.value)} autoComplete="off" /></label>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiqueta}>Nombres<input className={campo} value={nombres} onChange={(e) => setNombres(e.target.value)} /></label>
          <label className={etiqueta}>Apellidos<input className={campo} value={apellidos} onChange={(e) => setApellidos(e.target.value)} /></label>
        </div>
        <div>
          <span className={etiqueta}>Rol</span>
          <Select className="mt-1.5" value={rol} onChange={(v) => setRol(v as Rol)} opciones={OPCIONES_ROL} />
        </div>
        <p className="text-[12px] text-slate-500">Se generará una contraseña temporal que se mostrará una sola vez.</p>
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex gap-2">
          <button className={botonPrimario} disabled={pendiente} onClick={guardar}>{pendiente ? "Creando…" : "Crear usuario"}</button>
          <button className={botonBorde} onClick={onCerrar}>Cancelar</button>
        </div>
      </div>
    </Modal>
  );
}

function FormularioEdicion({ u, esYo, onCerrar, onClave }: {
  u: FilaUsuario; esYo: boolean; onCerrar: () => void; onClave: (correo: string, clave: string) => void;
}) {
  const router = useRouter();
  const [nombres, setNombres] = useState(u.nombres);
  const [apellidos, setApellidos] = useState(u.apellidos);
  const [rol, setRol] = useState<Rol>(u.rol as Rol);
  const [activo, setActivo] = useState(u.activo);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciar] = useTransition();

  function guardar() {
    setError(null);
    iniciar(async () => {
      try {
        const r = await actualizarUsuario(u.id, { nombres, apellidos, rol, activo });
        if (!r.ok) return setError(r.error);
        router.refresh();
        onCerrar();
      } catch {
        setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
      }
    });
  }
  function reiniciarClave() {
    if (!window.confirm(`¿Restablecer la contraseña de ${u.email}? La actual dejará de funcionar.`)) return;
    setError(null);
    iniciar(async () => {
      try {
        const r = await restablecerClave(u.id);
        if (!r.ok) return setError(r.error);
        onClave(u.email, r.datos.clave);
      } catch {
        setError("Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión.");
      }
    });
  }

  return (
    <Modal titulo="Editar miembro" onCerrar={onCerrar}>
      <div className="space-y-5">
        <p className="text-[13px] text-slate-600">{u.email}</p>
        <div className="grid grid-cols-2 gap-3">
          <label className={etiqueta}>Nombres<input className={campo} value={nombres} onChange={(e) => setNombres(e.target.value)} /></label>
          <label className={etiqueta}>Apellidos<input className={campo} value={apellidos} onChange={(e) => setApellidos(e.target.value)} /></label>
        </div>
        <div>
          <span className={etiqueta}>Rol</span>
          <Select className="mt-1.5" value={rol} disabled={esYo} onChange={(v) => setRol(v as Rol)} opciones={OPCIONES_ROL} />
        </div>
        <label className="flex items-center gap-2 text-[13px] font-medium text-slate-700">
          <input type="checkbox" className="h-4 w-4 accent-[#016d94]" checked={activo} disabled={esYo} onChange={(e) => setActivo(e.target.checked)} />
          Cuenta activa (puede ingresar al sistema)
        </label>
        {esYo && <p className="text-[12px] text-slate-500">Es su propia cuenta: no puede cambiar su rol ni desactivarla.</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <button className={botonPrimario} disabled={pendiente} onClick={guardar}>{pendiente ? "Guardando…" : "Guardar cambios"}</button>
          {!esYo && <button className={botonBorde} disabled={pendiente} onClick={reiniciarClave}><KeyRound size={15} /> Restablecer contraseña</button>}
        </div>
      </div>
    </Modal>
  );
}

export function GestionUsuarios({ inicial, yoId }: { inicial: FilaUsuario[]; yoId: string }) {
  const router = useRouter();
  const [nuevo, setNuevo] = useState(false);
  const [editando, setEditando] = useState<FilaUsuario | null>(null);
  const [eliminando, setEliminando] = useState<FilaUsuario | null>(null);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);
  const [pendienteEliminar, iniciarEliminar] = useTransition();
  const [clave, setClave] = useState<{ correo: string; clave: string } | null>(null);

  const mostrarClave = (correo: string, c: string) => { setNuevo(false); setEditando(null); setClave({ correo, clave: c }); };

  function confirmarEliminar() {
    if (!eliminando) return;
    setErrorEliminar(null);
    iniciarEliminar(async () => {
      const r = await eliminarUsuario(eliminando.id);
      if (!r.ok) { setErrorEliminar(r.error); return; }
      setEliminando(null);
      router.refresh();
    });
  }

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">Miembros del equipo</h2>
          <p className="text-[12px] text-slate-500">Un odontólogo, asistentes y administrador del sistema. Cree cuentas, asigne cargos y active o desactive el acceso.</p>
        </div>
        <button className={botonPrimario} onClick={() => setNuevo(true)}><UserPlus size={16} /> Agregar miembro</button>
      </div>

      <TablaCard movil={
        inicial.map((u) => (
          <TarjetaMovil key={u.id}
            cabecera={`Último acceso: ${u.ultimo_acceso ? formatearFecha(u.ultimo_acceso) : "Nunca"}`}
            icono={<IconoFila><UserRound size={18} /></IconoFila>}
            titulo={<>{u.nombres} {u.apellidos}{u.id === yoId && <span className="ml-2 text-[11px] font-medium text-marca-700">(usted)</span>}</>}
            subtitulo={`${CARGO_ROL[u.rol as Rol] ?? u.rol} · ${u.email}`}
            estado={<Pildora tono={u.activo ? "verde" : "gris"}>{u.activo ? "Activo" : "Inactivo"}</Pildora>}
            pie={
              <div className="flex justify-end gap-1">
                <button aria-label={`Eliminar ${u.email}`} disabled={u.id === yoId} onClick={() => { setErrorEliminar(null); setEliminando(u); }}
                  className={`${accionFila} hover:!bg-red-50 hover:!text-red-600 disabled:opacity-30`}><Trash2 size={16} /></button>
                <button aria-label={`Editar ${u.email}`} onClick={() => setEditando(u)} className={accionFila}><Pencil size={16} /></button>
              </div>} />
        ))
      }>
        <table className={tabla} style={{ minWidth: 760 }}>
          <thead className={thead}>
            <tr>
              <th className={th}>Nombre</th>
              <th className={`${th} text-center`}>Estado</th>
              <th className={th}>Correo electrónico</th>
              <th className={th}>Último acceso</th>
              <th className={`${th} text-right`}>Acciones</th>
            </tr>
          </thead>
          <tbody className={tbody}>
            {inicial.length === 0 && <FilaVacia columnas={5}>No hay usuarios registrados.</FilaVacia>}
            {inicial.map((u) => (
              <tr key={u.id} className={fila}>
                <td className={td}>
                  <div className="flex items-center gap-3">
                    <IconoFila><UserRound size={18} /></IconoFila>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-slate-800">
                        {u.nombres} {u.apellidos}{u.id === yoId && <span className="ml-2 text-[11px] font-medium text-marca-700">(usted)</span>}
                      </p>
                      <p className="truncate text-[12px] font-medium text-slate-500">{CARGO_ROL[u.rol as Rol] ?? u.rol}</p>
                    </div>
                  </div>
                </td>
                <td className={`${td} text-center`}><Pildora tono={u.activo ? "verde" : "gris"}>{u.activo ? "Activo" : "Inactivo"}</Pildora></td>
                <td className={`${td} text-slate-700`}>{u.email}</td>
                <td className={`${td} text-slate-600`}>{u.ultimo_acceso ? formatearFecha(u.ultimo_acceso) : "Nunca"}</td>
                <td className={td}>
                  <div className="flex justify-end gap-1">
                    <button aria-label={`Eliminar ${u.email}`} title="Eliminar" disabled={u.id === yoId} onClick={() => { setErrorEliminar(null); setEliminando(u); }}
                      className={`${accionFila} hover:!bg-red-50 hover:!text-red-600 disabled:opacity-30 disabled:hover:!bg-transparent`}><Trash2 size={16} /></button>
                    <button aria-label={`Editar ${u.email}`} title="Editar" onClick={() => setEditando(u)} className={accionFila}><Pencil size={16} /></button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </TablaCard>

      {nuevo && <FormularioNuevo onCerrar={() => setNuevo(false)} onClave={mostrarClave} />}
      {editando && <FormularioEdicion key={editando.id} u={editando} esYo={editando.id === yoId} onCerrar={() => setEditando(null)} onClave={mostrarClave} />}
      {clave && <ClaveTemporal correo={clave.correo} clave={clave.clave} onCerrar={() => setClave(null)} />}
      {eliminando && (
        <Modal titulo="Eliminar miembro" ancho="max-w-md" onCerrar={() => setEliminando(null)}>
          <div className="space-y-4">
            <p className="text-[13px] text-slate-600">
              ¿Eliminar la cuenta de <strong className="text-slate-900">{eliminando.nombres} {eliminando.apellidos}</strong> ({eliminando.email})? Esta acción no se puede deshacer.
            </p>
            <p className="rounded-lg bg-slate-50 px-3 py-2 text-[12px] text-slate-500">
              Si la cuenta ya registró atenciones, pagos o citas no se podrá eliminar (la historia se conserva): desactívela desde «Editar».
            </p>
            {errorEliminar && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{errorEliminar}</p>}
            <div className="flex justify-end gap-2">
              <button type="button" className={botonBorde} onClick={() => setEliminando(null)}>Cancelar</button>
              <button type="button" disabled={pendienteEliminar} onClick={confirmarEliminar}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-red-700 disabled:opacity-50">
                <Trash2 size={15} /> {pendienteEliminar ? "Eliminando…" : "Eliminar"}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}
