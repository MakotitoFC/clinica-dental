import { z } from "zod";

const vacioANull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);

export const esquemaPaciente = z.object({
  dni: z.string().trim().regex(/^\d{8}$/, "El DNI debe tener 8 dígitos"),
  nombres: z.string().trim().min(1, "Ingrese los nombres").max(100),
  apellido_paterno: z.string().trim().min(1, "Ingrese el apellido paterno").max(60),
  apellido_materno: z.preprocess(vacioANull, z.string().trim().max(60).nullable()),
  fecha_nacimiento: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Ingrese la fecha de nacimiento")
    .refine((f) => f <= new Date().toISOString().slice(0, 10), "La fecha no puede ser futura"),
  sexo: z.enum(["F", "M"], { error: "Seleccione el sexo" }),
  direccion: z.preprocess(vacioANull, z.string().trim().max(200).nullable()),
  celular: z.preprocess(vacioANull, z.string().trim().regex(/^9\d{8}$/, "El celular debe tener 9 dígitos y empezar con 9").nullable()),
  correo: z.preprocess(vacioANull, z.string().trim().email("Correo no válido").max(120).nullable()),
});

export type DatosPaciente = z.infer<typeof esquemaPaciente>;

export const esquemaAnamnesis = z.object({
  tipo: z.string().trim().min(1, "Seleccione el tipo de consulta").max(30).default("primera_consulta"),
  motivo: z.preprocess(vacioANull, z.string().trim().max(300).nullable()),
  antecedentes_medicos: z.preprocess(vacioANull, z.string().trim().max(2000).nullable()),
  alergias: z.preprocess(vacioANull, z.string().trim().max(1000).nullable()),
  medicamentos_actuales: z.preprocess(vacioANull, z.string().trim().max(1000).nullable()),
  antecedentes_odontologicos: z.preprocess(vacioANull, z.string().trim().max(2000).nullable()),
});
