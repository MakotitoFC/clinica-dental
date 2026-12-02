import { redirect } from "next/navigation";
import { requerirRol } from "@/lib/auth";
import { ROLES, rutaInicial } from "@/lib/roles";

export default async function Inicio() {
  const perfil = await requerirRol(...ROLES);
  redirect(rutaInicial(perfil.rol));
}
