import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { tienePermiso } from "@/lib/permisos";
import { ListaPacientes } from "./ListaPacientes";
import { NuevoPaciente } from "./NuevoPaciente";
import { listarPacientes } from "./actions";

export default async function PaginaPacientes({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const perfil = await requerirRol("administrador", "asistente", "odontologo");
  const { q } = await searchParams;
  const busqueda = (q ?? "").slice(0, 80);
  const pacientes = await listarPacientes(busqueda);
  const config = await obtenerConfiguracion();

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-6">
      <ListaPacientes key={busqueda} terminoInicial={busqueda} puedeEliminar={tienePermiso(config.permisos, perfil.rol, "eliminar_pacientes")} inicial={pacientes} accion={<NuevoPaciente puedeAnamnesis={perfil.rol === "odontologo"} />} />
    </div>
  );
}
