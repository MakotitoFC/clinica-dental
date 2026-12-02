"use client";

import { X } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

/**
 * Ventana modal centrada con el fondo desenfocado.
 * Encabezado: título en negrita y la «X» para salir en la misma fila; debajo, un separador gris sutil
 * y espacio antes del contenido. Se cierra con la «X», con Esc o al hacer clic en el fondo.
 */
export function Modal({
  titulo, onCerrar, ancho = "max-w-lg", children,
}: {
  titulo: string;
  onCerrar: () => void;
  ancho?: string;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="no-imprimir fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={onCerrar} aria-hidden />
      <div role="dialog" aria-modal="true" aria-label={titulo}
        className={`relative flex max-h-[90dvh] w-full ${ancho} flex-col rounded-2xl bg-white shadow-2xl`}>
        <header className="flex items-center justify-between gap-4 px-6 py-4">
          <h2 className="text-[16px] font-bold text-slate-900">{titulo}</h2>
          <button type="button" onClick={onCerrar} aria-label="Cerrar"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
            <X size={18} />
          </button>
        </header>
        <div className="mx-6 border-t border-slate-100" />
        <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6 pt-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
