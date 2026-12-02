import { Building2, CalendarCheck, Clock, CreditCard, ImagePlus, ShieldCheck, Signature, Stethoscope, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";

export type SeccionConfig = "general" | "logo" | "horario" | "tiposcita" | "metodos" | "tratamientos" | "firma" | "permisos" | "equipo";

export const SECCIONES: { grupo: string; items: { id: SeccionConfig; nombre: string; icono: LucideIcon; soloAdmin?: boolean }[] }[] = [
  { grupo: "Consultorio", items: [
    { id: "general", nombre: "General", icono: Building2 },
    { id: "logo", nombre: "Logo", icono: ImagePlus },
    { id: "horario", nombre: "Horario de atención", icono: Clock },
    { id: "tiposcita", nombre: "Tipos de cita", icono: CalendarCheck },
    { id: "metodos", nombre: "Métodos de pago", icono: CreditCard },
    { id: "tratamientos", nombre: "Tratamientos", icono: Stethoscope },
  ] },
  { grupo: "Documentos", items: [
    { id: "firma", nombre: "Firma del odontólogo", icono: Signature },
  ] },
  { grupo: "Acceso", items: [
    { id: "permisos", nombre: "Permisos por rol", icono: ShieldCheck },
    { id: "equipo", nombre: "Miembros del equipo", icono: Users, soloAdmin: true },
  ] },
];

/** Menú secundario de Configuración (columna izquierda en escritorio, pestañas con scroll en móvil). */
export function NavConfiguracion({ activa, esAdministrador }: { activa: SeccionConfig; esAdministrador: boolean }) {
  return (
    <aside className="shrink-0 border-b border-slate-200 bg-white md:sticky md:top-0 md:h-[calc(100dvh-4rem)] md:w-60 md:self-start md:overflow-y-auto md:border-b-0 md:border-r">
      <h2 className="hidden px-6 pb-3 pt-6 text-[15px] font-bold text-slate-900 md:block">Configuración</h2>
      <nav aria-label="Secciones de configuración" className="no-scrollbar flex gap-1 overflow-x-auto px-3 py-2 md:block md:space-y-4 md:px-3 md:py-0 md:pb-6">
        {SECCIONES.map((g) => {
          const items = g.items.filter((i) => !i.soloAdmin || esAdministrador);
          if (items.length === 0) return null;
          return (
            <div key={g.grupo} className="flex gap-1 md:block md:space-y-0.5">
              <p className="hidden px-3 pb-1 pt-1 text-[11px] font-semibold text-slate-400 md:block">{g.grupo}</p>
              {items.map(({ id, nombre, icono: Icono }) => {
                const on = id === activa;
                return (
                  <Link key={id} href={`/configuracion?seccion=${id}`} aria-current={on ? "page" : undefined}
                    className={`flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${
                      on ? "bg-slate-100 font-semibold text-slate-900" : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"}`}>
                    <Icono size={16} className="shrink-0" /> {nombre}
                  </Link>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
}
