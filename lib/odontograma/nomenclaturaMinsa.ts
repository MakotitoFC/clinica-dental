/**
 * Capa de configuración NTS N.° 150-MINSA/2019/DGIESP (numeral 5.3) -> lo que dibuja la app.
 *
 * Es COHERENTE con la tabla `catalogo_hallazgos_nts` de la base de datos (mismos `codigo`,
 * `nivel`, `regla_color`, `requiere_rango`). Si se agrega un código nuevo, hay que agregarlo
 * en ambos lugares.
 *
 * react-odontogram (vista "circle") sólo dibuja las coronas de cada pieza en vista oclusal y
 * permite seleccionarlas. Todo lo demás (siglas, superficies pintadas, símbolos) lo dibuja
 * `CapaSimbolos`, nuestra capa propia SOBRE el SVG de la librería. La librería NO se modifica.
 *
 * `dibujo` indica qué símbolo de la norma se sabe dibujar. Donde la vista oclusal no permite
 * representarlo fielmente (raíz, ápices, dimensión vertical, varias piezas) se muestra sólo la
 * sigla en el recuadro de la pieza y queda un TODO documentado en `pendiente`.
 */

export const AZUL = "#1d4ed8";
export const ROJO = "#dc2626";

export type Color = "azul" | "rojo";
export type Estado = "bueno" | "malo";
export type ReglaColor = "azul" | "rojo" | "segun_estado";
export type Nivel = "pieza" | "superficie";

export type Dibujo =
  | "sigla" //                 sólo la sigla (la norma así lo indica, o no se puede dibujar: ver `pendiente`)
  | "superficie_pintada" //    superficie(s) pintada(s) + sigla
  | "contorno_superficie" //   contorno de la(s) superficie(s), sin relleno ni sigla (restauración temporal)
  | "corona_cuadrado" //       cuadrado bordeando la corona + sigla
  | "aspa" //                  pieza ausente
  | "fractura" //              línea sobre la corona
  | "flecha_curva" //          giroversión
  | "triangulo" //             pieza en clavija: triángulo circunscribiendo el número
  | "circulo" //               geminación: circunferencia encerrando el número
  | "dos_circulos" //          fusión: dos circunferencias interceptadas
  | "circulo_s" //            supernumeraria: S en circunferencia entre las piezas adyacentes
  // — Trazos que la norma dibuja sobre RAÍZ / ÁPICE / varias piezas. En la vista oclusal la raíz queda hacia
  //   afuera de la corona (zona de numeración), por eso estos trazos se dibujan allí (ver `adaptado`).
  | "sellante" //             recorrido del sellante siguiendo las fosas y fisuras (superficie oclusal)
  | "erupcion" //             flecha en zigzag dirigida hacia el plano oclusal
  | "extruida" //             flecha recta vertical hacia oclusal/incisal
  | "intruida" //             flecha recta vertical hacia apical
  | "conducto" //             línea recta vertical en la raíz (TC / PC)
  | "pulpotomia" //           representación de la pulpa coronal (PP)
  | "espigo" //               línea vertical en la raíz unida a un cuadrado en la corona
  | "linea_coronas" //        línea recta sobre las coronas del tramo (edéntulo total)
  | "protesis_total" //       dos líneas paralelas sobre las coronas del maxilar
  | "protesis_fija" //        línea a nivel de ápices con líneas verticales sobre los pilares
  | "protesis_removible" //   dos líneas paralelas a nivel de ápices
  | "orto_fijo" //            cuadrados con cruz en los ápices de los extremos unidos por una recta
  | "orto_removible" //       línea en zig-zag a la altura de los ápices
  | "diastema" //             paréntesis invertido ")(" entre las piezas
  | "transposicion"; //       dos flechas curvas entrecruzadas a la altura de los números

export interface HallazgoNts {
  codigo: string; //            clave en catalogo_hallazgos_nts
  sigla: string | null; //      texto del recuadro (null: la norma no usa sigla)
  nombre: string;
  categoria: string;
  nivel: Nivel;
  regla: ReglaColor;
  rango: boolean; //            abarca dos piezas (pieza_fdi y pieza_fdi_fin)
  /** "adyacente": las dos piezas deben ser vecinas. "tramo": cualquier extremo de la misma arcada. */
  rangoTipo?: "adyacente" | "tramo";
  dibujo: Dibujo;
  pendiente?: string; //        TODO: lo que falta para dibujar el símbolo oficial
  /** Cómo se representa en la vista oclusal cuando la norma lo dibuja sobre la raíz/ápice. */
  adaptado?: string;
}

function h(
  codigo: string,
  sigla: string | null,
  nombre: string,
  categoria: string,
  nivel: Nivel,
  regla: ReglaColor,
  dibujo: Dibujo = "sigla",
  extra: { rango?: boolean; rangoTipo?: "adyacente" | "tramo"; pendiente?: string; adaptado?: string } = {},
): HallazgoNts {
  return {
    codigo, sigla, nombre, categoria, nivel, regla, dibujo, rango: extra.rango ?? false,
    rangoTipo: extra.rango ? extra.rangoTipo ?? "tramo" : undefined, pendiente: extra.pendiente, adaptado: extra.adaptado,
  };
}

const RAIZ = "La norma lo dibuja en la raíz; en la vista oclusal se traza hacia afuera de la corona (zona de la raíz).";
const APICE = "La norma lo dibuja a nivel de los ápices; en la vista oclusal se traza siguiendo la arcada, por fuera de las coronas.";

export const HALLAZGOS_NTS: HallazgoNts[] = [
  // 5.3.1 Lesión de caries dental
  h("MB", "MB", "Mancha blanca", "Caries", "superficie", "rojo", "superficie_pintada"),
  h("CE", "CE", "Caries de esmalte", "Caries", "superficie", "rojo", "superficie_pintada"),
  h("CD", "CD", "Caries de dentina", "Caries", "superficie", "rojo", "superficie_pintada"),
  h("CDP", "CDP", "Caries de dentina con compromiso pulpar", "Caries", "superficie", "rojo", "superficie_pintada"),
  // 5.3.2 Defectos de desarrollo del esmalte (sólo sigla roja)
  h("HP", "HP", "Hipoplasia", "Defectos del esmalte", "pieza", "rojo"),
  h("HM", "HM", "Hipomineralización", "Defectos del esmalte", "pieza", "rojo"),
  h("O", "O", "Opacidad del esmalte", "Defectos del esmalte", "pieza", "rojo"),
  h("D", "D", "Decoloración del esmalte", "Defectos del esmalte", "pieza", "rojo"),
  // 5.3.3 Sellantes / 5.3.5 Fosas y fisuras profundas
  h("S", "S", "Sellante", "Sellantes", "superficie", "segun_estado", "sellante"),
  h("FFP", "FFP", "Fosas y fisuras profundas", "Fosas y fisuras", "superficie", "azul"),
  // 5.3.4 Fractura
  h("FRA", null, "Fractura (corona o raíz)", "Fractura", "pieza", "rojo", "fractura", { adaptado: "En raíz se traza hacia afuera de la corona (zona de la raíz)." }),
  // 5.3.6 Ausente / 5.3.7 Erupción / 5.3.12-13 Extruida-intruida
  h("AUS", null, "Pieza dentaria ausente", "Ausencia", "pieza", "azul", "aspa"),
  h("PE", null, "Pieza dentaria en erupción", "Posición vertical", "pieza", "azul", "erupcion", { adaptado: RAIZ }),
  h("EXT", null, "Pieza dentaria extruida", "Posición vertical", "pieza", "azul", "extruida", { adaptado: RAIZ }),
  h("INT", null, "Pieza dentaria intruida", "Posición vertical", "pieza", "azul", "intruida", { adaptado: RAIZ }),
  // 5.3.8 Restauración definitiva / 5.3.9 temporal
  h("AM", "AM", "Amalgama dental", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("R", "R", "Resina", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("IV", "IV", "Ionómero de vidrio", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("IM", "IM", "Incrustación metálica", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("IE", "IE", "Incrustación estética", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("C", "C", "Carilla estética", "Restauración definitiva", "superficie", "segun_estado", "superficie_pintada"),
  h("RT", null, "Restauración temporal", "Restauración temporal", "superficie", "rojo", "contorno_superficie"),
  // 5.3.10 Edéntulo total
  h("ETO", null, "Edéntulo total", "Edentulismo", "pieza", "azul", "linea_coronas", { rango: true, rangoTipo: "tramo" }),
  // 5.3.11 Supernumeraria
  h("SUP", "S", "Pieza dentaria supernumeraria", "Anomalías de número", "pieza", "azul", "circulo_s", { rango: true, rangoTipo: "adyacente" }),
  // 5.3.14 Diastema / 5.3.15 Giroversión
  h("DIA", null, "Diastema", "Anomalías de posición", "pieza", "azul", "diastema", { rango: true, rangoTipo: "adyacente" }),
  h("GIR", null, "Giroversión", "Anomalías de posición", "pieza", "azul", "flecha_curva"),
  // 5.3.16 Posición dentaria (siglas azules)
  h("POS_M", "M", "Mesializado", "Posición dentaria", "pieza", "azul"),
  h("POS_D", "D", "Distalizado", "Posición dentaria", "pieza", "azul"),
  h("POS_V", "V", "Vestibularizado", "Posición dentaria", "pieza", "azul"),
  h("POS_P", "P", "Palatinizado", "Posición dentaria", "pieza", "azul"),
  h("POS_L", "L", "Lingualizado", "Posición dentaria", "pieza", "azul"),
  // 5.3.17 Clavija / 5.3.18 Ectópica / 5.3.19-20 Macro-microdoncia
  h("CLA", null, "Pieza dentaria en clavija", "Anomalías de forma", "pieza", "azul", "triangulo"),
  h("E", "E", "Pieza dentaria ectópica", "Anomalías de ubicación", "pieza", "azul"),
  h("MAC", "MAC", "Macrodoncia", "Anomalías de tamaño", "pieza", "azul"),
  h("MIC", "MIC", "Microdoncia", "Anomalías de tamaño", "pieza", "azul"),
  // 5.3.21 Fusión / 5.3.22 Geminación / 5.3.23 Impactación
  h("FUS", null, "Fusión", "Anomalías de forma", "pieza", "azul", "dos_circulos", { rango: true, rangoTipo: "adyacente" }),
  h("GEM", null, "Geminación", "Anomalías de forma", "pieza", "azul", "circulo"),
  h("I", "I", "Impactación", "Anomalías de ubicación", "pieza", "azul"),
  // 5.3.24 Superficie desgastada / 5.3.25 Remanente radicular / 5.3.26 Movilidad
  h("DES", "DES", "Superficie desgastada", "Desgaste", "superficie", "rojo", "superficie_pintada"),
  h("RR", "RR", "Remanente radicular", "Remanente radicular", "pieza", "rojo"),
  h("M1", "M1", "Movilidad patológica grado 1", "Movilidad patológica", "pieza", "rojo"),
  h("M2", "M2", "Movilidad patológica grado 2", "Movilidad patológica", "pieza", "rojo"),
  h("M3", "M3", "Movilidad patológica grado 3", "Movilidad patológica", "pieza", "rojo"),
  // 5.3.27 Corona temporal / 5.3.28 Corona
  h("CT", "CT", "Corona temporal", "Corona temporal", "pieza", "rojo", "corona_cuadrado"),
  h("CM", "CM", "Corona metálica", "Corona", "pieza", "segun_estado", "corona_cuadrado"),
  h("CF", "CF", "Corona fenestrada", "Corona", "pieza", "segun_estado", "corona_cuadrado"),
  h("CMC", "CMC", "Corona metal cerámica", "Corona", "pieza", "segun_estado", "corona_cuadrado"),
  h("CV", "CV", "Corona veneer", "Corona", "pieza", "segun_estado", "corona_cuadrado"),
  h("CJ", "CJ", "Corona jacket", "Corona", "pieza", "segun_estado", "corona_cuadrado"),
  // 5.3.29 Espigo-muñón / 5.3.30 Implante
  h("EM", null, "Espigo-muñón", "Espigo-muñón", "pieza", "segun_estado", "espigo", { adaptado: RAIZ }),
  h("IMP", "IMP", "Implante dental", "Implante", "pieza", "segun_estado"),
  // 5.3.31-35 Aparatos y prótesis
  h("AOF", null, "Aparato ortodóntico fijo", "Ortodoncia", "pieza", "segun_estado", "orto_fijo", { rango: true, rangoTipo: "tramo", adaptado: APICE }),
  h("AOR", null, "Aparato ortodóntico removible", "Ortodoncia", "pieza", "segun_estado", "orto_removible", { rango: true, rangoTipo: "tramo", adaptado: APICE }),
  h("PF", null, "Prótesis fija", "Prótesis", "pieza", "segun_estado", "protesis_fija", { rango: true, rangoTipo: "tramo", adaptado: APICE }),
  h("PR", null, "Prótesis removible", "Prótesis", "pieza", "segun_estado", "protesis_removible", { rango: true, rangoTipo: "tramo", adaptado: APICE }),
  h("PT", null, "Prótesis total", "Prótesis", "pieza", "segun_estado", "protesis_total", { rango: true, rangoTipo: "tramo" }),
  // 5.3.36 Tratamiento pulpar
  h("TC", "TC", "Tratamiento de conductos", "Tratamiento pulpar", "pieza", "segun_estado", "conducto", { adaptado: RAIZ }),
  h("PC", "PC", "Pulpectomía", "Tratamiento pulpar", "pieza", "segun_estado", "conducto", { adaptado: RAIZ }),
  h("PP", "PP", "Pulpotomía", "Tratamiento pulpar", "pieza", "segun_estado", "pulpotomia"),
  // 5.3.37 Transposición
  h("TRA", null, "Transposición", "Anomalías de posición", "pieza", "azul", "transposicion", { rango: true, rangoTipo: "adyacente" }),
];

export const HALLAZGO_POR_CODIGO: Record<string, HallazgoNts> = Object.fromEntries(HALLAZGOS_NTS.map((x) => [x.codigo, x]));

/** Texto que se escribe en el recuadro de la pieza. */
export function siglaVisible(def: HallazgoNts, zona?: string | null): string {
  void zona;
  return def.sigla ?? (def.dibujo === "sigla" ? def.codigo : "");
}

/** Estado forzado por la regla de color (null si el odontólogo debe elegir). */
export function estadoForzado(def: HallazgoNts): Estado | null {
  return def.regla === "azul" ? "bueno" : def.regla === "rojo" ? "malo" : null;
}

export function colorDeEstado(estado: Estado): Color {
  return estado === "bueno" ? "azul" : "rojo";
}

/** NTS 150 4.15: sólo existen estos dos colores. */
export function hex(color: Color): string {
  return color === "azul" ? AZUL : ROJO;
}

export const SUPERFICIES = [
  { clave: "V", nombre: "Vestibular" },
  { clave: "P", nombre: "Palatino" },
  { clave: "L", nombre: "Lingual" },
  { clave: "M", nombre: "Mesial" },
  { clave: "D", nombre: "Distal" },
  { clave: "O", nombre: "Oclusal" },
  { clave: "I", nombre: "Incisal" },
] as const;

export const CATEGORIAS: string[] = Array.from(new Set(HALLAZGOS_NTS.map((x) => x.categoria)));

/** Dibujos que ocupan la zona de la raíz (entre la corona y el número): el número se desplaza hacia afuera. */
export const DIBUJOS_RAIZ: readonly Dibujo[] = ["erupcion", "extruida", "intruida", "conducto", "espigo"];
/** Dibujos a nivel de ápices que recorren varias piezas: el número de CADA pieza del tramo se desplaza. */
export const DIBUJOS_APICE: readonly Dibujo[] = ["protesis_fija", "protesis_removible", "orto_fijo", "orto_removible"];
