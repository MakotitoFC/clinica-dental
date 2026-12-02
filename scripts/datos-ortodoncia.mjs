#!/usr/bin/env node
/**
 * Crea UN paciente de demostración en tratamiento de ORTODONCIA (brackets), con un año de historial:
 *   primera consulta (solo informativa, sin cobro) → presentación del plan → preparación (limpieza, resinas, extracciones)
 *   → instalación de brackets (hace pocas semanas) → controles mensuales. El tratamiento dura 2 a 3 años: apenas empieza.
 * Incluye anamnesis por consulta, odontograma inicial (firmado) y de evolución, atenciones, diagnósticos CIE-10,
 * plan con presupuesto y mensualidad, recetas, exámenes, pagos y archivos.
 *
 *   npm run datos:ortodoncia
 *
 * Requiere las migraciones 010 a 014 aplicadas. Es información FICTICIA (DNI 70000020). Los archivos son imágenes
 * y un PDF de ejemplo, rotulados «EJEMPLO»: no son radiografías reales.
 * Para quitarlo: supabase/limpiar_demo.sql (el odontograma inicial firmado no se puede borrar desde la aplicación).
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import sharp from "sharp";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL, clave = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !clave) { console.error("Falta NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local"); process.exit(1); }
const db = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

const DNI = "70000020";
const ok = async (p, que) => { const { data, error } = await p; if (error) throw new Error(`${que}: ${error.message}`); return data; };
const ts = (fecha, hora = "16:00") => `${fecha}T${hora}:00-05:00`;

// ---------------------------------------------------------------- odontólogo y requisitos
const { data: odontologos } = await db.from("perfiles").select("id, nombres, apellidos").eq("rol", "odontologo").eq("activo", true).order("created_at");
if (!odontologos?.length) { console.error("No hay un odontólogo activo."); process.exit(1); }
const { data: auth } = await db.auth.admin.listUsers({ perPage: 1000 });
const correos = new Map((auth?.users ?? []).map((u) => [u.id, u.email]));
const doctor = odontologos.find((o) => !/\.test$/.test(correos.get(o.id) ?? "")) ?? odontologos[0];

const { data: tipos, error: eTipos } = await db.from("tipos_cita").select("codigo");
if (eTipos) { console.error("Falta aplicar las migraciones 010 a 014 (no existe tipos_cita)."); process.exit(1); }
const codigosTipo = new Set((tipos ?? []).map((t) => t.codigo));
for (const c of ["primera_consulta", "tratamiento", "ortodoncia", "control"]) {
  if (!codigosTipo.has(c)) { console.error(`Falta el tipo de cita «${c}» (Configuración → Tipos de cita).`); process.exit(1); }
}
const { data: existe } = await db.from("pacientes").select("id").eq("dni", DNI).maybeSingle();
if (existe) { console.error(`Ya existe el paciente (DNI ${DNI}). Bórrelo con supabase/limpiar_demo.sql antes de volver a generarlo.`); process.exit(1); }

// ---------------------------------------------------------------- archivos de ejemplo
async function imagenEjemplo(titulo, subtitulo, oscura = true) {
  const fondo = oscura ? "#0b1220" : "#eef2f6", texto = oscura ? "#cbd5e1" : "#334155";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="760">
    <defs><radialGradient id="g" cx="50%" cy="45%" r="60%"><stop offset="0" stop-color="${oscura ? "#334155" : "#ffffff"}"/><stop offset="1" stop-color="${fondo}"/></radialGradient></defs>
    <rect width="1400" height="760" fill="url(#g)"/>
    <path d="M250 430 C 400 250, 1000 250, 1150 430" fill="none" stroke="${texto}" stroke-width="3" stroke-dasharray="14 10" opacity=".5"/>
    <path d="M250 470 C 400 640, 1000 640, 1150 470" fill="none" stroke="${texto}" stroke-width="3" stroke-dasharray="14 10" opacity=".5"/>
    <text x="700" y="335" text-anchor="middle" font-family="Arial" font-size="46" font-weight="700" fill="${texto}">${titulo}</text>
    <text x="700" y="392" text-anchor="middle" font-family="Arial" font-size="26" fill="${texto}" opacity=".8">${subtitulo}</text>
    <text x="700" y="700" text-anchor="middle" font-family="Arial" font-size="24" font-weight="700" fill="#f59e0b">IMAGEN DE EJEMPLO · NO ES UN ESTUDIO REAL</text></svg>`;
  return sharp(Buffer.from(svg)).png().toBuffer();
}
function pdfEjemplo(lineas) {
  const texto = lineas.map((l, i) => `BT /F1 ${i === 0 ? 18 : 12} Tf 60 ${770 - i * 26} Td (${l.replace(/[()\\]/g, "")}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(texto)} >>\nstream\n${texto}\nendstream`, "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n", offs = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(pdf)); pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

let pacienteId = null, firmado = false;
const subidos = [];
try {
  // ------------------------------------------------------------ paciente (17 años: edad habitual para brackets)
  const pac = await ok(db.from("pacientes").insert({
    dni: DNI, nombres: "Valeria Sofía", apellido_paterno: "Cárdenas", apellido_materno: "Ríos", fecha_nacimiento: "2009-03-08", sexo: "F",
    celular: "987654320", correo: "valeria.cardenas@ejemplo.com", direccion: "Urb. Primavera Mz C Lt 12, Trujillo", created_at: ts("2025-11-10", "15:30"),
  }).select("id").single(), "paciente");
  pacienteId = pac.id;

  // ------------------------------------------------------------ anamnesis por consulta
  await ok(db.from("anamnesis").insert([
    { paciente_id: pacienteId, fecha: "2025-11-10", tipo: "primera_consulta", motivo: "Dientes apiñados; desea saber sobre brackets", registrado_por: doctor.id,
      alergias: null, antecedentes_medicos: "Sin enfermedades. Respiración bucal leve.", antecedentes_odontologicos: "Sin tratamientos previos. Limpieza hace 1 año.", medicamentos_actuales: null },
    { paciente_id: pacienteId, fecha: "2026-07-06", tipo: "ortodoncia", motivo: "Antes de instalar brackets", registrado_por: doctor.id,
      alergias: "Níquel (sospecha, no confirmada)", antecedentes_medicos: "Sin cambios desde la primera consulta.", antecedentes_odontologicos: "Preparación completada: limpieza, resinas y extracciones de 14 y 24.", medicamentos_actuales: null },
  ]), "anamnesis");

  // ------------------------------------------------------------ episodio y odontogramas
  const ep = await ok(db.from("episodios_tratamiento").insert({ paciente_id: pacienteId, fecha_inicio: "2025-11-10" }).select("id").single(), "episodio");
  const odos = await ok(db.from("odontogramas").insert([{ episodio_id: ep.id, tipo: "inicial" }, { episodio_id: ep.id, tipo: "evolucion" }]).select("id, tipo"), "odontogramas");
  const odoIni = odos.find((o) => o.tipo === "inicial").id, odoEvo = odos.find((o) => o.tipo === "evolucion").id;

  // ------------------------------------------------------------ atenciones y citas (11) + una cita próxima
  const AT = [
    { f: "2025-11-10", tipo: "primera_consulta", dur: 30, motivo: "Primera consulta: información sobre ortodoncia", actual: "Apiñamiento dentario; desea alinear sus dientes antes de terminar el colegio.", examen: "Apiñamiento anterior superior e inferior, 12 palatinizado, 22 vestibularizado, 32 lingualizado. Caries incipientes en 16 y 26.", obs: "Consulta informativa, sin cobro. Se indican radiografía panorámica, telerradiografía lateral y modelos de estudio." },
    { f: "2025-12-05", tipo: "control", dur: 30, motivo: "Entrega de resultados y presentación del plan", actual: null, examen: "Relación molar clase I con discrepancia de espacio. Se confirma indicación de ortodoncia fija con extracción de 14 y 24.", obs: "Se explica duración (24 a 30 meses), mensualidad referencial y fase de retención. Sin cobro." },
    { f: "2026-01-12", tipo: "tratamiento", dur: 45, motivo: "Profilaxis y destartraje", actual: null, examen: "Placa y cálculo leves; gingivitis marginal.", obs: "Se instruye higiene con cepillo ortodóntico." },
    { f: "2026-01-26", tipo: "tratamiento", dur: 30, motivo: "Restauración pieza 16", actual: null, examen: "16 con caries de esmalte oclusal.", obs: "Resina compuesta." },
    { f: "2026-02-09", tipo: "tratamiento", dur: 30, motivo: "Restauración pieza 26", actual: null, examen: "26 con caries de esmalte oclusal.", obs: "Resina compuesta." },
    { f: "2026-04-13", tipo: "tratamiento", dur: 60, motivo: "Extracción de premolares 14 y 24", actual: null, examen: "Premolares sin patología; extracción indicada por falta de espacio.", obs: "Exodoncias simples sin complicaciones. Indicaciones postoperatorias entregadas." },
    { f: "2026-06-15", tipo: "ortodoncia", dur: 45, motivo: "Preparación: modelos, fotografías y radiografía de control", actual: null, examen: "Espacios de extracción cicatrizados; encía sana.", obs: "Se toman registros finales para iniciar la instalación." },
    { f: "2026-07-06", tipo: "ortodoncia", dur: 90, motivo: "Instalación de brackets metálicos", actual: null, examen: "Brackets superiores e inferiores cementados, arco NiTi 0.014.", obs: "Inicio del tratamiento activo. Se entregan cera ortodóntica e indicaciones." },
    { f: "2026-08-03", tipo: "ortodoncia", dur: 30, motivo: "Control mensual 1", actual: "Molestia leve los primeros días, ya superada.", examen: "Alineación inicial; sin brackets sueltos.", obs: "Cambio de arco NiTi 0.016. Continuar higiene." },
    { f: "2026-09-07", tipo: "ortodoncia", dur: 30, motivo: "Control mensual 2", actual: null, examen: "Buena evolución del apiñamiento anterior.", obs: "Cambio de arco NiTi 0.018. Ligaduras renovadas." },
    { f: "2026-10-05", tipo: "ortodoncia", dur: 30, motivo: "Control mensual 3", actual: null, examen: "Nivelación en progreso; higiene aceptable.", obs: "Arco NiTi 0.016x0.022. Próximo control en 4 semanas." },
  ];
  const citaIds = [], atencionIds = [];
  const horaLibre = async (f, dur, tipo, motivo, estado) => {
    for (let h = 15 * 60; h <= 19 * 60; h += 30) {
      const hora = `${String(Math.floor(h / 60)).padStart(2, "0")}:${String(h % 60).padStart(2, "0")}:00`;
      const { data, error } = await db.from("citas").insert({ paciente_id: pacienteId, odontologo_id: doctor.id, fecha: f, hora_inicio: hora, duracion_min: dur, motivo, tipo, estado, created_at: ts(f, "09:00") }).select("id").single();
      if (!error) return data.id;
      if (error.code !== "23P01") throw new Error(`cita: ${error.message}`);
    }
    throw new Error(`No hay horario libre el ${f}`);
  };
  for (const a of AT) {
    const cita = await horaLibre(a.f, a.dur, a.tipo, a.motivo, "atendida");
    citaIds.push(cita);
    const at = await ok(db.from("atenciones").insert({
      episodio_id: ep.id, odontologo_id: doctor.id, cita_id: cita, fecha: ts(a.f), motivo_consulta: a.motivo,
      enfermedad_actual: a.actual, examen_clinico: a.examen, observaciones: a.obs,
    }).select("id").single(), "atención");
    atencionIds.push(at.id);
  }
  await horaLibre("2026-11-02", 30, "ortodoncia", "Control mensual 4", "confirmada");

  // ------------------------------------------------------------ diagnósticos (CIE-10)
  const DX = [
    [0, null, "K07.3", "Anomalía de la posición dentaria: apiñamiento", "presuntivo"],
    [0, 16, "K02.0", "Caries del esmalte, pieza 16", "presuntivo"],
    [0, 26, "K02.0", "Caries del esmalte, pieza 26", "presuntivo"],
    [1, null, "K07.3", "Apiñamiento dentario con discrepancia de espacio", "definitivo"],
    [2, null, "K05.1", "Gingivitis marginal", "definitivo"],
    [7, null, "Z46.4", "Colocación y ajuste de aparato ortodóntico", "definitivo"],
  ];
  const dxIds = {};
  for (const [i, pieza, cie10, descripcion, tipo] of DX) {
    const d = await ok(db.from("diagnosticos").insert({ atencion_id: atencionIds[i], pieza_fdi: pieza, cie10, descripcion, tipo }).select("id").single(), "diagnóstico");
    dxIds[`${i}:${pieza ?? cie10}`] = d.id;
  }

  // ------------------------------------------------------------ plan y presupuesto (ortodoncia con mensualidad)
  const plan = await ok(db.from("planes_tratamiento").insert({
    episodio_id: ep.id, estado: "en_curso", fecha: "2025-12-05", es_ortodoncia: true, mensualidad: 150, fase: "tratamiento",
    observaciones: "Ortodoncia fija con brackets metálicos y extracción de 14 y 24. Duración estimada: 24 a 30 meses, luego retención. La mensualidad de S/ 150 es referencial: puede pagarse por adelantado.",
  }).select("id").single(), "plan");
  const PROC = [
    ["Profilaxis y destartraje", null, [], 80, "culminado", "2026-01-12", dxIds["2:K05.1"]],
    ["Resina compuesta pieza 16", 16, ["O"], 120, "culminado", "2026-01-26", dxIds["0:16"]],
    ["Resina compuesta pieza 26", 26, ["O"], 120, "culminado", "2026-02-09", dxIds["0:26"]],
    ["Extracción simple pieza 14", 14, [], 100, "culminado", "2026-04-13", dxIds["1:K07.3"]],
    ["Extracción simple pieza 24", 24, [], 100, "culminado", "2026-04-13", dxIds["1:K07.3"]],
    ["Instalación de brackets metálicos (superior e inferior)", null, [], 1500, "culminado", "2026-07-06", dxIds["7:Z46.4"]],
    ["Controles mensuales de ortodoncia (24 meses)", null, [], 1800, "pendiente", null, dxIds["7:Z46.4"]],
    ["Retenedores superior e inferior", null, [], 500, "pendiente", null, null],
  ];
  const detalle = [];
  for (const [n, [procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, diagnostico_id]] of PROC.entries()) {
    const d = await ok(db.from("plan_tratamiento_detalle").insert({
      plan_id: plan.id, procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, diagnostico_id: diagnostico_id ?? null,
      created_at: new Date(Date.parse(ts("2025-12-05", "17:00")) + n * 1000).toISOString(),
    }).select("id").single(), "procedimiento");
    detalle.push(d.id);
  }

  // ------------------------------------------------------------ odontograma inicial (se firma al final)
  const H = (odontograma_id, pieza_fdi, codigo_nts, color, superficies = [], extra = {}) => ({
    odontograma_id, pieza_fdi, codigo_nts, color, estado: color === "rojo" ? "malo" : "bueno", superficies, autor_id: doctor.id, ...extra,
  });
  await ok(db.from("odontograma_hallazgos").insert([
    H(odoIni, 16, "CE", "rojo", ["O"], { fecha: "2025-11-10" }), H(odoIni, 26, "CE", "rojo", ["O"], { fecha: "2025-11-10" }),
    H(odoIni, 12, "POS_P", "azul", [], { fecha: "2025-11-10", descripcion: "Palatinizado" }), H(odoIni, 22, "POS_V", "azul", [], { fecha: "2025-11-10", descripcion: "Vestibularizado" }),
    H(odoIni, 32, "POS_L", "azul", [], { fecha: "2025-11-10", descripcion: "Lingualizado" }), H(odoIni, 42, "POS_V", "azul", [], { fecha: "2025-11-10" }),
    H(odoIni, 38, "I", "azul", [], { fecha: "2025-11-10", descripcion: "Tercer molar sin erupcionar" }), H(odoIni, 48, "I", "azul", [], { fecha: "2025-11-10", descripcion: "Tercer molar sin erupcionar" }),
  ]), "hallazgos iniciales");
  await ok(db.from("odontogramas").update({
    especificaciones: "Panorámica y telerradiografía lateral indicadas el 10/11/2025: terceros molares sin erupcionar (18, 28, 38 y 48 en formación).",
    observaciones: "Apiñamiento anterior con discrepancia de espacio: se planifica extracción de 14 y 24.",
  }).eq("id", odoIni), "textos del odontograma");

  // ------------------------------------------------------------ odontograma de evolución (solo lo culminado)
  await ok(db.from("odontograma_hallazgos").insert([
    H(odoEvo, 16, "R", "azul", ["O"], { fecha: "2026-01-26", plan_detalle_id: detalle[1] }),
    H(odoEvo, 26, "R", "azul", ["O"], { fecha: "2026-02-09", plan_detalle_id: detalle[2] }),
    H(odoEvo, 14, "AUS", "azul", [], { fecha: "2026-04-13", plan_detalle_id: detalle[3], descripcion: "Extraído por ortodoncia" }),
    H(odoEvo, 24, "AUS", "azul", [], { fecha: "2026-04-13", plan_detalle_id: detalle[4], descripcion: "Extraído por ortodoncia" }),
    H(odoEvo, 16, "AOF", "azul", [], { fecha: "2026-07-06", plan_detalle_id: detalle[5], pieza_fdi_fin: 26, descripcion: "Brackets superiores" }),
    H(odoEvo, 36, "AOF", "azul", [], { fecha: "2026-07-06", plan_detalle_id: detalle[5], pieza_fdi_fin: 46, descripcion: "Brackets inferiores" }),
  ]), "hallazgos de evolución");

  // ------------------------------------------------------------ recetas
  const RECETAS = [
    [5, "Ibuprofeno 400 mg", "1 tableta", "cada 8 horas", "2 días", "Tomar después de las comidas.", "Dieta blanda y fría las primeras 24 horas."],
    [5, "Clorhexidina 0.12 % (enjuague)", "15 ml", "cada 12 horas", "7 días", "No tragar.", null],
    [7, "Paracetamol 500 mg", "1 tableta", "cada 8 horas si hay molestia", "3 días", "Para la sensibilidad de los primeros días.", "Cera ortodóntica sobre los brackets que rocen; alimentos blandos la primera semana."],
    [7, "Cera ortodóntica", "1 trozo pequeño", "según necesidad", "30 días", "Aplicar sobre el bracket que lastime.", null],
  ];
  const porAt = new Map();
  for (const r of RECETAS) porAt.set(r[0], [...(porAt.get(r[0]) ?? []), r]);
  for (const [i, items] of porAt) {
    const rec = await ok(db.from("recetas").insert({ atencion_id: atencionIds[i], odontologo_id: doctor.id, fecha: AT[i].f, indicaciones_generales: items[0][6] }).select("id").single(), "receta");
    await ok(db.from("receta_detalle").insert(items.map((it) => ({ receta_id: rec.id, medicamento: it[1], dosis: it[2], frecuencia: it[3], duracion: it[4], indicaciones: it[5] }))), "detalle de receta");
  }

  // ------------------------------------------------------------ exámenes auxiliares
  const EX = [
    [0, "radiografia", "Panorámica", "informado", "Dentición permanente completa; gérmenes de terceros molares; sin lesiones periapicales."],
    [0, "radiografia", "Telerradiografía lateral con trazado cefalométrico", "informado", "Patrón esquelético clase I; incisivos inferiores levemente protruidos."],
    [0, "otro", "Modelos de estudio", "informado", "Discrepancia de espacio de 6 mm en el arco inferior y 5 mm en el superior."],
    [6, "otro", "Fotografías intra y extraorales de control", "realizado", null],
    [6, "radiografia", "Radiografía panorámica de control prequirúrgica", "informado", "Espacios de extracción cicatrizados; raíces paralelas."],
  ];
  for (const [i, tipo, descripcion, estado, informe] of EX) {
    await ok(db.from("examenes_auxiliares").insert({ atencion_id: atencionIds[i], tipo, descripcion, estado, fecha_indicacion: AT[i].f, informe }).select("id").single(), "examen");
  }

  // ------------------------------------------------------------ pagos (la primera consulta y los controles de diagnóstico no se cobran)
  const PAGOS = [
    [2, 80, "efectivo", "Profilaxis"], [3, 120, "efectivo", null], [4, 120, "yape_plin", null], [5, 200, "efectivo", "Dos extracciones"],
    [7, 300, "tarjeta", "Adelanto de brackets"], [8, 150, "yape_plin", "Mensualidad de ortodoncia"],
    [9, 150, "yape_plin", "Mensualidad de ortodoncia"], [10, 150, "efectivo", "Mensualidad de ortodoncia"],
  ];
  for (const [i, monto, medio_pago, observacion] of PAGOS) {
    await ok(db.from("pagos").insert({ paciente_id: pacienteId, plan_id: plan.id, cita_id: citaIds[i], monto, fecha: AT[i].f, medio_pago, observacion, registrado_por: doctor.id, created_at: ts(AT[i].f, "18:30") }), "pago");
  }

  // ------------------------------------------------------------ archivos (imágenes de ejemplo + PDF)
  const ARCH = [
    ["panoramica-2025-11-10.png", "image/png", "2025-11-10", "Radiografía panorámica inicial (imagen de ejemplo)", await imagenEjemplo("RADIOGRAFÍA PANORÁMICA", "10/11/2025 · Valeria Cárdenas")],
    ["telerradiografia-2025-11-10.png", "image/png", "2025-11-10", "Telerradiografía lateral (imagen de ejemplo)", await imagenEjemplo("TELERRADIOGRAFÍA LATERAL", "10/11/2025 · Valeria Cárdenas")],
    ["fotos-intraorales-2026-06-15.png", "image/png", "2026-06-15", "Fotografías intraorales previas a los brackets (imagen de ejemplo)", await imagenEjemplo("FOTOGRAFÍAS INTRAORALES", "15/06/2026 · antes de la instalación", false)],
    ["panoramica-control-2026-06-15.png", "image/png", "2026-06-15", "Panorámica de control (imagen de ejemplo)", await imagenEjemplo("PANORÁMICA DE CONTROL", "15/06/2026 · Valeria Cárdenas")],
    ["consentimiento-ortodoncia-2026-07-06.pdf", "application/pdf", "2026-07-06", "Consentimiento informado de ortodoncia (documento de ejemplo)",
      pdfEjemplo(["CONSENTIMIENTO INFORMADO - ORTODONCIA", "Documento de ejemplo, no tiene validez.", "", "Paciente: Valeria Sofia Cardenas Rios - DNI 70000020", "Tratamiento: ortodoncia fija con brackets metalicos.", "Duracion estimada: 24 a 30 meses, seguida de retencion.", "Fecha: 06/07/2026"])],
  ];
  for (const [k, [nombre, mime, fecha, descripcion, buffer]] of ARCH.entries()) {
    const id = randomUUID();
    const ruta = `${pacienteId}/${id}/${nombre}`;
    const { error: e1 } = await db.storage.from("archivos").upload(ruta, buffer, { contentType: mime, upsert: false });
    if (e1) throw new Error(`archivo (${nombre}): ${e1.message}`);
    subidos.push(ruta);
    await ok(db.from("archivos_paciente").insert({ id, paciente_id: pacienteId, nombre, descripcion, ruta, mime, tamano: buffer.length, subido_por: doctor.id, atencion_id: atencionIds[[0, 0, 6, 6, 7][k]], created_at: ts(fecha, "17:30") }), "archivo");
  }

  // ------------------------------------------------------------ al final: firma del odontograma inicial
  await ok(db.from("odontogramas").update({ estado: "firmado", firmado_por: doctor.id, firmado_en: ts("2025-11-10", "17:45") }).eq("id", odoIni), "firma del odontograma inicial");
  firmado = true;

  const cobrado = PAGOS.reduce((t, p) => t + p[1], 0), presupuesto = PROC.reduce((t, p) => t + p[3], 0);
  console.log(`Listo. Paciente: Valeria Sofía Cárdenas Ríos (DNI ${DNI}), 17 años, ortodoncia con brackets.`);
  console.log(`${AT.length} atenciones (primera consulta sin cobro), 2 anamnesis, odontograma inicial firmado y de evolución, ${EX.length} exámenes,`);
  console.log(`${RECETAS.length} medicamentos, ${ARCH.length} archivos de ejemplo, plan de S/ ${presupuesto} con mensualidad de S/ 150: cobrado S/ ${cobrado}, saldo S/ ${presupuesto - cobrado}.`);
  console.log("Próxima cita: 02/11/2026. Odontólogo: " + `${doctor.nombres} ${doctor.apellidos}`);
} catch (e) {
  console.error("No se pudo completar:", e.message);
  if (pacienteId && !firmado) {
    // Aún no se firmó nada: se deshace lo creado respetando las claves foráneas
    const { data: eps } = await db.from("episodios_tratamiento").select("id").eq("paciente_id", pacienteId);
    const epIds = (eps ?? []).map((x) => x.id);
    const { data: ats } = await db.from("atenciones").select("id").in("episodio_id", epIds);
    const atIds = (ats ?? []).map((x) => x.id);
    const { data: planes } = await db.from("planes_tratamiento").select("id").in("episodio_id", epIds);
    const { data: odl } = await db.from("odontogramas").select("id").in("episodio_id", epIds);
    if (subidos.length) await db.storage.from("archivos").remove(subidos);
    await db.from("archivos_paciente").delete().eq("paciente_id", pacienteId);
    await db.from("pagos").delete().eq("paciente_id", pacienteId);
    await db.from("odontograma_hallazgos").delete().in("odontograma_id", (odl ?? []).map((x) => x.id));
    await db.from("recetas").delete().in("atencion_id", atIds);
    await db.from("examenes_auxiliares").delete().in("atencion_id", atIds);
    await db.from("odontogramas").delete().in("episodio_id", epIds);
    await db.from("planes_tratamiento").delete().in("id", (planes ?? []).map((x) => x.id));
    await db.from("atenciones").delete().in("episodio_id", epIds);
    await db.from("citas").delete().eq("paciente_id", pacienteId);
    await db.from("episodios_tratamiento").delete().in("id", epIds);
    await db.from("anamnesis").delete().eq("paciente_id", pacienteId);
    await db.from("pacientes").delete().eq("id", pacienteId);
    console.error("Se deshizo lo creado.");
  }
  process.exit(1);
}
