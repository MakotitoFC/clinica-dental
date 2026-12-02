import { requerirRol } from "@/lib/auth";
import { ROLES_OPERATIVOS } from "@/lib/roles";

/** Documentos imprimibles: sin menú lateral, para mostrarse dentro del visor (modal) o imprimirse. */
export default async function LayoutDocumentos({ children }: { children: React.ReactNode }) {
  await requerirRol(...ROLES_OPERATIVOS);
  return <div className="min-h-dvh bg-white">{children}</div>;
}
