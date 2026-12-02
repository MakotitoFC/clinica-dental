/* eslint-disable @next/next/no-img-element */
import { Phone, Smartphone } from "lucide-react";
import type { DatosMembrete } from "@/lib/membrete";

/**
 * Diseño de los documentos impresos del consultorio (digitalización del talonario de recetas):
 * logo + «Mego Zárate / Consultorio Odontológico», dirección, teléfonos, horario, doble línea azul,
 * título de la sección (RP., INDICACIONES, …), marca de agua y «Fecha:» al pie.
 * Sin estado: se usa igual desde páginas del servidor y componentes del cliente.
 */

export const AZUL_DOCUMENTO = "#1c75bc";

/** Fuerza que el navegador imprima los colores de fondo y las líneas azules. */
export const COLORES_EXACTOS = { WebkitPrintColorAdjust: "exact", printColorAdjust: "exact" } as React.CSSProperties;

/** Diente de respaldo (contorno) cuando aún no se cargó el logo. */
function DienteContorno({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 120" className={className} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" aria-hidden="true">
      <path d="M30 12C14 12 8 28 12 46c3 14 8 28 10 48 1 13 11 16 15 4 3-10 7-20 13-20s10 10 13 20c4 12 14 9 15-4 2-20 7-34 10-48 4-18-2-34-18-34-8 0-14 6-20 6s-12-6-20-6z" />
    </svg>
  );
}

/** Marca de agua centrada: el logo (o un diente) en gris muy claro. */
export function MarcaDeAgua({ logoUrl }: { logoUrl: string | null }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden" aria-hidden="true">
      {logoUrl
        ? <img src={logoUrl} alt="" className="w-[58%] max-w-[360px] opacity-[0.07] grayscale" />
        : <DienteContorno className="w-[48%] max-w-[300px] text-slate-300 opacity-60" />}
    </div>
  );
}

/** «Teléfono (ícono) 044 - 294773 · Móvil (ícono) 926 911 018»: separa el fijo del móvil si el texto trae «Móvil». */
function Telefonos({ texto }: { texto: string }) {
  const [fijoBruto, movilBruto] = texto.split(/m[óo]vil\s*:?/i);
  const fijo = fijoBruto.replace(/[\s\-–]+$/, "").replace(/^tel[ée]fono\s*:?\s*/i, "").trim();
  const movil = movilBruto?.trim();
  const cls = "inline-flex items-center gap-1";
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-4 text-[10.5px] font-bold text-slate-900">
      {fijo && <span className={cls}><Phone size={11} strokeWidth={2.4} aria-label="Teléfono" /> {fijo}</span>}
      {movil && <span className={cls}><Smartphone size={11} strokeWidth={2.4} aria-label="Móvil" /> {movil}</span>}
    </p>
  );
}

/** Encabezado del talonario. */
export function Membrete({ datos }: { datos: DatosMembrete }) {
  return (
    <header className="relative z-10" style={COLORES_EXACTOS}>
      <div className="flex items-center justify-center gap-3">
        {datos.logoUrl
          ? <img src={datos.logoUrl} alt="" className="h-[74px] w-[74px] shrink-0 object-contain" />
          : <DienteContorno className="h-[74px] w-[62px] shrink-0 text-slate-400" />}
        <div className="text-center leading-tight">
          <p className="text-[38px] font-extrabold uppercase italic leading-none tracking-tight" style={{ color: AZUL_DOCUMENTO }}>{datos.titulo}</p>
          <p className="mt-1 font-serif text-[19px] font-bold italic text-slate-900">{datos.subtitulo}</p>
        </div>
      </div>
      <div className="mt-2 space-y-0.5 text-center">
        {datos.direccion && <p className="text-[10.5px] font-bold uppercase tracking-wide text-slate-900">{datos.direccion}</p>}
        {datos.telefonos && <Telefonos texto={datos.telefonos} />}
        {datos.horario && <p className="text-[10.5px] font-semibold" style={{ color: AZUL_DOCUMENTO }}>{datos.horario}</p>}
      </div>
      {/* doble línea azul */}
      <div className="mt-2.5 space-y-[3px]">
        <div className="h-[3px] rounded-full" style={{ background: AZUL_DOCUMENTO }} />
        <div className="h-px" style={{ background: AZUL_DOCUMENTO }} />
      </div>
    </header>
  );
}

/** «Fecha: 15 / 10 / 2026» al pie, en el estilo del talonario. */
export function PieFecha({ fecha }: { fecha?: string | null }) {
  const partes = fecha ? fecha.slice(0, 10).split("-").reverse() : null; // AAAA-MM-DD -> [DD, MM, AAAA]
  return (
    <p className="relative z-10 font-serif text-[14px] font-bold italic text-slate-900">
      Fecha:{" "}
      {partes
        ? <span className="not-italic font-semibold">{partes.join(" / ")}</span>
        : <span className="not-italic font-normal tracking-wider text-slate-500">______ / ______ / ______</span>}
    </p>
  );
}

/**
 * Una «hoja» del talonario: membrete + título de sección + contenido + pie con fecha.
 * `titulo` es el rótulo en cursiva (RP., INDICACIONES, RECIBO DE PAGO, PLAN DE TRATAMIENTO…).
 */
export function PanelDocumento({
  membrete, titulo, fecha, pie, className = "", children,
}: {
  membrete: DatosMembrete;
  titulo: string;
  fecha?: string | null;
  /** Contenido justo encima de «Fecha» (p. ej. la firma). */
  pie?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`relative flex flex-col bg-white p-6 print:p-[6mm] ${className}`} style={COLORES_EXACTOS}>
      <MarcaDeAgua logoUrl={membrete.logoUrl} />
      <Membrete datos={membrete} />
      <h2 className="relative z-10 mt-4 font-serif text-[20px] font-bold italic text-slate-900">{titulo}</h2>
      <div className="relative z-10 flex-1 py-4">{children}</div>
      {pie && <div className="relative z-10 mb-3">{pie}</div>}
      <PieFecha fecha={fecha} />
    </section>
  );
}
