"use client";

import { Printer } from "lucide-react";
import { useRef, useState } from "react";
import { Modal } from "@/components/Modal";

/** Modal con el documento dentro de un iframe y su botón Imprimir (sin abrir otra pestaña). */
export function ModalDocumento({ href, titulo, ancho = "max-w-4xl", onCerrar }: { href: string; titulo: string; ancho?: string; onCerrar: () => void }) {
  const [cargado, setCargado] = useState(false);
  const marco = useRef<HTMLIFrameElement>(null);
  return (
    <Modal titulo={titulo} ancho={`${ancho} h-[90dvh]`} onCerrar={onCerrar}>
      <div className="flex h-full min-h-[60dvh] flex-col gap-3">
        <div>
          <button type="button" disabled={!cargado}
            onClick={() => { marco.current?.contentWindow?.focus(); marco.current?.contentWindow?.print(); }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-marca-600 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-marca-700 disabled:opacity-50">
            <Printer size={15} /> Imprimir
          </button>
        </div>
        <iframe ref={marco} src={href} title={titulo} onLoad={() => setCargado(true)}
          className="min-h-0 w-full flex-1 rounded-xl border border-slate-200 bg-white" />
      </div>
    </Modal>
  );
}

/**
 * Botón que abre un documento (receta, recibo, plan) dentro de un modal. El documento carga recién al abrir.
 * `children` es el contenido del botón.
 */
export function VisorDocumento({
  href, titulo, ancho = "max-w-4xl", className, children,
}: {
  href: string;
  titulo: string;
  ancho?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <>
      <button type="button" className={className} onClick={() => setAbierto(true)}>{children}</button>
      {abierto && <ModalDocumento href={href} titulo={titulo} ancho={ancho} onCerrar={() => setAbierto(false)} />}
    </>
  );
}
