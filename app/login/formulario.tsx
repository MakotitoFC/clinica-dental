"use client";

import { Eye, EyeOff } from "lucide-react";
import { useActionState, useState } from "react";
import { iniciarSesion, type EstadoLogin } from "./actions";

const campo =
  "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-3 text-[14px] outline-none transition-colors placeholder:text-slate-400 focus:border-marca-500 focus:ring-2 focus:ring-marca-100";

export function FormularioLogin() {
  const [estado, accion, pendiente] = useActionState<EstadoLogin, FormData>(iniciarSesion, {});
  const [ver, setVer] = useState(false);

  return (
    <form action={accion} className="space-y-5">
      <label className="block text-[13px] font-semibold text-slate-800">
        Correo electrónico*
        <input name="correo" type="email" required autoComplete="username" placeholder="Ingrese su correo" className={campo} />
      </label>
      <label className="block text-[13px] font-semibold text-slate-800">
        Contraseña*
        <span className="relative mt-1.5 block">
          <input name="contrasena" type={ver ? "text" : "password"} required autoComplete="current-password" placeholder="Ingrese su contraseña"
            className={`${campo} !mt-0 pr-11`} />
          <button type="button" onClick={() => setVer((v) => !v)} aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700">
            {ver ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </span>
      </label>
      {estado.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-[12.5px] text-red-700">{estado.error}</p>}
      <button disabled={pendiente}
        className="w-full rounded-xl bg-marca-600 px-4 py-3 text-[14px] font-semibold text-white transition-colors hover:bg-marca-700 disabled:opacity-60">
        {pendiente ? "Ingresando…" : "Iniciar sesión"}
      </button>
    </form>
  );
}
