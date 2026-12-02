import { soles } from "@/lib/dinero";

export interface MesResumen { clave: string; etiqueta: string; ingresos: number; gastos: number }

/** Barras agrupadas de ingresos (pagos cobrados) contra gastos por mes. SVG simple, sin librerías. */
export function GraficoIngresosGastos({ meses }: { meses: MesResumen[] }) {
  const max = Math.max(1, ...meses.flatMap((m) => [m.ingresos, m.gastos]));
  const alto = 180, ancho = 520, margenX = 36, margenSup = 12, margenInf = 26;
  const area = alto - margenSup - margenInf;
  const paso = (ancho - margenX) / meses.length;
  const barra = Math.min(22, paso / 3);
  const y = (v: number) => margenSup + area - (v / max) * area;
  const marcas = [0, 0.5, 1].map((f) => f * max);

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-[15px] font-bold text-slate-900">Ingresos y gastos</h3>
        <div className="flex items-center gap-4 text-[12px] text-slate-500">
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />Ingresos</span>
          <span className="flex items-center gap-1.5"><i className="h-2.5 w-2.5 rounded-sm bg-amber-400" />Gastos</span>
        </div>
      </div>
      <svg viewBox={`0 0 ${ancho} ${alto}`} className="w-full" role="img" aria-label="Ingresos contra gastos de los últimos meses">
        {marcas.map((v) => (
          <g key={v}>
            <line x1={margenX} x2={ancho} y1={y(v)} y2={y(v)} stroke="#e2e8f0" strokeDasharray="3 4" />
            <text x={margenX - 6} y={y(v) + 3} textAnchor="end" fontSize="9" fill="#94a3b8">{Math.round(v).toLocaleString("es-PE")}</text>
          </g>
        ))}
        {meses.map((m, i) => {
          const x0 = margenX + i * paso + paso / 2;
          return (
            <g key={m.clave}>
              <rect x={x0 - barra - 1} y={y(m.ingresos)} width={barra} height={Math.max(0, margenSup + area - y(m.ingresos))} rx="3" fill="#10b981">
                <title>{`${m.etiqueta}: ingresos ${soles(m.ingresos)}`}</title>
              </rect>
              <rect x={x0 + 1} y={y(m.gastos)} width={barra} height={Math.max(0, margenSup + area - y(m.gastos))} rx="3" fill="#fbbf24">
                <title>{`${m.etiqueta}: gastos ${soles(m.gastos)}`}</title>
              </rect>
              <text x={x0} y={alto - 8} textAnchor="middle" fontSize="10" fill="#64748b">{m.etiqueta}</text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
