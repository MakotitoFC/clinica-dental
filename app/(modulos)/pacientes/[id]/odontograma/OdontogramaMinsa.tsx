"use client";

/**
 * <OdontogramaMinsa />: envoltorio propio sobre react-odontogram (sin modificarlo).
 *  - La librería dibuja las coronas y gestiona el clic/selección (layout "circle", vista oclusal).
 *  - `CapaSimbolos` dibuja encima numeración FDI, siglas y símbolos de la NTS 150 (azul/rojo).
 *  - Se convierte entre FDI real y los ids de la librería (ver lib/odontograma/geometria.ts).
 */
import { Odontogram, type ToothDetail } from "react-odontogram";
import "react-odontogram/style.css";
import { useCallback } from "react";
import {
  INFANTIL_CROP_Y, INFANTIL_MARGEN, VIEWBOX_H, VIEWBOX_W, aIdLibreria, desdeFdiLibreria,
  type Denticion,
} from "@/lib/odontograma/geometria";
import type { HallazgoFila } from "@/lib/odontograma/tipos";
import { CapaRotulos } from "./CapaRotulos";
import { CapaSimbolos } from "./CapaSimbolos";

// La selección de la librería usa la paleta de la app (verde), nunca el azul/rojo clínico de la NTS.
const COLORES_SELECCION = { darkBlue: "#047857", baseBlue: "#94a3b8", lightBlue: "#a7f3d0" };

function Tramo({ y0, y1, recortarV, children }: { y0: number; y1: number; recortarV: boolean; children: React.ReactNode }) {
  // clip-path: recorta el tramo en vertical (dentición infantil) pero deja asomar numeración y siglas a los lados.
  return (
    <div className="relative w-full"
      style={{ height: 0, paddingBottom: `${((y1 - y0) / VIEWBOX_W) * 100}%`, clipPath: recortarV ? "inset(0 -48px 0 -48px)" : "inset(-48px -48px -48px -48px)" }}>
      <div className="absolute left-0 top-0 w-full" style={{ transform: `translateY(${(-y0 / VIEWBOX_H) * 100}%)` }}>
        <div className="relative w-full" style={{ aspectRatio: `${VIEWBOX_W} / ${VIEWBOX_H}` }}>{children}</div>
      </div>
    </div>
  );
}

export function OdontogramaMinsa({
  hallazgos, denticion, activa, onSeleccion, soloLectura = false, claveReinicio = 0, rotulos = false, escala = 1,
}: {
  /** Muestra una etiqueta con el nombre del hallazgo junto a cada pieza afectada. */
  rotulos?: boolean;
  /** Factor de ampliación del gráfico (1 = tamaño normal). */
  escala?: number;
  hallazgos: HallazgoFila[];
  denticion: Denticion;
  activa: number | null;
  onSeleccion: (fdi: number | null) => void;
  soloLectura?: boolean;
  claveReinicio?: number;
}) {
  const alCambiar = useCallback(
    (seleccion: ToothDetail[]) => {
      // La librería llama a onChange dentro de su propio setState: se saca del ciclo de render.
      setTimeout(() => {
        onSeleccion(seleccion.length ? desdeFdiLibreria(seleccion[0].notations.fdi, denticion) : null);
      }, 0);
    },
    [denticion, onSeleccion],
  );

  const grafico = (sufijo: string) => (
    <>
      <Odontogram
        key={`${denticion}-${activa}-${claveReinicio}-${sufijo}`}
        layout="circle"
        theme="light"
        colors={COLORES_SELECCION}
        maxTeeth={denticion === "adulto" ? 8 : 5}
        singleSelect
        defaultSelected={activa ? [aIdLibreria(activa)] : []}
        readOnly={soloLectura}
        showTooltip={false}
        showLabels={false}
        onChange={alCambiar}
      />
      <CapaSimbolos hallazgos={hallazgos} denticion={denticion} activa={activa} />
      {rotulos && <CapaRotulos hallazgos={hallazgos} />}
    </>
  );

  return (
    <div className="w-full" style={{ maxWidth: `${28 * escala}rem` }}>
      <div className="w-full min-w-0 select-none px-8">
        {denticion === "adulto" ? (
          <Tramo y0={0} y1={VIEWBOX_H} recortarV={false}>{grafico("a")}</Tramo>
        ) : (
          <div className="flex w-full flex-col gap-2">
            <Tramo y0={-INFANTIL_MARGEN} y1={INFANTIL_CROP_Y} recortarV>{grafico("sup")}</Tramo>
            <Tramo y0={VIEWBOX_H - INFANTIL_CROP_Y} y1={VIEWBOX_H + INFANTIL_MARGEN} recortarV>{grafico("inf")}</Tramo>
          </div>
        )}
      </div>
    </div>
  );
}
