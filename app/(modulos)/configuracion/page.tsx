import { ChevronRight } from "lucide-react";
import { requerirRol } from "@/lib/auth";
import { obtenerConfiguracion } from "@/lib/configuracion";
import { ROLES } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { listarUsuarios } from "../usuarios/actions";
import { GestionUsuarios } from "../usuarios/GestionUsuarios";
import { ConfiguracionVista } from "./ConfiguracionVista";
import { NavConfiguracion, SECCIONES, type SeccionConfig } from "./NavConfiguracion";
import { MetodosPagoSeccion, TiposCitaSeccion, TratamientosSeccion } from "./CatalogosConfig";
import { PermisosPorRol } from "./PermisosPorRol";

export default async function PaginaConfiguracion({ searchParams }: { searchParams: Promise<{ seccion?: string }> }) {
  const perfil = await requerirRol(...ROLES);
  const esAdministrador = perfil.rol === "administrador";
  const { seccion: pedida } = await searchParams;

  const validas = SECCIONES.flatMap((g) => g.items).filter((i) => !i.soloAdmin || esAdministrador);
  const actual = validas.find((i) => i.id === pedida) ?? validas[0];
  const seccion: SeccionConfig = actual.id;

  const config = await obtenerConfiguracion();
  let contenido: React.ReactNode;

  if (seccion === "tiposcita") {
    const supabase = await createClient();
    const { data } = await supabase.from("tipos_cita").select("codigo, nombre, cobra, color, icono, activo").order("orden");
    contenido = <TiposCitaSeccion tipos={data ?? []} puedeEditar={esAdministrador} />;
  } else if (seccion === "metodos") {
    const supabase = await createClient();
    const { data } = await supabase.from("metodos_pago").select("codigo, nombre, activo").order("orden").order("nombre");
    contenido = <MetodosPagoSeccion metodos={data ?? []} puedeEditar={esAdministrador} />;
  } else if (seccion === "tratamientos") {
    const supabase = await createClient();
    const { data } = await supabase.from("tratamientos").select("id, nombre, precio, duracion_min, color, activo").order("nombre");
    contenido = <TratamientosSeccion tratamientos={(data ?? []).map((t) => ({ ...t, precio: Number(t.precio) }))} puedeEditar={esAdministrador || perfil.rol === "odontologo"} />;
  } else if (seccion === "permisos") {
    contenido = <PermisosPorRol inicial={config.permisos} puedeEditar={esAdministrador} />;
  } else if (seccion === "equipo") {
    const equipo = await listarUsuarios();
    contenido = equipo.ok
      ? <GestionUsuarios inicial={equipo.datos} yoId={perfil.id} />
      : <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-700">{equipo.error}</p>;
  } else {
    // Datos que no están en la caché compartida (los lee el propio usuario, con RLS)
    const supabase = await createClient();
    const { data: fila } = await supabase
      .from("configuracion_centro")
      .select("ruc, direccion, ciudad, telefono, correo, mensaje_pie_recibo, firma_path")
      .eq("id", 1)
      .maybeSingle();

    // La firma es privada: solo el odontólogo obtiene un enlace temporal (5 min) para verla
    let firmaUrl: string | null = null;
    if (seccion === "firma" && perfil.rol === "odontologo" && fila?.firma_path) {
      const { data } = await supabase.storage.from("firmas").createSignedUrl(fila.firma_path, 300);
      firmaUrl = data?.signedUrl ?? null;
    }

    contenido = (
      <ConfiguracionVista
        seccion={seccion}
        rol={perfil.rol}
        migrada={config.migrada}
        inicial={{
          razon_social: config.razon_social,
          nombre_comercial: config.nombre_comercial ?? "",
          ruc: fila?.ruc ?? "",
          direccion: fila?.direccion ?? "",
          ciudad: fila?.ciudad ?? "",
          telefono: fila?.telefono ?? "",
          correo: fila?.correo ?? "",
          mensaje_pie_recibo: fila?.mensaje_pie_recibo ?? "",
          duracion_cita_defecto: config.duracion_cita_defecto,
        }}
        logoUrl={config.logo_personalizado ? config.logo_url : null}
        logoPorDefecto={config.logo_url}
        tieneFirma={config.tiene_firma}
        firmaUrl={firmaUrl}
        firmaNombre={config.firma_nombre ?? ""}
        horario={config.horario}
      />
    );
  }

  return (
    <div className="flex min-h-full flex-col md:flex-row">
      <NavConfiguracion activa={seccion} esAdministrador={esAdministrador} />
      <div className="min-w-0 flex-1 space-y-5 p-4 sm:p-6">
        <nav aria-label="Ruta" className="flex items-center gap-1.5 text-[14px]">
          <span className="text-slate-500">Configuración</span>
          <ChevronRight size={14} className="text-slate-300" aria-hidden />
          <strong className="font-bold text-slate-900">{actual.nombre}</strong>
        </nav>
        <div className="max-w-3xl">{contenido}</div>
      </div>
    </div>
  );
}
