import { requerirRol } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { BuscadorPacientes } from "../pacientes/buscador";

export default async function PaginaClinica() {
  await requerirRol("odontologo");
  const supabase = await createClient();
  const { data } = await supabase
    .from("pacientes")
    .select("id, dni, nombres, apellido_paterno, apellido_materno, celular, activo")
    .eq("activo", true)
    .order("created_at", { ascending: false })
    .limit(30);

  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Revisión clínica</h1>
        <p className="text-sm text-slate-600">
          Seleccione un paciente para registrar atenciones, diagnósticos, plan de tratamiento, recetas, exámenes auxiliares y odontograma.
        </p>
      </div>
      <BuscadorPacientes inicial={data ?? []} sufijoEnlace="?tab=atenciones" />
    </section>
  );
}
