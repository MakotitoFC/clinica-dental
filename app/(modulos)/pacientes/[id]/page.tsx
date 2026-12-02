import { EditarPaciente } from "../EditarPaciente";
import { IconoDiente } from "@/components/ui/IconoDiente";
import {
  Cake, ChevronLeft, GitCommitVertical, ChevronRight, ClipboardList, EllipsisVertical, IdCard, ListChecks, Mail, MapPin, Pencil, Phone, Pill, Power, ScanLine,
  MessageCircle, Paperclip, ShieldCheck, Stethoscope, TriangleAlert, UserRound, Wallet, type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { requerirRol } from "@/lib/auth";
import { tienePermiso } from "@/lib/permisos";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { calcularEdad, formatearFecha, nombreCompleto } from "@/lib/formato";
import { createClient } from "@/lib/supabase/server";
import { cambiarEstadoPaciente } from "../actions";
import { cargarClinica } from "./clinica/datos";
import { PestanaExamenes } from "./clinica/PestanaExamenes";
import { cargarSeguimiento } from "./clinica/seguimiento";
import { PestanaSeguimiento } from "./clinica/PestanaSeguimiento";
import { PestanaPlan } from "./clinica/PestanaPlan";
import { PestanaRecetas } from "./clinica/PestanaRecetas";
import { PestanaArchivos } from "./archivos/PestanaArchivos";
import { PestanaAnamnesis } from "./PestanaAnamnesis";
import { cargarOdontogramas } from "./odontograma/datos";
import { EditorOdontograma } from "./odontograma/EditorOdontograma";

type Pestana = { clave: string; nombre: string; icono: LucideIcon | typeof IconoDiente; soloOdontologo?: boolean };
const PESTANAS: Pestana[] = [
  { clave: "datos", nombre: "Datos", icono: UserRound },
  { clave: "anamnesis", nombre: "Anamnesis", icono: ClipboardList },
  { clave: "odontograma", nombre: "Odontograma", icono: IconoDiente },
  { clave: "atenciones", nombre: "Atenciones", icono: GitCommitVertical, soloOdontologo: true },
  { clave: "plan", nombre: "Plan y presupuesto", icono: ListChecks, soloOdontologo: true },
  { clave: "recetas", nombre: "Recetas", icono: Pill, soloOdontologo: true },
  { clave: "examenes", nombre: "Exámenes", icono: ScanLine, soloOdontologo: true },
  { clave: "archivos", nombre: "Archivos", icono: Paperclip },
];
const PESTANAS_CLINICAS = ["atenciones", "plan", "recetas", "examenes"];

function Dato({ icono: Icono, etiqueta, valor }: { icono: LucideIcon; etiqueta: string; valor: string }) {
  return (
    <div className="flex items-start gap-3 py-2.5">
      <Icono size={16} className="mt-0.5 shrink-0 text-slate-400" />
      <div className="min-w-0">
        <dt className="text-[11.5px] text-slate-500">{etiqueta}</dt>
        <dd className="break-words text-[13px] font-medium text-slate-900">{valor}</dd>
      </div>
    </div>
  );
}

function Ficha({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
      <h3 className="mb-1 text-[13px] font-bold text-slate-900">{titulo}</h3>
      <dl className="divide-y divide-slate-100">{children}</dl>
    </section>
  );
}

/** Recuadro del resumen: icono arriba, valor en negrita y etiqueta pequeña. */
function Resumen({ icono: Icono, valor, etiqueta }: { icono: LucideIcon; valor: string; etiqueta: string }) {
  return (
    <div className="rounded-xl bg-slate-50 p-3.5">
      <Icono size={15} className="text-slate-400" />
      <p className="mt-1.5 text-[14px] font-bold text-slate-900">{valor}</p>
      <p className="text-[11.5px] text-slate-400">{etiqueta}</p>
    </div>
  );
}

const botonCabecera = "inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[12.5px] font-semibold transition-colors";

export default async function FichaPaciente({
  params, searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ tab?: string }>;
}) {
  const perfil = await requerirRol("administrador", "asistente", "odontologo");
  const { id } = await params;
  const { tab } = await searchParams;
  const esOdontologo = perfil.rol === "odontologo";

  const supabase = await createClient();
  const { data: p } = await supabase.from("pacientes").select("*").eq("id", id).maybeSingle();
  if (!p) notFound();

  const permisos = (await obtenerConfiguracion()).permisos;
  const puedePagos = tienePermiso(permisos, perfil.rol, "pagos");
  const veHistoria = esOdontologo || tienePermiso(permisos, perfil.rol, "historia_lectura");
  const visibles = PESTANAS.filter((t) => (!t.soloOdontologo || esOdontologo) && (veHistoria || (t.clave !== "anamnesis" && t.clave !== "odontograma")));
  const activa = visibles.find((t) => t.clave === tab)?.clave ?? "datos";

  // Anamnesis y odontograma: el odontólogo los edita; el asistente los ve en solo lectura (RLS).
  const { data: consultasAnamnesis } = await supabase.from("anamnesis")
    .select("id, fecha, tipo, motivo, alergias, antecedentes_medicos, antecedentes_odontologicos, medicamentos_actuales, created_at, tipo_info:tipos_cita ( nombre, color, icono )")
    .eq("paciente_id", id).order("fecha", { ascending: false }).order("created_at", { ascending: false });
  const listaAnamnesis = consultasAnamnesis ?? [];
  const { data: tiposConsulta } = await supabase.from("tipos_cita").select("codigo, nombre").eq("activo", true).order("orden");
  const datosOdonto = activa === "odontograma" ? await cargarOdontogramas(id) : null;
  const clinica = esOdontologo && PESTANAS_CLINICAS.includes(activa) ? await cargarClinica(id) : null;

  const eventos = clinica && activa === "atenciones" ? await cargarSeguimiento(id, clinica, puedePagos) : [];

  const cambiarEstado = cambiarEstadoPaciente.bind(null, id, !p.activo);
  const iniciales = `${p.nombres[0] ?? ""}${p.apellido_paterno[0] ?? ""}`.toUpperCase();
  const alergias = [...new Set(listaAnamnesis.flatMap((a) => (a.alergias ?? "").split(/[,;\n]+/).map((s: string) => s.trim()).filter(Boolean)))];

  const whatsapp = p.celular && /^9\d{8}$/.test(p.celular.trim()) ? `https://wa.me/51${p.celular.trim()}` : null;
  const editarInicial = {
    nombres: p.nombres, apellido_paterno: p.apellido_paterno, apellido_materno: p.apellido_materno ?? "", dni: p.dni,
    fecha_nacimiento: p.fecha_nacimiento, sexo: p.sexo, celular: p.celular ?? "", correo: p.correo ?? "", direccion: p.direccion ?? "",
  };

  return (
    <div className="min-h-full">
      {/* Ruta y cabecera del paciente (sobre fondo blanco) */}
      <div className="border-b border-slate-200 bg-white px-4 pb-4 pt-4 sm:px-6">
      <nav aria-label="Ruta" className="mb-3 flex items-center gap-1.5 text-[13px]">
        <Link href="/pacientes" className="text-slate-500 hover:text-marca-700">Pacientes</Link>
        <ChevronRight size={13} className="text-slate-300" aria-hidden />
        <strong className="font-bold text-slate-900">{p.nombres} {p.apellido_paterno}</strong>
      </nav>

      <header className="flex flex-wrap items-center gap-3.5">
        <Link href="/pacientes" aria-label="Volver a pacientes" className="hidden h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700 sm:flex">
          <ChevronLeft size={18} />
        </Link>
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-2 border-marca-200 bg-marca-50 text-[17px] font-bold text-marca-700">{iniciales}</span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[19px] font-bold leading-tight text-slate-900">{p.nombres} {p.apellido_paterno} {p.apellido_materno ?? ""}</h1>
          <p className="text-[12.5px] font-semibold text-slate-400">DNI {p.dni} · {calcularEdad(p.fecha_nacimiento)} años</p>
          <p className="text-[12px] text-slate-400">
            {p.sexo === "F" ? "Femenino" : "Masculino"} · Registrado el {formatearFecha(p.created_at)}
            {!p.activo && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10.5px] font-bold text-slate-600">INACTIVO</span>}
          </p>
          {alergias.length > 0 && (
            <div role="alert" className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <TriangleAlert size={13} className="text-red-600" aria-label="Alergias" />
              {alergias.map((a: string) => (
                <span key={a} className="rounded-full border border-red-400 px-2 py-0.5 text-[11px] font-semibold text-red-600">Alergia: {a}</span>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-2">
          {puedePagos && (
            <Link href={`/pagos/${id}`} className={`${botonCabecera} border-marca-300 text-marca-700 hover:bg-marca-50`}><Wallet size={15} /> Pagos</Link>
          )}
          <EditarPaciente id={id} className={`${botonCabecera} border-slate-300 text-slate-700 hover:bg-slate-50`} inicial={editarInicial}>
            <Pencil size={15} /> Editar
          </EditarPaciente>
          <details className="relative">
            <summary aria-label="Más acciones" className="flex h-9 w-9 cursor-pointer list-none items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 [&::-webkit-details-marker]:hidden">
              <EllipsisVertical size={17} />
            </summary>
            <div className="absolute right-0 top-12 z-30 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
              {whatsapp ? (
                <a href={whatsapp} target="_blank" rel="noopener noreferrer"
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50">
                  <MessageCircle size={15} className="text-emerald-600" /> WhatsApp
                </a>
              ) : (
                <span title="El paciente no tiene un celular válido registrado" className="flex w-full cursor-not-allowed items-center gap-2 rounded-lg px-3 py-2 text-[13px] font-medium text-slate-300">
                  <MessageCircle size={15} /> WhatsApp
                </span>
              )}
              <form action={cambiarEstado}>
                <button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-medium text-slate-700 hover:bg-slate-50">
                  <Power size={15} /> {p.activo ? "Desactivar paciente" : "Reactivar paciente"}
                </button>
              </form>
            </div>
          </details>
        </div>
      </header>
      </div>

      {/* Pestañas */}
      <nav className="no-scrollbar sticky top-0 z-20 flex overflow-x-auto border-b border-slate-200 bg-white px-2 sm:px-4 print:static" aria-label="Secciones de la ficha">
        {visibles.map((t) => {
          const on = t.clave === activa;
          return (
            <Link key={t.clave} href={`/pacientes/${id}?tab=${t.clave}`} aria-current={on ? "page" : undefined}
              className={`-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3.5 py-3 text-[13px] font-semibold ${
                on ? "border-marca-600 text-marca-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
              <t.icono size={16} /> {t.nombre}
            </Link>
          );
        })}
      </nav>

      <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-6">
        {activa === "datos" && (
          <>
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="mb-3 text-[13px] font-bold text-slate-900">Resumen del paciente</h3>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <Resumen icono={Cake} valor={formatearFecha(p.fecha_nacimiento)} etiqueta={`${calcularEdad(p.fecha_nacimiento)} años`} />
                <Resumen icono={UserRound} valor={p.sexo === "F" ? "Femenino" : "Masculino"} etiqueta="Sexo" />
                <Resumen icono={ShieldCheck} valor={p.activo ? "Activo" : "Inactivo"} etiqueta="Estado" />
                <Resumen icono={IdCard} valor={p.dni} etiqueta="DNI" />
              </div>
            </section>
            <div className="grid items-start gap-4 lg:grid-cols-2">
              <Ficha titulo="Datos personales">
                <Dato icono={IdCard} etiqueta="DNI" valor={p.dni} />
                <Dato icono={Cake} etiqueta="Fecha de nacimiento" valor={`${formatearFecha(p.fecha_nacimiento)} (${calcularEdad(p.fecha_nacimiento)} años)`} />
                <Dato icono={UserRound} etiqueta="Sexo" valor={p.sexo === "F" ? "Femenino" : "Masculino"} />
              </Ficha>
              <Ficha titulo="Contacto">
                <Dato icono={Phone} etiqueta="Celular" valor={p.celular ?? "—"} />
                <Dato icono={Mail} etiqueta="Correo" valor={p.correo ?? "—"} />
                <Dato icono={MapPin} etiqueta="Dirección" valor={p.direccion ?? "—"} />
              </Ficha>
            </div>
          </>
        )}

        {activa === "archivos" && <ArchivosDelPaciente pacienteId={id} esOdontologo={esOdontologo} puedeEliminar={perfil.rol !== "asistente"} puedeAnotar={esOdontologo} />}

        {activa === "anamnesis" && (
          <PestanaAnamnesis pacienteId={id} consultas={listaAnamnesis.map((a: any) => ({ ...a, tipo_nombre: a.tipo_info?.nombre ?? a.tipo, tipo_color: a.tipo_info?.color ?? "#016d94", tipo_icono: a.tipo_info?.icono ?? "diente" }))}
            tipos={tiposConsulta ?? []} puedeEditar={esOdontologo} />
        )}

        {clinica && activa === "atenciones" && <PestanaSeguimiento pacienteId={id} eventos={eventos} episodios={clinica.episodios} atenciones={clinica.atenciones} />}
        {clinica && activa === "plan" && <PestanaPlan pacienteId={id} episodios={clinica.episodios} tratamientos={clinica.tratamientos} />}
        {clinica && activa === "recetas" && <PestanaRecetas pacienteId={id} atenciones={clinica.atenciones} recetas={clinica.recetas} />}
        {clinica && activa === "examenes" && <PestanaExamenes pacienteId={id} atenciones={clinica.atenciones} examenes={clinica.examenes} />}

        {datosOdonto && (
          <EditorOdontograma
            paciente={{ id, nombre: nombreCompleto(p), dni: p.dni }}
            episodios={datosOdonto.episodios}
            procedimientos={datosOdonto.procedimientos}
            puedeEditar={esOdontologo}
            membrete={(await obtenerConfiguracion()).membrete}
          />
        )}
      </div>
    </div>
  );
}

/** Carga y muestra los archivos del paciente (solo al abrir la pestaña). */
async function ArchivosDelPaciente({ pacienteId, esOdontologo, puedeEliminar, puedeAnotar }: { pacienteId: string; esOdontologo: boolean; puedeEliminar: boolean; puedeAnotar: boolean }) {
  const supabase = await createClient();
  const columnas = "id, nombre, descripcion, mime, tamano, ruta, created_at, autor:perfiles!archivos_paciente_subido_por_fkey ( nombres, apellidos )";
  const r1 = await supabase.from("archivos_paciente")
    .select(`${columnas}, atencion:atenciones ( motivo_consulta, fecha )`)
    .eq("paciente_id", pacienteId).order("created_at", { ascending: false });
  let data: any[] | null = r1.data;
  // Sin la migración 014 no existe el vínculo con la atención: la lista debe seguir viéndose
  if (r1.error) data = (await supabase.from("archivos_paciente").select(columnas).eq("paciente_id", pacienteId).order("created_at", { ascending: false })).data;
  // Miniaturas: enlaces temporales (10 min) solo de las imágenes, en una sola llamada
  const imagenes = ((data ?? []) as any[]).filter((a) => a.mime !== "application/pdf");
  const { data: firmadas } = imagenes.length ? await supabase.storage.from("archivos").createSignedUrls(imagenes.map((a) => a.ruta), 600) : { data: [] as { path: string | null; signedUrl: string }[] };
  const miniaturas = new Map((firmadas ?? []).map((f) => [f.path, f.signedUrl]));
  const archivos = ((data ?? []) as any[]).map((a) => ({
    miniatura: miniaturas.get(a.ruta) ?? null,
    id: a.id, nombre: a.nombre, descripcion: a.descripcion, mime: a.mime, tamano: a.tamano, created_at: a.created_at,
    atencion: a.atencion ? `${a.atencion.fecha.slice(0, 10).split("-").reverse().join("/")} · ${a.atencion.motivo_consulta}` : null,
    autor: a.autor ? `${a.autor.nombres} ${a.autor.apellidos}`.trim() : "—",
  }));
  let opciones: { id: string; etiqueta: string }[] = [];
  if (esOdontologo) {
    const { data: ats } = await supabase.from("atenciones").select("id, fecha, motivo_consulta, ep:episodios_tratamiento!inner ( paciente_id )")
      .eq("ep.paciente_id", pacienteId).order("fecha", { ascending: false });
    opciones = (ats ?? []).map((a) => ({ id: a.id, etiqueta: `${a.fecha.slice(0, 10).split("-").reverse().join("/")} · ${a.motivo_consulta}` }));
  }
  return <PestanaArchivos pacienteId={pacienteId} archivos={archivos} atenciones={opciones} puedeEliminar={puedeEliminar} puedeAnotar={puedeAnotar} />;
}
