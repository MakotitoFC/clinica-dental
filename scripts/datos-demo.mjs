#!/usr/bin/env node
/**
 * Crea UN paciente de demostración con un historial clínico completo y coherente con las reglas del sistema:
 * 10 atenciones (con sus citas), diagnósticos con CIE-10, plan de tratamiento con presupuesto, odontograma inicial
 * firmado y odontograma de evolución (solo procedimientos culminados), recetas, exámenes auxiliares y 10 pagos.
 *
 *   npm run datos:demo
 *
 * Es información FICTICIA para probar y mostrar el sistema (el paciente se identifica por el DNI 70000010).
 * Usa SUPABASE_SERVICE_ROLE_KEY de .env.local; ejecútelo solo en un entorno de pruebas.
 * Ojo: el odontograma inicial firmado es inalterable por diseño (NTS 150), así que el paciente no se puede borrar
 * desde la aplicación; para quitarlo use supabase/limpiar_demo.sql en el SQL Editor.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL, clave = env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !clave) { console.error("Falta NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY en .env.local"); process.exit(1); }
const db = createClient(url, clave, { auth: { persistSession: false, autoRefreshToken: false } });

const DNI = "70000010";
const ok = async (p, que) => { const { data, error } = await p; if (error) throw new Error(`${que}: ${error.message}`); return data; };

// ---------------------------------------------------------------- odontólogo (el único del consultorio)
const { data: odontologos } = await db.from("perfiles").select("id, nombres, apellidos").eq("rol", "odontologo").eq("activo", true).order("created_at");
if (!odontologos?.length) { console.error("No hay un odontólogo activo. Cree uno primero (Configuración → Equipo)."); process.exit(1); }
const { data: auth } = await db.auth.admin.listUsers({ perPage: 1000 });
const correos = new Map((auth?.users ?? []).map((u) => [u.id, u.email]));
const doctor = odontologos.find((o) => !/\.test$/.test(correos.get(o.id) ?? "")) ?? odontologos[0];

const { data: existe } = await db.from("pacientes").select("id").eq("dni", DNI).maybeSingle();
if (existe) { console.error(`Ya existe el paciente demo (DNI ${DNI}). Para volver a generarlo, bórrelo con supabase/limpiar_demo.sql.`); process.exit(1); }

let pacienteId = null, firmado = false;
const ts = (fecha, hora = "16:00") => `${fecha}T${hora}:00-05:00`;

try {
  // ------------------------------------------------------------ paciente y anamnesis
  const pac = await ok(db.from("pacientes").insert({
    dni: DNI, nombres: "Rodrigo Alonso", apellido_paterno: "Paredes", apellido_materno: "Quispe",
    fecha_nacimiento: "1991-03-14", sexo: "M", celular: "987654310", correo: "rodrigo.paredes@ejemplo.com",
    direccion: "Jr. Bolívar 245, Trujillo", created_at: ts("2026-01-12", "15:40"),
  }).select("id").single(), "paciente");
  pacienteId = pac.id;

  await ok(db.from("anamnesis").insert({
    paciente_id: pacienteId, alergias: "Penicilina", antecedentes_medicos: "Hipertensión arterial controlada",
    antecedentes_odontologicos: "Última limpieza hace 3 años. Bruxismo nocturno.", medicamentos_actuales: "Losartán 50 mg",
  }), "anamnesis");

  // ------------------------------------------------------------ episodio + odontogramas
  const ep = await ok(db.from("episodios_tratamiento").insert({ paciente_id: pacienteId, fecha_inicio: "2026-01-12" }).select("id").single(), "episodio");
  const odos = await ok(db.from("odontogramas").insert([
    { episodio_id: ep.id, tipo: "inicial" }, { episodio_id: ep.id, tipo: "evolucion" },
  ]).select("id, tipo"), "odontogramas");
  const odoIni = odos.find((o) => o.tipo === "inicial").id, odoEvo = odos.find((o) => o.tipo === "evolucion").id;

  // ------------------------------------------------------------ atenciones y citas (10)
  const AT = [
    { f: "2026-01-12", dur: 45, motivo: "Dolor al masticar y revisión general", actual: "Dolor espontáneo en molar inferior derecho desde hace 2 semanas, que aumenta con lo frío.", examen: "Caries múltiples; 46 con sensibilidad a la percusión; fractura coronaria en 11; resto radicular en 24.", obs: "Se indican radiografía panorámica y periapical del 46. Paciente alérgico a penicilina." },
    { f: "2026-01-26", dur: 30, motivo: "Profilaxis y destartraje", actual: "Sangrado de encías al cepillarse.", examen: "Cálculo supragingival generalizado, gingivitis leve.", obs: "Se enseña técnica de cepillado." },
    { f: "2026-02-09", dur: 30, motivo: "Restauración pieza 16", actual: null, examen: "16 con caries de dentina oclusal.", obs: "Resina compuesta con anestesia local." },
    { f: "2026-02-23", dur: 45, motivo: "Restauración pieza 26", actual: null, examen: "26 con caries mesio-oclusal.", obs: "Resina compuesta; sensibilidad leve postoperatoria esperable." },
    { f: "2026-03-16", dur: 60, motivo: "Tratamiento de conductos pieza 46", actual: "Persiste el dolor en 46.", examen: "46 con pulpitis irreversible; radiografía confirma compromiso pulpar.", obs: "Conductometría y obturación en una sesión. Se receta azitromicina por alergia a penicilina." },
    { f: "2026-04-13", dur: 60, motivo: "Corona en pieza 46", actual: null, examen: "46 endodonciado, cementación de corona metal cerámica.", obs: "Se verifica oclusión; control en 3 meses." },
    { f: "2026-05-11", dur: 30, motivo: "Restauración estética pieza 11", actual: "Molestia estética por fractura antigua.", examen: "Fractura coronaria en 11 sin compromiso pulpar.", obs: "Resina compuesta V-I, color A2." },
    { f: "2026-06-08", dur: 45, motivo: "Extracción de resto radicular 24", actual: null, examen: "24 con remanente radicular no restaurable.", obs: "Exodoncia simple sin complicaciones; indicaciones postoperatorias." },
    { f: "2026-07-13", dur: 30, motivo: "Restauración pieza 36", actual: null, examen: "36 con caries de dentina oclusal.", obs: "Resina compuesta." },
    { f: "2026-08-17", dur: 60, motivo: "Blanqueamiento dental", actual: "Desea mejorar el color de los dientes.", examen: "Cambio de color generalizado, sin lesiones activas.", obs: "Blanqueamiento en consultorio, una sesión; se receta gel desensibilizante." },
  ];
  const citaIds = [], atencionIds = [];
  for (const a of AT) {
    let cita = null;
    for (let h = 16 * 60; h <= 19 * 60 && !cita; h += 30) {
      const hora = `${String(Math.floor(h / 60)).padStart(2, "0")}:${String(h % 60).padStart(2, "0")}:00`;
      const { data, error } = await db.from("citas").insert({
        paciente_id: pacienteId, odontologo_id: doctor.id, fecha: a.f, hora_inicio: hora, duracion_min: a.dur,
        motivo: a.motivo, estado: "atendida", created_at: ts(a.f, "09:00"),
      }).select("id").single();
      if (!error) cita = data.id;
      else if (error.code !== "23P01") throw new Error(`cita: ${error.message}`); // 23P01 = se superpone con otra cita: probar más tarde
    }
    if (!cita) throw new Error(`No se encontró horario libre para la cita del ${a.f}`);
    citaIds.push(cita);
    const at = await ok(db.from("atenciones").insert({
      episodio_id: ep.id, odontologo_id: doctor.id, cita_id: cita, fecha: ts(a.f), motivo_consulta: a.motivo,
      enfermedad_actual: a.actual, examen_clinico: a.examen, observaciones: a.obs,
    }).select("id").single(), "atención");
    atencionIds.push(at.id);
  }

  // ------------------------------------------------------------ diagnósticos
  const DX = [
    [0, 16, "K02.1", "Caries de la dentina, pieza 16", "presuntivo"],
    [0, 26, "K02.0", "Caries del esmalte, pieza 26", "presuntivo"],
    [0, 36, "K02.1", "Caries de la dentina, pieza 36", "presuntivo"],
    [0, 46, "K04.0", "Pulpitis en pieza 46", "presuntivo"],
    [0, 11, "S02.5", "Fractura de diente, pieza 11", "presuntivo"],
    [0, 24, "K08.3", "Raíz dental retenida, pieza 24", "presuntivo"],
    [0, 47, "K02.0", "Caries del esmalte, pieza 47", "presuntivo"],
    [0, null, "K03.6", "Depósitos (cálculo) sobre los dientes", "definitivo"],
    [0, null, "K03.7", "Cambio de color de los tejidos duros del diente", "presuntivo"],
    [4, 46, "K04.0", "Pulpitis irreversible, pieza 46", "definitivo"],
    [7, 24, "K08.3", "Raíz dental retenida, pieza 24", "definitivo"],
  ];
  const dxIds = {};
  for (const [i, pieza, cie10, descripcion, tipo] of DX) {
    const d = await ok(db.from("diagnosticos").insert({ atencion_id: atencionIds[i], pieza_fdi: pieza, cie10, descripcion, tipo }).select("id").single(), "diagnóstico");
    if (i === 0) dxIds[`${pieza ?? cie10}`] = d.id;
  }

  // ------------------------------------------------------------ plan de tratamiento y presupuesto
  const plan = await ok(db.from("planes_tratamiento").insert({
    episodio_id: ep.id, estado: "en_curso", fecha: "2026-01-12", observaciones: "Plan integral: rehabilitar piezas con caries, tratar el 46 y resolver el resto radicular del 24.",
  }).select("id").single(), "plan");
  const PROC = [
    ["Profilaxis y destartraje", null, [], 80, "culminado", "2026-01-26", dxIds["K03.6"]],
    ["Resina compuesta pieza 16", 16, ["O"], 150, "culminado", "2026-02-09", dxIds["16"]],
    ["Resina compuesta pieza 26", 26, ["M", "O"], 180, "culminado", "2026-02-23", dxIds["26"]],
    ["Tratamiento de conductos pieza 46", 46, [], 450, "culminado", "2026-03-16", dxIds["46"]],
    ["Corona metal cerámica pieza 46", 46, [], 600, "culminado", "2026-04-13", dxIds["46"]],
    ["Resina compuesta pieza 11", 11, ["V", "I"], 160, "culminado", "2026-05-11", dxIds["11"]],
    ["Extracción simple pieza 24", 24, [], 120, "culminado", "2026-06-08", dxIds["24"]],
    ["Resina compuesta pieza 36", 36, ["O"], 150, "culminado", "2026-07-13", dxIds["36"]],
    ["Blanqueamiento dental en consultorio", null, [], 350, "culminado", "2026-08-17", dxIds["K03.7"]],
    ["Resina compuesta pieza 47", 47, ["O"], 150, "pendiente", null, dxIds["47"]],
    ["Control y profilaxis final", null, [], 80, "pendiente", null, null],
  ];
  const detalle = [];
  for (const [n, [procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, diagnostico_id]] of PROC.entries()) {
    const d = await ok(db.from("plan_tratamiento_detalle").insert({
      plan_id: plan.id, procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion, diagnostico_id: diagnostico_id ?? null,
      created_at: new Date(Date.parse(ts("2026-01-12", "17:00")) + n * 1000).toISOString(),
    }).select("id").single(), "procedimiento");
    detalle.push(d.id);
  }

  // ------------------------------------------------------------ odontograma inicial (hallazgos del primer examen)
  const H = (odontograma_id, pieza_fdi, codigo_nts, color, superficies = [], extra = {}) => ({
    odontograma_id, pieza_fdi, codigo_nts, color, estado: color === "rojo" ? "malo" : "bueno", superficies, autor_id: doctor.id, ...extra,
  });
  await ok(db.from("odontograma_hallazgos").insert([
    H(odoIni, 16, "CD", "rojo", ["O"], { fecha: "2026-01-12" }),
    H(odoIni, 26, "CE", "rojo", ["M", "O"], { fecha: "2026-01-12" }),
    H(odoIni, 36, "CD", "rojo", ["O"], { fecha: "2026-01-12" }),
    H(odoIni, 46, "CDP", "rojo", ["O", "D"], { fecha: "2026-01-12" }),
    H(odoIni, 47, "CE", "rojo", ["O"], { fecha: "2026-01-12" }),
    H(odoIni, 11, "FRA", "rojo", [], { zona: "corona", fecha: "2026-01-12", descripcion: "Fractura del borde incisal" }),
    H(odoIni, 24, "RR", "rojo", [], { fecha: "2026-01-12" }),
    H(odoIni, 18, "AUS", "azul", [], { fecha: "2026-01-12" }),
    H(odoIni, 28, "AUS", "azul", [], { fecha: "2026-01-12" }),
    H(odoIni, 38, "AUS", "azul", [], { fecha: "2026-01-12" }),
    H(odoIni, 48, "AUS", "azul", [], { fecha: "2026-01-12" }),
  ]), "hallazgos iniciales");
  await ok(db.from("odontogramas").update({
    especificaciones: "Radiografía panorámica y periapical de la pieza 46 indicadas el 12/01/2026. Cordales (18, 28, 38 y 48) ausentes.",
    observaciones: "Paciente con bruxismo nocturno; se sugiere placa de relajación al terminar el tratamiento.",
  }).eq("id", odoIni), "textos del odontograma");

  // ------------------------------------------------------------ odontograma de evolución (solo lo culminado)
  await ok(db.from("odontograma_hallazgos").insert([
    H(odoEvo, 16, "R", "azul", ["O"], { fecha: "2026-02-09", plan_detalle_id: detalle[1] }),
    H(odoEvo, 26, "R", "azul", ["M", "O"], { fecha: "2026-02-23", plan_detalle_id: detalle[2] }),
    H(odoEvo, 46, "TC", "azul", [], { fecha: "2026-03-16", plan_detalle_id: detalle[3] }),
    H(odoEvo, 46, "CMC", "azul", [], { fecha: "2026-04-13", plan_detalle_id: detalle[4] }),
    H(odoEvo, 11, "R", "azul", ["V", "I"], { fecha: "2026-05-11", plan_detalle_id: detalle[5] }),
    H(odoEvo, 24, "AUS", "azul", [], { fecha: "2026-06-08", plan_detalle_id: detalle[6], descripcion: "Extracción de resto radicular" }),
    H(odoEvo, 36, "R", "azul", ["O"], { fecha: "2026-07-13", plan_detalle_id: detalle[7] }),
  ]), "hallazgos de evolución");

  // ------------------------------------------------------------ recetas (sin penicilinas: el paciente es alérgico)
  const RECETAS = [
    [3, "Ibuprofeno 400 mg", "1 tableta", "cada 8 horas", "2 días", "Tomar después de las comidas.", null],
    [4, "Azitromicina 500 mg", "1 tableta", "cada 24 horas", "3 días", "Antibiótico sin penicilina por alergia registrada.", "Evitar alimentos muy fríos o calientes hasta nueva indicación."],
    [4, "Ibuprofeno 400 mg", "1 tableta", "cada 8 horas", "3 días", "Tomar después de las comidas.", null],
    [4, "Paracetamol 500 mg", "1 tableta", "cada 6 horas si hay dolor", "3 días", null, null],
    [5, "Ibuprofeno 400 mg", "1 tableta", "cada 8 horas", "2 días", "Solo si hay molestia.", null],
    [7, "Ibuprofeno 400 mg", "1 tableta", "cada 8 horas", "3 días", "Tomar después de las comidas.", "No enjuagar con fuerza las primeras 24 horas; dieta blanda y fría."],
    [7, "Clorhexidina 0.12 % (enjuague)", "15 ml", "cada 12 horas", "7 días", "No tragar.", null],
    [9, "Gel desensibilizante de nitrato de potasio", "aplicar una capa fina", "cada noche", "7 días", "En cubeta o con cepillo suave.", "Evitar café, vino tinto y tabaco por 48 horas."],
  ];
  const porAt = new Map();
  for (const r of RECETAS) porAt.set(r[0], [...(porAt.get(r[0]) ?? []), r]);
  for (const [i, items] of porAt) {
    const rec = await ok(db.from("recetas").insert({
      atencion_id: atencionIds[i], odontologo_id: doctor.id, fecha: AT[i].f, indicaciones_generales: items[0][6],
    }).select("id").single(), "receta");
    await ok(db.from("receta_detalle").insert(items.map((it) => ({
      receta_id: rec.id, medicamento: it[1], dosis: it[2], frecuencia: it[3], duracion: it[4], indicaciones: it[5],
    }))), "detalle de receta");
  }

  // ------------------------------------------------------------ exámenes auxiliares
  const EX = [
    [0, "radiografia", "Panorámica", "informado", [], "Ausencia de cordales; lesiones cariosas en 16, 26, 36, 46 y 47; resto radicular en 24."],
    [0, "radiografia", "Periapical de 46", "informado", [46], "Caries profunda con compromiso pulpar; ligero ensanchamiento del espacio del ligamento periodontal."],
    [4, "radiografia", "Periapical de control de 46", "informado", [46], "Obturación de conductos a nivel apical, sin sobreobturación."],
    [7, "radiografia", "Periapical de 24", "realizado", [24], null],
  ];
  for (const [i, tipo, descripcion, estado, piezas, informe] of EX) {
    const e = await ok(db.from("examenes_auxiliares").insert({
      atencion_id: atencionIds[i], tipo, descripcion, estado, fecha_indicacion: AT[i].f, informe,
    }).select("id").single(), "examen");
    if (piezas.length) await ok(db.from("examen_auxiliar_piezas").insert(piezas.map((p) => ({ examen_id: e.id, pieza_fdi: p }))), "piezas del examen");
  }

  // ------------------------------------------------------------ pagos (10)
  const PAGOS = [[100, "efectivo", "Adelanto del tratamiento"], [80, "efectivo", null], [150, "yape_plin", null], [180, "yape_plin", null], [300, "tarjeta", "A cuenta del tratamiento de conductos"],
    [300, "transferencia", "A cuenta de la corona"], [160, "efectivo", null], [120, "efectivo", null], [150, "yape_plin", null], [350, "tarjeta", null]];
  for (const [i, [monto, medio_pago, observacion]] of PAGOS.entries()) {
    await ok(db.from("pagos").insert({
      paciente_id: pacienteId, plan_id: plan.id, cita_id: citaIds[i], monto, fecha: AT[i].f, medio_pago, observacion, registrado_por: doctor.id,
      created_at: ts(AT[i].f, "18:00"),
    }), "pago");
  }

  // ------------------------------------------------------------ próximas citas
  for (const [fecha, motivo, dur] of [["2026-10-26", "Restauración pieza 47", 30], ["2026-11-09", "Control y profilaxis final", 30]]) {
    for (let h = 16 * 60; h <= 19 * 60; h += 30) {
      const hora = `${String(Math.floor(h / 60)).padStart(2, "0")}:${String(h % 60).padStart(2, "0")}:00`;
      const { error } = await db.from("citas").insert({ paciente_id: pacienteId, odontologo_id: doctor.id, fecha, hora_inicio: hora, duracion_min: dur, motivo, estado: "confirmada" });
      if (!error) break;
      if (error.code !== "23P01") throw new Error(`cita futura: ${error.message}`);
    }
  }

  // ------------------------------------------------------------ al final: firma del odontograma inicial (queda inalterable)
  await ok(db.from("odontogramas").update({ estado: "firmado", firmado_por: doctor.id, firmado_en: ts("2026-01-12", "17:30") }).eq("id", odoIni), "firma del odontograma inicial");
  firmado = true;

  console.log(`Listo. Paciente demo: Rodrigo Alonso Paredes Quispe (DNI ${DNI}).`);
  console.log("10 atenciones, 11 diagnósticos, plan con 11 procedimientos (9 culminados), odontograma inicial firmado y de evolución,");
  console.log("8 medicamentos en 5 recetas, 4 exámenes y 10 pagos (S/ 1,890 de S/ 2,470). Odontólogo: " + `${doctor.nombres} ${doctor.apellidos}`);
} catch (e) {
  console.error("No se pudo completar:", e.message);
  if (pacienteId && !firmado) {
    // Aún no se firmó nada: se deshace lo creado (el orden respeta las claves foráneas)
    const { data: eps } = await db.from("episodios_tratamiento").select("id").eq("paciente_id", pacienteId);
    const epIds = (eps ?? []).map((x) => x.id);
    const { data: ats } = await db.from("atenciones").select("id").in("episodio_id", epIds);
    const atIds = (ats ?? []).map((x) => x.id);
    const { data: planes } = await db.from("planes_tratamiento").select("id").in("episodio_id", epIds);
    const plIds = (planes ?? []).map((x) => x.id);
    await db.from("pagos").delete().eq("paciente_id", pacienteId);
    const { data: odl } = await db.from("odontogramas").select("id").in("episodio_id", epIds);
    await db.from("odontograma_hallazgos").delete().in("odontograma_id", (odl ?? []).map((x) => x.id));
    await db.from("recetas").delete().in("atencion_id", atIds);
    await db.from("examenes_auxiliares").delete().in("atencion_id", atIds);
    await db.from("odontogramas").delete().in("episodio_id", epIds);
    await db.from("planes_tratamiento").delete().in("id", plIds);
    await db.from("atenciones").delete().in("episodio_id", epIds);
    await db.from("citas").delete().eq("paciente_id", pacienteId);
    await db.from("episodios_tratamiento").delete().in("id", epIds);
    await db.from("anamnesis").delete().eq("paciente_id", pacienteId);
    await db.from("pacientes").delete().eq("id", pacienteId);
    console.error("Se deshizo lo creado.");
  }
  process.exit(1);
}
