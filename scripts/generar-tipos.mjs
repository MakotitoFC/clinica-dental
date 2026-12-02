#!/usr/bin/env node
/**
 * Genera types/database.ts a partir del esquema REAL de su proyecto de Supabase
 * (documento OpenAPI que publica PostgREST), en el mismo formato que
 * `supabase gen types typescript`.
 *
 *   npm run types:supabase
 *
 * Usa NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY de .env.local (la clave solo se usa
 * en su equipo para leer el esquema). Vuelva a ejecutarlo cada vez que cambie schema.sql.
 *
 * Alternativa oficial (requiere `npx supabase login`):
 *   npx supabase gen types typescript --project-id <ID> --schema public > types/database.ts
 */
import { readFileSync, writeFileSync } from "node:fs";

// ── Lo que el documento OpenAPI no informa ───────────────────────────────────
const VISTAS = ["v_saldo_plan", "v_saldo_paciente"];
/** Columnas FK con UNIQUE (relación 1 a 1: PostgREST las devuelve como objeto y no como arreglo). */
const FK_UNICAS = ["planes_tratamiento.episodio_id", "anamnesis.paciente_id"];
/** Columnas GENERATED ALWAYS (no se pueden insertar ni actualizar). */
const GENERADAS = ["pagos.numero_recibo", "auditoria.id"];
/** Retorno de las funciones (OpenAPI no lo incluye). */
const RETORNOS = { crear_receta: "string", crear_examen: "string", rol_actual: "string" };

const env = Object.fromEntries(
  readFileSync(new URL("../.env.local", import.meta.url), "utf8")
    .split(/\r?\n/).filter((l) => l.includes("=") && !l.startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const clave = env.SUPABASE_SERVICE_ROLE_KEY;
const res = await fetch(`${env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/`, {
  headers: { apikey: clave, Authorization: `Bearer ${clave}`, Accept: "application/openapi+json" },
});
if (!res.ok) { console.error("No se pudo leer el esquema:", res.status); process.exit(1); }
const api = await res.json();

function tsDe(p) {
  const f = (p.format ?? "").toLowerCase();
  if (p.type === "array" || f.endsWith("[]")) {
    const base = f.endsWith("[]") ? { format: f.slice(0, -2), type: undefined } : (p.items ?? {});
    return `${tsDe(base)}[]`;
  }
  if (["jsonb", "json"].includes(f)) return "Json";
  if (p.type === "boolean" || f === "boolean") return "boolean";
  if (p.type === "integer" || p.type === "number" || /^(int|numeric|real|double|smallint|bigint|decimal|float)/.test(f)) return "number";
  return "string";
}

const col = (nombre) => (/^[a-z_][a-z0-9_]*$/i.test(nombre) ? nombre : JSON.stringify(nombre));
const FK_RE = /<fk table='([^']+)' column='([^']+)'\/>/;

const tablas = {};
for (const [nombre, def] of Object.entries(api.definitions)) {
  const requeridas = new Set(def.required ?? []);
  tablas[nombre] = Object.entries(def.properties).map(([c, p]) => {
    const fk = FK_RE.exec(p.description ?? "");
    return {
      c, ts: tsDe(p), nulo: !requeridas.has(c), conDefault: p.default !== undefined,
      generada: GENERADAS.includes(`${nombre}.${c}`),
      fk: fk ? { tabla: fk[1], columna: fk[2] } : null,
    };
  });
}

const fila = (cols) => cols.map((x) => `          ${col(x.c)}: ${x.ts}${x.nulo ? " | null" : ""}`).join("\n");
const insertar = (cols) => cols.map((x) => {
  if (x.generada) return `          ${col(x.c)}?: never`;
  return `          ${col(x.c)}${x.nulo || x.conDefault ? "?" : ""}: ${x.ts}${x.nulo ? " | null" : ""}`;
}).join("\n");
const actualizar = (cols) => cols.map((x) => (x.generada ? `          ${col(x.c)}?: never` : `          ${col(x.c)}?: ${x.ts}${x.nulo ? " | null" : ""}`)).join("\n");

function relaciones(nombre, cols) {
  return cols.filter((x) => x.fk).map((x) => `          {
            foreignKeyName: "${nombre}_${x.c}_fkey"
            columns: ["${x.c}"]
            isOneToOne: ${FK_UNICAS.includes(`${nombre}.${x.c}`)}
            referencedRelation: "${x.fk.tabla}"
            referencedColumns: ["${x.fk.columna}"]
          }`).join(",\n");
}

const nombresTabla = Object.keys(tablas).filter((n) => !VISTAS.includes(n)).sort();
const bloqueTablas = nombresTabla.map((n) => {
  const rel = relaciones(n, tablas[n]);
  return `      ${n}: {
        Row: {
${fila(tablas[n])}
        }
        Insert: {
${insertar(tablas[n])}
        }
        Update: {
${actualizar(tablas[n])}
        }
        Relationships: [${rel ? `\n${rel}\n        ` : ""}]
      }`;
}).join("\n");

const bloqueVistas = VISTAS.filter((v) => tablas[v]).map((v) => `      ${v}: {
        Row: {
${tablas[v].map((x) => `          ${col(x.c)}: ${x.ts} | null`).join("\n")}
        }
        Relationships: []
      }`).join("\n");

const bloqueFunciones = Object.entries(api.paths).filter(([r]) => r.startsWith("/rpc/")).map(([r, def]) => {
  const nombre = r.slice(5);
  const esq = def.post?.parameters?.find((p) => p.in === "body")?.schema;
  const props = esq?.properties ?? {};
  const req = new Set(esq?.required ?? []);
  const args = Object.keys(props).length
    ? `{\n${Object.entries(props).map(([a, p]) => `          ${col(a)}${req.has(a) ? "" : "?"}: ${tsDe(p)}`).join("\n")}\n        }`
    : "never";
  return `      ${nombre}: {
        Args: ${args}
        Returns: ${RETORNOS[nombre] ?? "unknown"}
      }`;
}).join("\n");

const salida = `/**
 * GENERADO por scripts/generar-tipos.mjs a partir del esquema de Supabase. No editar a mano:
 * ejecute \`npm run types:supabase\` cuando cambie supabase/schema.sql.
 */
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  public: {
    Tables: {
${bloqueTablas}
    }
    Views: {
${bloqueVistas}
    }
    Functions: {
${bloqueFunciones}
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

type TablasPublicas = Database["public"]["Tables"]
export type Tables<T extends keyof TablasPublicas> = TablasPublicas[T]["Row"]
export type TablesInsert<T extends keyof TablasPublicas> = TablasPublicas[T]["Insert"]
export type TablesUpdate<T extends keyof TablasPublicas> = TablasPublicas[T]["Update"]
`;
writeFileSync(new URL("../types/database.ts", import.meta.url), salida);
console.log(`types/database.ts generado: ${nombresTabla.length} tablas, ${VISTAS.length} vistas, ${Object.keys(api.paths).filter((r) => r.startsWith("/rpc/")).length} funciones.`);
