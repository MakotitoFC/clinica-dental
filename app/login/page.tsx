import { obtenerConfiguracion } from "@/lib/configuracion";
import { nombreCorto } from "@/lib/formato";
import { FormularioLogin } from "./formulario";
import { PanelMarca } from "./PanelMarca";

export default async function PaginaLogin() {
  const config = await obtenerConfiguracion();
  const nombre = nombreCorto(config.nombre);

  return (
    <main className="grid min-h-dvh bg-white md:grid-cols-2">
      <PanelMarca nombre={nombre} logoUrl={config.logo_url} />

      <section className="flex items-center justify-center px-6 py-10 sm:px-12">
        <div className="w-full max-w-sm">
          {/* marca compacta solo en pantallas pequeñas (el panel lateral está oculto) */}
          <div className="mb-8 flex items-center gap-3 md:hidden">
            {config.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={config.logo_url} alt="" className="h-11 w-11 object-contain" />
            )}
            <span className="text-[17px] font-bold text-slate-900">{nombre}</span>
          </div>

          <h1 className="text-[30px] font-bold leading-tight text-slate-800">Iniciar sesión</h1>
          <p className="mt-2 text-[13.5px] text-slate-500">
            ¿No tiene una cuenta? <strong className="font-semibold text-marca-700">Comuníquese con el administrador</strong> para solicitar su acceso.
          </p>

          <div className="mt-8">
            <FormularioLogin />
          </div>

          <p className="mt-8 text-center text-[12px] text-slate-400">Sistema odontológico · {nombre}</p>
        </div>
      </section>
    </main>
  );
}
