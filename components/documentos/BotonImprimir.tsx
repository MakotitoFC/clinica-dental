"use client";

import { Printer } from "lucide-react";

export function BotonImprimir({ texto = "Imprimir" }: { texto?: string }) {
  return (
    <button onClick={() => window.print()}
      className="no-imprimir inline-flex items-center gap-1.5 rounded-xl bg-marca-600 px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-marca-700">
      <Printer size={15} /> {texto}
    </button>
  );
}
