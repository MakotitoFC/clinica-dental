#!/usr/bin/env node
/**
 * Registra el flujo clínico de los pacientes de demostración (DNI 71000001 a 71000010): citas, atención, diagnósticos,
 * plan de tratamiento con presupuesto, avance (procedimientos culminados) y pagos.
 *
 *   npm run datos:flujo
 *
 * No inventa hallazgos: los diagnósticos y procedimientos salen del odontograma inicial que cada paciente ya tiene,
 * y los precios del catálogo de tratamientos (Configuración). Es información FICTICIA para probar el sistema.
 * Es repetible: omite a quien ya tenga atenciones. Para quitarla: supabase/limpiar_demo.sql.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const db = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const ok = async (p, que) => { const { data, error } = await p; if (error) throw new Error(`${que}: ${error.message}`); return data; };
const ts = (fecha, hora = "12:00") => `${fecha}T${hora}:00-05:00`;

// ---------------------------------------------------------------- requisitos
const { data: odontologos } = await db.from("perfiles").select("id, nombres, apellidos").eq("rol", "odontologo").eq("activo", true).order("created_at");
if (!odontologos?.length) { console.error("No hay un odontólogo activo."); process.exit(1); }
const { data: auth } = await db.auth.admin.listUsers({ perPage: 1000 });
const correos = new Map((auth?.users ?? []).map((u) => [u.id, u.email]));
const doctor = odontologos.find((o) => !/\.test$/.test(correos.get(o.id) ?? "")) ?? odontologos[0];

const { data: catalogo, error: eCat } = await db.from("tratamientos").select("nombre, precio, duracion_min").eq("activo", true);
if (eCat || !catalogo?.length) { console.error("Falta el catálogo de tratamientos (migración 010 y supabase/tratamientos_demo.sql)."); process.exit(1); }
const trat = (nombre) => {
  const t = catalogo.find((x) => x.nombre === nombre);
  if (!t) throw new Error(`El catálogo no tiene «${nombre}». Créelo en Configuración → Tratamientos.`);
  return { nombre: t.nombre, costo: Number(t.precio), dur: t.duracion_min };
};
const { data: tiposCita } = await db.from("tipos_cita").select("codigo");
const codigos = new Set((tiposCita ?? []).map((t) => t.codigo));
for (const c of ["primera_consulta", "tratamiento", "control"]) if (!codigos.has(c)) { console.error(`Falta el tipo de cita «${c}».`); process.exit(1); }

// ---------------------------------------------------------------- reglas: hallazgo del odontograma → diagnóstico y procedimiento
const CORDALES = new Set([18, 28, 38, 48]);
const SUPERFICIE = { V: "vestibular", P: "palatina", L: "lingual", M: "mesial", D: "distal", O: "oclusal", I: "incisal" };
function regla(h) {
  const dec = h.pieza_fdi >= 51;
  const caries = { CE: ["K02.0", "Caries de esmalte"], CD: ["K02.1", "Caries de dentina"], CDP: ["K02.1", "Caries de dentina profunda"] }[h.codigo_nts];
  if (!caries) return null;
  const sup = (h.superficies ?? []).map((s) => SUPERFICIE[s]).filter(Boolean).join(", ");
  const dx = { pieza: h.pieza_fdi, cie10: caries[0], descripcion: `${caries[1]} en la pieza ${h.pieza_fdi}${sup ? ` (${sup})` : ""}`, tipo: "presuntivo" };
  if (CORDALES.has(h.pieza_fdi) && h.codigo_nts !== "CE") return { dx, proc: "Extracción de tercer molar (cordal)", pieza: h.pieza_fdi, sup: [] };
  return { dx, proc: dec ? "Ionómero de vidrio (por pieza)" : "Resina compuesta (por pieza)", pieza: h.pieza_fdi, sup: h.superficies ?? [] };
}

// ---------------------------------------------------------------- agenda
const BLOQUES = [[8 * 60, 13 * 60], [16 * 60, 20 * 60]];
const hhmm = (m) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}:00`;
async function agendar(pacienteId, fecha, dur, tipo, motivo, estado, desde = 8 * 60) {
  for (const [ini, fin] of BLOQUES) {
    for (let m = Math.max(ini, desde); m + dur <= fin; m += 15) {
      const { data, error } = await db.from("citas").insert({
        paciente_id: pacienteId, odontologo_id: doctor.id, fecha, hora_inicio: hhmm(m), duracion_min: dur, motivo, tipo, estado, created_at: ts(fecha, "08:00"),
      }).select("id").single();
      if (!error) return { id: data.id, hora: hhmm(m).slice(0, 5) };
      if (error.code !== "23P01") throw new Error(`cita: ${error.message}`);
    }
  }
  throw new Error(`No hay horario libre el ${fecha}`);
}

// Próxima cita de cada paciente (esta semana y la siguiente, para que el calendario se vea ocupado) y medio de pago
const PROXIMA = ["2026-10-29", "2026-10-30", "2026-11-02", "2026-11-02", "2026-11-03", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-05", "2026-11-06"];
const MEDIOS = ["efectivo", "yape_plin", "tarjeta", "efectivo", "yape_plin"];

const { data: pacientes } = await db.from("pacientes")
  .select(`id, dni, nombres, apellido_paterno, anamnesis ( motivo, tipo ),
    episodios_tratamiento ( id, estado, fecha_inicio, odontogramas ( tipo, odontograma_hallazgos ( id, codigo_nts, pieza_fdi, superficies ) ), atenciones ( id ) )`)
  .gte("dni", "71000001").lte("dni", "71000010").order("dni");

let hechos = 0, omitidos = [];
for (const [n, p] of (pacientes ?? []).entries()) {
  const ep = p.episodios_tratamiento.find((e) => e.estado === "activo" && e.odontogramas.some((o) => o.tipo === "inicial" && o.odontograma_hallazgos.length));
  if (!ep) { omitidos.push(`${p.dni} (sin odontograma inicial en un episodio activo)`); continue; }
  if (p.episodios_tratamiento.some((e) => e.atenciones.length)) { omitidos.push(`${p.dni} (ya tiene atenciones)`); continue; }
  const nombre = `${p.nombres.split(" ")[0]} ${p.apellido_paterno}`;
  const inicio = String(ep.fecha_inicio).slice(0, 10);
  const hallazgos = ep.odontogramas.find((o) => o.tipo === "inicial").odontograma_hallazgos;
  const reglas = hallazgos.map(regla).filter(Boolean);
  const motivo = p.anamnesis.find((a) => a.tipo === "primera_consulta")?.motivo ?? "Primera consulta";
  const creadas = [];
  try {
    // 1) Primera consulta (sin cobro) → atención con diagnósticos
    const c1 = await agendar(p.id, inicio, 30, "primera_consulta", motivo, "atendida", 8 * 60 + n * 30);
    creadas.push(["cita", c1.id]);
    const at = await ok(db.from("atenciones").insert({
      episodio_id: ep.id, odontologo_id: doctor.id, cita_id: c1.id, fecha: ts(inicio, c1.hora), motivo_consulta: motivo,
      examen_clinico: reglas.length ? "Evaluación clínica y revisión del odontograma inicial." : "Sin lesiones que requieran tratamiento inmediato; control preventivo.",
      observaciones: reglas.length ? "Se explica el plan de tratamiento y su presupuesto. La primera consulta no se cobra." : "La primera consulta no se cobra.",
    }).select("id").single(), "atención");
    creadas.push(["atencion", at.id]);

    if (reglas.length === 0) {
      // Solo control preventivo: se propone profilaxis y flúor del catálogo
      reglas.push({ proc: "Profilaxis y destartraje", pieza: null, sup: [] }, { proc: "Aplicación de flúor", pieza: null, sup: [] });
    }
    const dxIds = new Map();
    for (const r of reglas.filter((x) => x.dx)) {
      const d = await ok(db.from("diagnosticos").insert({ atencion_id: at.id, pieza_fdi: r.dx.pieza, cie10: r.dx.cie10, descripcion: r.dx.descripcion, tipo: r.dx.tipo }).select("id").single(), "diagnóstico");
      dxIds.set(r, d.id);
    }

    // 2) Plan con presupuesto del catálogo
    const avanza = n % 3 !== 2; // a dos de cada tres pacientes ya se les hizo el primer procedimiento
    const plan = await ok(db.from("planes_tratamiento").insert({
      episodio_id: ep.id, estado: avanza ? "en_curso" : "aprobado", fecha: inicio,
      observaciones: "Plan generado a partir del odontograma inicial (datos de demostración).",
    }).select("id").single(), "plan");
    const detalle = [];
    for (const [k, r] of reglas.entries()) {
      const t = trat(r.proc);
      const culminado = avanza && k === 0;
      const d = await ok(db.from("plan_tratamiento_detalle").insert({
        plan_id: plan.id, procedimiento: t.nombre, pieza_fdi: r.pieza, superficies: r.sup, costo: t.costo, estado: culminado ? "culminado" : "pendiente",
        fecha_culminacion: culminado ? "2026-10-13" : null, diagnostico_id: dxIds.get(r) ?? null, created_at: new Date(Date.parse(ts(inicio, "17:00")) + k * 1000).toISOString(),
      }).select("id").single(), "procedimiento");
      detalle.push({ id: d.id, ...t, culminado });
    }

    // 3) Tratamiento ya realizado: cita atendida y pago (a veces solo un adelanto)
    if (avanza) {
      const t0 = detalle[0];
      const c2 = await agendar(p.id, "2026-10-13", t0.dur, "tratamiento", t0.nombre, "atendida", 8 * 60 + n * 30);
      creadas.push(["cita", c2.id]);
      await ok(db.from("atenciones").insert({
        episodio_id: ep.id, odontologo_id: doctor.id, cita_id: c2.id, fecha: ts("2026-10-13", c2.hora), motivo_consulta: t0.nombre,
        observaciones: "Procedimiento culminado sin complicaciones.",
      }), "atención de tratamiento");
      const monto = n % 2 === 0 ? t0.costo : Math.max(10, Math.round(t0.costo / 2));
      await ok(db.from("pagos").insert({
        paciente_id: p.id, plan_id: plan.id, cita_id: c2.id, monto, fecha: "2026-10-13", medio_pago: MEDIOS[n % MEDIOS.length],
        observacion: monto < t0.costo ? "Adelanto" : null, registrado_por: doctor.id, created_at: ts("2026-10-13", "18:30"),
      }), "pago");
    }

    // 4) Próxima cita (pendiente de atender)
    const pend = detalle.find((d) => !d.culminado);
    if (pend) {
      const confirmada = n % 2 === 0;
      await agendar(p.id, PROXIMA[n], pend.dur, "tratamiento", pend.nombre, confirmada ? "confirmada" : "programada", n % 2 === 0 ? 9 * 60 : 16 * 60 + 30);
    }
    hechos++;
    console.log(`✔ ${nombre}: ${reglas.length} procedimiento(s), próxima cita ${pend ? PROXIMA[n] : "—"}`);
  } catch (e) {
    console.error(`✘ ${nombre}: ${e.message} (se deshace)`);
    const ats = creadas.filter(([t]) => t === "atencion").map(([, id]) => id);
    const { data: pl } = await db.from("planes_tratamiento").select("id").eq("episodio_id", ep.id);
    await db.from("pagos").delete().eq("paciente_id", p.id);
    await db.from("plan_tratamiento_detalle").delete().in("plan_id", (pl ?? []).map((x) => x.id));
    await db.from("planes_tratamiento").delete().eq("episodio_id", ep.id);
    await db.from("atenciones").delete().eq("episodio_id", ep.id); // borra sus diagnósticos en cascada
    await db.from("citas").delete().eq("paciente_id", p.id).in("estado", ["atendida", "programada", "confirmada"]).neq("tipo", "ortodoncia");
    void ats;
  }
}
console.log(`\nListo: ${hechos} paciente(s) con flujo clínico.${omitidos.length ? ` Omitidos: ${omitidos.join("; ")}.` : ""}`);
