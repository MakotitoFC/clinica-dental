import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { tienePermiso } from "@/lib/permisos";
import { ETIQUETA_ROL, MODULOS, ROLES } from "@/lib/roles";
import { ToastProvider } from "@/components/ui/Toast";
import { Cabecera } from "./Cabecera";
import { Sidebar } from "./Sidebar";

export default async function LayoutModulos({ children }: { children: React.ReactNode }) {
  const perfil = await requerirRol(...ROLES);
  const config = await obtenerConfiguracion();
  const items = MODULOS.filter((m) => m.roles.includes(perfil.rol) && (m.ruta !== "/pagos" || tienePermiso(config.permisos, perfil.rol, "pagos"))).map(({ ruta, nombre, icono }) => ({ ruta, nombre, icono }));

  /*
   * Estructura de pantalla: el contenedor mide exactamente el alto de la ventana y NO se desplaza.
   * El menú lateral (o la barra inferior en móvil) queda fijo y solo `main` tiene scroll propio.
   * En móvil, `main` descuenta la barra inferior (3.5rem). Al imprimir se libera el alto para que salgan todas las páginas.
   */
  return (
    <div className="flex h-dvh overflow-hidden bg-white print:block print:h-auto print:overflow-visible print:bg-white">
      <Sidebar marca={{ nombre: config.nombre, logoUrl: config.logo_url, direccion: config.direccion }} items={items} />
      <div className="flex h-[calc(100dvh-3.5rem)] min-w-0 flex-1 flex-col md:h-dvh print:block print:h-auto">
        <Cabecera items={items.map((i) => ({ ruta: i.ruta, nombre: i.nombre }))} nombre={`${perfil.nombres} ${perfil.apellidos}`.trim()} rol={ETIQUETA_ROL[perfil.rol]} />
        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain print:overflow-visible">
          <ToastProvider>{children}</ToastProvider>
        </main>
      </div>
    </div>
  );
}
