"use client";

import { CalendarDays, ChevronLeft, EllipsisVertical, LayoutDashboard, LogOut, X, ScrollText, Settings, Smile, UserCog, Users, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cerrarSesion } from "@/app/login/actions";
import { nombreCorto } from "@/lib/formato";
import type { IconoModulo } from "@/lib/roles";

const ICONOS: Record<IconoModulo, LucideIcon> = {
  inicio: LayoutDashboard, calendar: CalendarDays, users: Users, wallet: Wallet, usuarios: UserCog, auditoria: ScrollText, config: Settings,
};
const CLAVE_COLAPSO = "mego:sidebar-colapsado";

export interface ItemMenu {
  ruta: string;
  nombre: string;
  icono: IconoModulo;
}

export interface MarcaCentro {
  nombre: string;
  logoUrl: string | null;
  direccion?: string | null;
}

const GRUPO: Record<IconoModulo, string> = {
  inicio: "Clínica", calendar: "Clínica", users: "Clínica", wallet: "Finanzas", auditoria: "Sistema", config: "Sistema", usuarios: "Sistema",
};

function Marca({ colapsado, marca }: { colapsado: boolean; marca: MarcaCentro }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      {marca.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={marca.logoUrl} alt="" className="h-9 w-9 shrink-0 rounded-xl object-contain" />
      ) : (
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-marca-600 text-white">
          <Smile size={20} strokeWidth={2.2} />
        </span>
      )}
      {!colapsado && (
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-[13.5px] font-bold text-slate-900" title={marca.nombre}>{nombreCorto(marca.nombre)}</span>
          <span className="block truncate text-[10.5px] font-medium text-slate-400">Sistema odontológico</span>
        </span>
      )}
    </div>
  );
}

export function Sidebar({ items, marca }: { items: ItemMenu[]; marca: MarcaCentro }) {
  const pathname = usePathname();
  const [colapsado, setColapsado] = useState(false);
  const [mas, setMas] = useState(false);
  const principales = items.slice(0, 3); //  barra inferior: 3 accesos + «Más»
  const secundarios = items.slice(3);

  useEffect(() => {
    try {
      setColapsado(localStorage.getItem(CLAVE_COLAPSO) === "1");
    } catch {}
  }, []);

  function alternar() {
    setColapsado((c) => {
      try {
        localStorage.setItem(CLAVE_COLAPSO, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }

  useEffect(() => { setMas(false); }, [pathname]);
  useEffect(() => {
    if (!mas) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setMas(false);
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [mas]);

  const activo = (ruta: string) => pathname === ruta || pathname.startsWith(ruta + "/");

  return (
    <>
      {/* Escritorio / tablet */}
      <aside
        className={`no-imprimir hidden h-full shrink-0 flex-col border-r border-slate-200 bg-white transition-[width] duration-200 md:flex ${
          colapsado ? "w-[68px]" : "w-56"
        }`}
      >
        <div className={`flex h-16 shrink-0 items-center border-b border-slate-200 ${colapsado ? "justify-center" : "justify-between px-3"}`}>
          {colapsado ? (
            <button onClick={alternar} aria-label="Expandir menú" title="Expandir menú" className="rounded-xl hover:bg-slate-50">
              <Marca colapsado marca={marca} />
            </button>
          ) : (
            <>
              <Marca colapsado={false} marca={marca} />
              <button onClick={alternar} aria-label="Colapsar menú"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-50 hover:text-slate-700">
                <ChevronLeft size={16} />
              </button>
            </>
          )}
        </div>

        <nav className="flex-1 overflow-y-auto py-3">
          {items.map((it, k) => {
            const Icono = ICONOS[it.icono];
            const on = activo(it.ruta);
            const grupo = GRUPO[it.icono];
            const nuevoGrupo = k === 0 || GRUPO[items[k - 1].icono] !== grupo;
            return (
              <div key={it.ruta}>
                {nuevoGrupo && (colapsado
                  ? (k > 0 && <div className="mx-4 my-2 border-t border-slate-100" />)
                  : <p className="px-5 pb-1 pt-3 text-[10.5px] font-semibold uppercase tracking-wider text-slate-400">{grupo}</p>)}
                <Link href={it.ruta} title={colapsado ? it.nombre : undefined} aria-current={on ? "page" : undefined}
                  className={`mx-2.5 mb-0.5 flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-[13px] font-medium transition-colors ${
                    colapsado ? "justify-center" : ""
                  } ${on ? "bg-marca-50 font-semibold text-marca-700" : "text-slate-500 hover:bg-slate-50 hover:text-slate-900"}`}>
                  <Icono size={18} className="shrink-0" />
                  {!colapsado && <span className="truncate">{it.nombre}</span>}
                </Link>
              </div>
            );
          })}
        </nav>

        <div className="shrink-0 border-t border-slate-200 p-2">
          <form action={cerrarSesion}>
            <button title="Cerrar sesión"
              className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13px] font-medium text-slate-500 hover:bg-slate-50 hover:text-red-600 ${colapsado ? "justify-center" : ""}`}>
              <LogOut size={17} className="shrink-0" />
              {!colapsado && "Cerrar sesión"}
            </button>
          </form>
        </div>
      </aside>

      {/* Móvil y tablet vertical: barra inferior con 3 accesos y «Más» (el resto de módulos y cerrar sesión) */}
      <nav className="no-imprimir fixed inset-x-0 bottom-0 z-30 flex h-14 items-stretch border-t border-slate-200 bg-white md:hidden">
        {principales.map((it) => {
          const Icono = ICONOS[it.icono];
          const on = activo(it.ruta);
          return (
            <Link key={it.ruta} href={it.ruta} aria-current={on ? "page" : undefined}
              className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ${on ? "text-marca-700" : "text-slate-500"}`}>
              <Icono size={19} />
              {it.nombre}
            </Link>
          );
        })}
        <button type="button" onClick={() => setMas(true)} aria-haspopup="dialog" aria-expanded={mas}
          className={`flex flex-1 flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium ${secundarios.some((it) => activo(it.ruta)) ? "text-marca-700" : "text-slate-500"}`}>
          <EllipsisVertical size={19} />
          Más
        </button>
      </nav>

      {mas && (
        <div className="no-imprimir fixed inset-0 z-40 flex items-end md:hidden">
          <div className="absolute inset-0 bg-slate-900/30 backdrop-blur-sm" onClick={() => setMas(false)} aria-hidden />
          <div role="dialog" aria-modal="true" aria-label="Más opciones" className="relative w-full rounded-t-3xl bg-white px-5 pb-6 pt-2.5 shadow-2xl">
            <span className="mx-auto mb-3 block h-1 w-10 rounded-full bg-slate-200" aria-hidden />
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-[16px] font-bold text-slate-900">Más opciones</h2>
              <button type="button" onClick={() => setMas(false)} aria-label="Cerrar"
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"><X size={18} /></button>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {secundarios.map((it) => {
                const Icono = ICONOS[it.icono];
                const on = activo(it.ruta);
                return (
                  <Link key={it.ruta} href={it.ruta} aria-current={on ? "page" : undefined}
                    className={`flex flex-col items-center gap-2 rounded-2xl border px-2 py-4 text-[12px] font-semibold ${on ? "border-marca-300 bg-marca-50 text-marca-700" : "border-slate-200 bg-slate-50 text-slate-700"}`}>
                    <Icono size={20} />
                    <span className="text-center leading-tight">{it.nombre}</span>
                  </Link>
                );
              })}
              <form action={cerrarSesion} className="contents">
                <button className="flex flex-col items-center gap-2 rounded-2xl border border-red-100 bg-red-50 px-2 py-4 text-[12px] font-semibold text-red-600">
                  <LogOut size={20} />
                  <span className="text-center leading-tight">Cerrar sesión</span>
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
