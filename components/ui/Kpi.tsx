/** Indicador plano (estilo clínico): círculo con icono o punto de color, etiqueta en mayúsculas y cifra grande. Va dentro de una fila con separadores. */
export function Kpi({ etiqueta, valor, nota, color = "#016d94", icono }: {
  etiqueta: string;
  valor: React.ReactNode;
  nota?: React.ReactNode;
  color?: string;
  icono?: React.ReactNode;
}) {
  return (
    <section className="flex items-center gap-3.5">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-slate-50">
        {icono ?? <span className="h-3 w-3 rounded-full" style={{ background: color }} />}
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">{etiqueta}</p>
        <p className="truncate text-[24px] font-bold leading-tight text-slate-900">{valor}</p>
        {nota && <p className="text-[11.5px] text-slate-500">{nota}</p>}
      </div>
    </section>
  );
}

/** Contenedor de la fila de indicadores: separadores verticales y línea inferior. */
export const filaKpi = "grid gap-5 border-b border-slate-200 pb-5 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-slate-200 sm:[&>*]:px-6 sm:[&>*:first-child]:pl-0";
