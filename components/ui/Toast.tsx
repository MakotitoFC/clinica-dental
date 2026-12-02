"use client";

import { CheckCircle2, Info, Lock, TriangleAlert, X, XCircle } from "lucide-react";
import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";

type Tipo = "ok" | "error" | "info" | "aviso" | "bloqueo";
interface Notificacion { id: number; tipo: Tipo; titulo: string; detalle?: string; duracion: number }

const ESTILO: Record<Tipo, { icono: typeof Info; barra: string; fondo: string; texto: string }> = {
  ok: { icono: CheckCircle2, barra: "bg-emerald-500", fondo: "bg-emerald-50 text-emerald-600", texto: "Listo" },
  error: { icono: XCircle, barra: "bg-red-500", fondo: "bg-red-50 text-red-600", texto: "No se pudo completar" },
  info: { icono: Info, barra: "bg-sky-500", fondo: "bg-sky-50 text-sky-600", texto: "Información" },
  aviso: { icono: TriangleAlert, barra: "bg-amber-500", fondo: "bg-amber-50 text-amber-600", texto: "Atención" },
  bloqueo: { icono: Lock, barra: "bg-slate-500", fondo: "bg-slate-100 text-slate-600", texto: "Solo lectura" },
};

interface Api { notificar: (tipo: Tipo, titulo: string, detalle?: string, duracion?: number) => void }
const Contexto = createContext<Api>({ notificar: () => {} });

/** Avisos emergentes (toast) de todo el sistema: aparecen arriba a la derecha y se cierran solos. */
export function useToast() {
  return useContext(Contexto);
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [lista, setLista] = useState<Notificacion[]>([]);
  const contador = useRef(0);

  const quitar = useCallback((id: number) => setLista((l) => l.filter((n) => n.id !== id)), []);
  const notificar = useCallback<Api["notificar"]>((tipo, titulo, detalle, duracion) => {
    const id = ++contador.current;
    const ms = duracion ?? (tipo === "error" ? 7000 : 4500);
    setLista((l) => [...l.slice(-3), { id, tipo, titulo, detalle, duracion: ms }]);
    setTimeout(() => quitar(id), ms);
  }, [quitar]);
  const api = useMemo(() => ({ notificar }), [notificar]);

  return (
    <Contexto.Provider value={api}>
      {children}
      <div className="no-imprimir pointer-events-none fixed right-4 top-20 z-[80] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-2.5" aria-live="polite">
        {lista.map((n) => {
          const { icono: Icono, barra, fondo } = ESTILO[n.tipo];
          return (
            <div key={n.id} role={n.tipo === "error" ? "alert" : "status"}
              className="animar-aparecer pointer-events-auto relative overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
              <div className="flex items-start gap-3 px-4 py-3.5">
                <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${fondo}`}><Icono size={18} /></span>
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-bold text-slate-900">{n.titulo}</p>
                  {n.detalle && <p className="mt-0.5 text-[12.5px] leading-snug text-slate-500">{n.detalle}</p>}
                </div>
                <button type="button" aria-label="Cerrar aviso" onClick={() => quitar(n.id)}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X size={15} /></button>
              </div>
              <span className={`absolute bottom-0 left-0 h-[3px] ${barra}`} style={{ animation: `reducir ${n.duracion}ms linear forwards` }} />
            </div>
          );
        })}
      </div>
    </Contexto.Provider>
  );
}
