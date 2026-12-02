import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { ROLES_OPERATIVOS } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { CalendarioCitas } from "./CalendarioCitas";

export default async function PaginaCitas() {
  const perfil = await requerirRol(...ROLES_OPERATIVOS);
  const config = await obtenerConfiguracion();
  const supabase = await createClient();
  const { data } = await supabase.from("perfiles").select("id, nombres, apellidos").eq("rol", "odontologo").eq("activo", true).order("nombres");
  const { data: tipos } = await supabase.from("tipos_cita").select("codigo, nombre, cobra, color").eq("activo", true).order("orden");
  const odontologos = (data ?? []).map((p) => ({ id: p.id as string, nombre: `${p.nombres} ${p.apellidos}`.trim() }));

  return <CalendarioCitas horario={config.horario} consultorio={config.nombre} duracionDefecto={config.duracion_cita_defecto} odontologos={odontologos} tiposCita={tipos ?? []} usuarioId={perfil.id} esOdontologo={perfil.rol === "odontologo"} />;
}
