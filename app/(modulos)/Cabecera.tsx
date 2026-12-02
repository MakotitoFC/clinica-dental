"use client";

import { Bell, BellRing, Moon, RefreshCw, Search, Sun } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { obtenerNotificaciones, type Notificacion } from "./notificaciones";

const CLAVE_TEMA = "mego:tema";
const VIGENCIA_MS = 2 * 60 * 1000;

function aplicarTema(oscuro: boolean) {
  if (oscuro) document.documentElement.setAttribute("data-tema", "oscuro");
  else document.documentElement.removeAttribute("data-tema");
}

function BotonTema() {
  const [oscuro, setOscuro] = useState(false);
  useEffect(() => {
    let guardado = false;
    try { guardado = localStorage.getItem(CLAVE_TEMA) === "oscuro"; } catch {}
    setOscuro(guardado);
    aplicarTema(guardado);
    return () => document.documentElement.removeAttribute("data-tema"); // fuera de las vistas internas (login) siempre claro
  }, []);

  function alternar() {
    const nuevo = !oscuro;
    setOscuro(nuevo);
    aplicarTema(nuevo);
    try { localStorage.setItem(CLAVE_TEMA, nuevo ? "oscuro" : "claro"); } catch {}
  }

  return (
    <button type="button" onClick={alternar} aria-label={oscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"} title={oscuro ? "Modo claro" : "Modo oscuro"}
      className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
      {oscuro ? <Sun size={18} /> : <Moon size={18} />}
    </button>
  );
}

/**
 * Campana: los avisos se piden una vez al cargar el sistema y al abrirla si pasaron más de 2 minutos
 * (o con el botón de actualizar). No hay consultas periódicas en segundo plano.
 */
function Campana() {
  const [abierta, setAbierta] = useState(false);
  const [avisos, setAvisos] = useState<Notificacion[] | null>(null);
  const [error, setError] = useState(false);
  const [pendiente, iniciar] = useTransition();
  const ultima = useRef(0);
  const caja = useRef<HTMLDivElement>(null);

  const cargar = useCallback(() => {
    iniciar(async () => {
      try { setAvisos(await obtenerNotificaciones()); setError(false); ultima.current = Date.now(); }
      catch { setError(true); }
    });
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  useEffect(() => {
    if (!abierta) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierta(false); };
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setAbierta(false);
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierta]);

  function alternar() {
    if (!abierta && Date.now() - ultima.current > VIGENCIA_MS) cargar();
    setAbierta((a) => !a);
  }

  const n = avisos?.length ?? 0;
  return (
    <div ref={caja} className="relative">
      <button type="button" onClick={alternar} aria-label="Notificaciones" aria-expanded={abierta} title="Notificaciones"
        className="relative flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800">
        {n > 0 ? <BellRing size={18} /> : <Bell size={18} />}
        {n > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500" />}
      </button>
      {abierta && (
        <div className="absolute right-0 top-11 z-40 w-[300px] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-[13px] font-bold text-slate-900">Notificaciones</p>
            <button type="button" onClick={cargar} disabled={pendiente} aria-label="Actualizar" title="Actualizar"
              className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-50">
              <RefreshCw size={14} className={pendiente ? "animate-spin" : ""} />
            </button>
          </div>
          <ul className="max-h-80 overflow-y-auto">
            {error && <li className="px-4 py-5 text-center text-[12.5px] text-red-600">No se pudieron cargar los avisos.</li>}
            {!error && avisos && n === 0 && <li className="px-4 py-6 text-center text-[12.5px] text-slate-500">No tiene avisos pendientes.</li>}
            {!error && !avisos && <li className="px-4 py-6 text-center text-[12.5px] text-slate-400">Cargando…</li>}
            {avisos?.map((a) => (
              <li key={a.id}>
                <Link href={a.href} onClick={() => setAbierta(false)} className="block border-b border-slate-100 px-4 py-3 last:border-0 hover:bg-slate-50">
                  <p className="text-[13px] font-semibold text-slate-900">{a.titulo}</p>
                  <p className="text-[12px] text-slate-500">{a.detalle}</p>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Encabezado fijo: título de la sección, buscador de pacientes, avisos, modo claro/oscuro y usuario con rol. */
export function Cabecera({ nombre, rol, items }: { nombre: string; rol: string; items: { ruta: string; nombre: string }[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [buscar, setBuscar] = useState("");
  const titulo = items.find((m) => pathname === m.ruta || pathname.startsWith(m.ruta + "/"))?.nombre ?? "";
  const puedeBuscar = items.some((m) => m.ruta === "/pacientes");
  const iniciales = nombre.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "U";

  return (
    <header className="no-imprimir flex h-14 shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 md:h-16">
      <h1 className="hidden shrink-0 text-[18px] font-bold text-slate-900 sm:block">{titulo}</h1>

      {puedeBuscar && (
        <form role="search" className="relative mx-auto w-full max-w-md flex-1"
          onSubmit={(e) => { e.preventDefault(); const q = buscar.trim(); if (q.length >= 2) router.push(`/pacientes?q=${encodeURIComponent(q)}`); }}>
          <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input value={buscar} onChange={(e) => setBuscar(e.target.value)} placeholder="Buscar paciente por DNI o nombre…" aria-label="Buscar paciente"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50 pl-10 pr-4 text-[13px] outline-none transition-colors placeholder:text-slate-400 focus:border-marca-400 focus:bg-white focus:ring-2 focus:ring-marca-100" />
        </form>
      )}

      <div className="ml-auto flex items-center gap-1.5">
        <Campana />
        <BotonTema />
        <span className="mx-2 h-6 w-px bg-slate-200" aria-hidden />
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-marca-600 text-[12.5px] font-bold text-white">{iniciales}</span>
          <span className="hidden min-w-0 leading-tight lg:block">
            <span className="block max-w-[180px] truncate text-[13px] font-semibold text-slate-900">{nombre}</span>
            <span className="block text-[11px] text-slate-500">{rol}</span>
          </span>
        </div>
      </div>
    </header>
  );
}
