import { redirect } from "next/navigation";

/** La gestión del equipo vive ahora en Configuración. */
export default function PaginaUsuarios() {
  redirect("/configuracion");
}
