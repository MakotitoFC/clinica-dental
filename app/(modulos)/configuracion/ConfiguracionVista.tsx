"use client";

import { Building2, Check, Clock, ImagePlus, Plus, Receipt, Save, Signature, Trash2, TriangleAlert, Upload } from "lucide-react";
/* eslint-disable @next/next/no-img-element */
import { useRef, useState, useTransition } from "react";
import { botonBorde, botonPrimario, campo, etiqueta } from "@/components/Panel";
import { Select } from "@/components/ui/Select";
import { LineaHorario } from "./LineaHorario";
import { TimePicker } from "@/components/ui/TimePicker";
import { errorDeHorario, horasDelDia, textoHorario, type Bloque, type Horario } from "@/lib/horario";
import type { Rol } from "@/lib/roles";
import {
  guardarDatosCentro, guardarFirmaTexto, guardarHorario, quitarFirma, quitarLogo, subirFirma, subirLogo,
  type Resultado,
} from "./actions";

interface Datos {
  razon_social: string; nombre_comercial: string; ruc: string; direccion: string; ciudad: string; telefono: string;
  correo: string; mensaje_pie_recibo: string; duracion_cita_defecto: number;
}

const HORAS = horasDelDia(15);
const HORAS_FIN = [...HORAS.slice(1), "24:00"];
const DURACIONES = [10, 15, 20, 30, 40, 45, 60, 90, 120].map((d) => ({ value: String(d), label: `${d} minutos` }));

/** Ejecuta una acción mostrando estado pendiente y un aviso de éxito/error. */
function useGuardar() {
  const [pendiente, iniciar] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  function ejecutar(fn: () => Promise<Resultado>, exito: string) {
    setAviso(null);
    iniciar(async () => {
      try {
        const r = await fn();
        setAviso(r.ok ? { ok: true, texto: exito } : { ok: false, texto: r.error });
      } catch {
        setAviso({ ok: false, texto: "Su sesión expiró o no tiene permiso. Vuelva a iniciar sesión." });
      }
    });
  }
  return { pendiente, aviso, ejecutar };
}

function Aviso({ aviso }: { aviso: { ok: boolean; texto: string } | null }) {
  if (!aviso) return null;
  return (
    <p role={aviso.ok ? "status" : "alert"}
      className={`flex items-center gap-1.5 text-[12.5px] font-medium ${aviso.ok ? "text-emerald-700" : "text-red-600"}`}>
      {aviso.ok && <Check size={14} />}{aviso.texto}
    </p>
  );
}

function Tarjeta({ icono, titulo, descripcion, children }: { icono: React.ReactNode; titulo: string; descripcion?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-marca-50 text-marca-600">{icono}</span>
        <div>
          <h2 className="text-[14px] font-bold text-slate-900">{titulo}</h2>
          {descripcion && <p className="text-[12px] text-slate-500">{descripcion}</p>}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Imagen (logo o firma): vista previa + subir/quitar. */
function CampoImagen({
  url, vacio, alSubir, alQuitar, deshabilitado = false, fondo = "bg-slate-50", puedeQuitar = true, nota,
}: {
  puedeQuitar?: boolean;
  nota?: string;
  url: string | null;
  vacio: string;
  alSubir: (fd: FormData) => Promise<Resultado>;
  alQuitar: () => Promise<Resultado>;
  deshabilitado?: boolean;
  fondo?: string;
}) {
  const entrada = useRef<HTMLInputElement>(null);
  const { pendiente, aviso, ejecutar } = useGuardar();

  function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    const fd = new FormData();
    fd.set("archivo", archivo);
    ejecutar(() => alSubir(fd), "Imagen guardada.");
    e.target.value = "";
  }

  return (
    <div className="space-y-3">
      <div className={`flex h-32 items-center justify-center overflow-hidden rounded-xl border border-dashed border-slate-300 ${fondo}`}>
        {url ? <img src={url} alt="" className="max-h-full max-w-full object-contain p-2" />
          : <span className="flex flex-col items-center gap-1 text-[12px] text-slate-400"><ImagePlus size={22} />{vacio}</span>}
      </div>
      {!deshabilitado && (
        <div className="flex flex-wrap items-center gap-2">
          <input ref={entrada} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={alElegir} />
          <button type="button" className={botonBorde} disabled={pendiente} onClick={() => entrada.current?.click()}>
            <Upload size={15} /> {url ? "Cambiar imagen" : "Subir imagen"}
          </button>
          {url && puedeQuitar && <button type="button" className={`${botonBorde} text-red-700`} disabled={pendiente} onClick={() => ejecutar(alQuitar, "Imagen quitada.")}><Trash2 size={15} /> Quitar</button>}
        </div>
      )}
      {nota && <p className="text-[11.5px] text-marca-700">{nota}</p>}
      <p className="text-[11px] text-slate-400">PNG, JPG o WEBP de hasta 1 MB.</p>
      <Aviso aviso={aviso} />
    </div>
  );
}

export function ConfiguracionVista({
  seccion, rol, migrada, inicial, logoUrl, logoPorDefecto, tieneFirma, firmaUrl, firmaNombre, horario,
}: {
  /** Sección visible: general | logo | horario | firma. */
  seccion: "general" | "logo" | "horario" | "firma";
  rol: Rol;
  migrada: boolean;
  inicial: Datos;
  logoUrl: string | null;
  /** Logo que se usa cuando no hay uno cargado (el del sistema). */
  logoPorDefecto: string | null;
  tieneFirma: boolean;
  firmaUrl: string | null;
  firmaNombre: string;
  horario: Horario;
}) {
  const esOdontologo = rol === "odontologo";
  const [d, setD] = useState<Datos>(inicial);
  const cambiar = (k: keyof Datos, v: string | number) => setD((a) => ({ ...a, [k]: v }));
  const datos = useGuardar();

  const [bloques, setBloques] = useState<Bloque[]>(horario.bloques);
  const horarioGuardar = useGuardar();
  const errorHorario = errorDeHorario({ bloques });
  const cambiarBloque = (i: number, parcial: Partial<Bloque>) => setBloques((b) => b.map((x, k) => (k === i ? { ...x, ...parcial } : x)));

  const [nombreFirma, setNombreFirma] = useState(firmaNombre);
  const firmaTexto = useGuardar();

  const input = campo;

  return (
    <div className="space-y-4">
      {!migrada && (
        <div role="alert" className="flex items-start gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-[13px] text-amber-900">
          <TriangleAlert size={18} className="mt-0.5 shrink-0" />
          <p>
            La configuración aún no está activada en la base de datos. Ejecute en el SQL Editor de Supabase el archivo{" "}
            <code className="rounded bg-white px-1">supabase/migrations/005_configuracion_centro.sql</code> y recargue esta página. Mientras tanto se usan
            valores por defecto y no se puede guardar.
          </p>
        </div>
      )}

      <div className="space-y-4">
          {seccion === "general" && (
          <Tarjeta icono={<Building2 size={18} />} titulo="Datos del consultorio" descripcion="Aparecen en recibos, recetas, mensajes y el menú.">
            <div className="space-y-4">
              <label className={`${etiqueta} block`}>Razón social<input className={input} value={d.razon_social} onChange={(e) => cambiar("razon_social", e.target.value)} maxLength={150} /></label>
              <label className={`${etiqueta} block`}>Nombre comercial (opcional)
                <input className={input} value={d.nombre_comercial} onChange={(e) => cambiar("nombre_comercial", e.target.value)} maxLength={100} placeholder="Si lo deja vacío se usa la razón social" />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label className={`${etiqueta} block`}>RUC<input className={input} inputMode="numeric" maxLength={11} value={d.ruc} onChange={(e) => cambiar("ruc", e.target.value.replace(/\D/g, ""))} placeholder="11 dígitos" /></label>
                <label className={`${etiqueta} block`}>Teléfono<input className={input} value={d.telefono} onChange={(e) => cambiar("telefono", e.target.value)} maxLength={40} /></label>
              </div>
              <label className={`${etiqueta} block`}>Dirección<input className={input} value={d.direccion} onChange={(e) => cambiar("direccion", e.target.value)} maxLength={200} /></label>
              <div className="grid grid-cols-2 gap-4">
                <label className={`${etiqueta} block`}>Ciudad<input className={input} value={d.ciudad} onChange={(e) => cambiar("ciudad", e.target.value)} maxLength={80} /></label>
                <label className={`${etiqueta} block`}>Correo<input type="email" className={input} value={d.correo} onChange={(e) => cambiar("correo", e.target.value)} maxLength={120} /></label>
              </div>
            </div>
          </Tarjeta>
          )}

          {seccion === "general" && (
          <Tarjeta icono={<Receipt size={18} />} titulo="Citas y recibos">
            <div className="space-y-4">
              <div>
                <span className={etiqueta}>Duración de cita por defecto</span>
                <Select className="mt-1.5 max-w-[14rem]" value={String(d.duracion_cita_defecto)} onChange={(v) => cambiar("duracion_cita_defecto", Number(v))} opciones={DURACIONES} />
              </div>
              <label className={`${etiqueta} block`}>Mensaje al pie del recibo (opcional)
                <textarea className={`${input} h-auto`} rows={2} maxLength={300} value={d.mensaje_pie_recibo} onChange={(e) => cambiar("mensaje_pie_recibo", e.target.value)}
                  placeholder="Ej. Gracias por confiar en nosotros." />
              </label>
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={botonPrimario} disabled={datos.pendiente || !migrada}
                  onClick={() => datos.ejecutar(() => guardarDatosCentro(d), "Datos guardados.")}>
                  <Save size={15} /> {datos.pendiente ? "Guardando…" : "Guardar datos"}
                </button>
                <Aviso aviso={datos.aviso} />
              </div>
            </div>
          </Tarjeta>
          )}

          {seccion === "logo" && (
          <Tarjeta icono={<ImagePlus size={18} />} titulo="Logo" descripcion="Se muestra en el menú, el inicio de sesión y los documentos impresos.">
            <CampoImagen url={logoUrl ?? logoPorDefecto} vacio="Aún no hay logo" alSubir={subirLogo} alQuitar={quitarLogo} deshabilitado={!migrada} puedeQuitar={!!logoUrl}
              nota={logoUrl ? undefined : "Se está usando el logo del consultorio incluido en el sistema. Suba otro para reemplazarlo."} />
          </Tarjeta>
          )}

          {seccion === "horario" && <LineaHorario bloques={bloques} />}
          {seccion === "horario" && (
          <Tarjeta icono={<Clock size={18} />} titulo="Horario de atención" descripcion="El calendario solo permite agendar dentro de estos bloques; lo que queda entre ellos es descanso.">
            <div className="space-y-3">
              {bloques.map((b, i) => (
                <div key={i} className="flex items-center gap-2">
                  <TimePicker className="flex-1" ariaLabel={`Inicio del bloque ${i + 1}`} value={b.inicio} onChange={(v) => cambiarBloque(i, { inicio: v })} opciones={HORAS} />
                  <span className="text-[12px] text-slate-400">a</span>
                  <TimePicker className="flex-1" ariaLabel={`Fin del bloque ${i + 1}`} value={b.fin} onChange={(v) => cambiarBloque(i, { fin: v })} opciones={HORAS_FIN} />
                  <button type="button" aria-label={`Quitar bloque ${i + 1}`} disabled={bloques.length <= 1} onClick={() => setBloques((x) => x.filter((_, k) => k !== i))}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30"><Trash2 size={16} /></button>
                </div>
              ))}
              {bloques.length < 4 && (
                <button type="button" className={botonBorde} onClick={() => setBloques((x) => [...x, { inicio: "14:00", fin: "18:00" }])}><Plus size={15} /> Agregar bloque</button>
              )}
              {errorHorario
                ? <p role="alert" className="text-[12.5px] text-red-600">{errorHorario}</p>
                : <p className="text-[12px] text-slate-500">Atención de {textoHorario({ bloques })}.</p>}
              <div className="flex flex-wrap items-center gap-3">
                <button type="button" className={botonPrimario} disabled={horarioGuardar.pendiente || !!errorHorario || !migrada}
                  onClick={() => horarioGuardar.ejecutar(() => guardarHorario({ bloques }), "Horario guardado.")}>
                  <Save size={15} /> {horarioGuardar.pendiente ? "Guardando…" : "Guardar horario"}
                </button>
                <Aviso aviso={horarioGuardar.aviso} />
              </div>
            </div>
          </Tarjeta>
          )}

          {seccion === "firma" && (
          <Tarjeta icono={<Signature size={18} />} titulo="Firma y sello del odontólogo" descripcion="Imagen de la firma y el texto que va debajo en las recetas. Solo la gestiona el odontólogo.">
            <div className="space-y-4">
              {esOdontologo ? (
                <CampoImagen url={firmaUrl} vacio="Aún no hay firma" alSubir={subirFirma} alQuitar={quitarFirma} fondo="bg-white" deshabilitado={!migrada} />
              ) : (
                <p className="rounded-xl bg-slate-50 px-3 py-2.5 text-[12.5px] text-slate-600">
                  {tieneFirma ? "El odontólogo ya cargó su firma." : "El odontólogo aún no cargó su firma."} La imagen es privada y solo él puede verla o cambiarla.
                </p>
              )}
              <label className={`${etiqueta} block`}>Texto bajo la firma
                <input className={input} value={nombreFirma} disabled={!esOdontologo} onChange={(e) => setNombreFirma(e.target.value)} maxLength={100} placeholder="C.D. Nombres y apellidos" />
              </label>
              {esOdontologo && (
                <div className="flex flex-wrap items-center gap-3">
                  <button type="button" className={botonPrimario} disabled={firmaTexto.pendiente || !migrada}
                    onClick={() => firmaTexto.ejecutar(() => guardarFirmaTexto({ nombre: nombreFirma }), "Texto de la firma guardado.")}>
                    <Save size={15} /> {firmaTexto.pendiente ? "Guardando…" : "Guardar texto"}
                  </button>
                  <Aviso aviso={firmaTexto.aviso} />
                </div>
              )}
            </div>
          </Tarjeta>
          )}
      </div>
    </div>
  );
}
