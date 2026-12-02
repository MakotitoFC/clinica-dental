"use client";

import { campo, etiqueta } from "@/components/Panel";
import { DatePicker } from "@/components/ui/DatePicker";
import { Select } from "@/components/ui/Select";
import { esquemaPaciente } from "@/lib/validaciones/paciente";

export type DatosPersonales = {
  nombres: string; apellido_paterno: string; apellido_materno: string; dni: string; fecha_nacimiento: string;
  sexo: string; celular: string; correo: string; direccion: string;
};

export const DATOS_VACIOS: DatosPersonales = {
  nombres: "", apellido_paterno: "", apellido_materno: "", dni: "", fecha_nacimiento: "", sexo: "", celular: "", correo: "", direccion: "",
};

/** Valida los datos personales con el mismo esquema del servidor; devuelve los mensajes por campo (vacío si todo es válido). */
export function validarDatosPersonales(d: DatosPersonales): Record<string, string> {
  const r = esquemaPaciente.safeParse(d);
  if (r.success) return {};
  const e: Record<string, string> = {};
  for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
  return e;
}

/** Campos de los datos personales del paciente (registro y edición). */
export function CamposPaciente({
  d, onCambiar, errores,
}: {
  d: DatosPersonales;
  onCambiar: (parcial: Partial<DatosPersonales>) => void;
  errores: Record<string, string>;
}) {
  const hoy = new Date().toISOString().slice(0, 10);
  const entrada = (k: keyof DatosPersonales) => ({ value: d[k], onChange: (e: React.ChangeEvent<HTMLInputElement>) => onCambiar({ [k]: e.target.value }) });
  const errorDe = (k: string) => errores[k] && <span role="alert" className="mt-1 block text-xs text-red-600">{errores[k]}</span>;
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>Nombres *<input className={campo} placeholder="Ana" {...entrada("nombres")} />{errorDe("nombres")}</label>
        <label className={etiqueta}>Apellido paterno *<input className={campo} placeholder="García" {...entrada("apellido_paterno")} />{errorDe("apellido_paterno")}</label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>Apellido materno<input className={campo} {...entrada("apellido_materno")} />{errorDe("apellido_materno")}</label>
        <label className={etiqueta}>DNI *<input className={campo} inputMode="numeric" maxLength={8} placeholder="12345678" {...entrada("dni")} />{errorDe("dni")}</label>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <span className={etiqueta}>Fecha de nacimiento *</span>
          <DatePicker className="mt-1.5" value={d.fecha_nacimiento} onChange={(v) => onCambiar({ fecha_nacimiento: v })} max={hoy} placeholder="Seleccionar fecha…" />
          {errorDe("fecha_nacimiento")}
        </div>
        <div>
          <span className={etiqueta}>Sexo *</span>
          <Select className="mt-1.5" value={d.sexo} onChange={(v) => onCambiar({ sexo: v })} placeholder="— Seleccionar —"
            opciones={[{ value: "F", label: "Femenino" }, { value: "M", label: "Masculino" }]} />
          {errorDe("sexo")}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <label className={etiqueta}>Celular<input className={campo} inputMode="numeric" maxLength={9} placeholder="987654321" {...entrada("celular")} />{errorDe("celular")}</label>
        <label className={etiqueta}>Correo electrónico<input type="email" className={campo} placeholder="correo@ejemplo.com" {...entrada("correo")} />{errorDe("correo")}</label>
      </div>
      <label className={etiqueta}>Dirección<input className={campo} {...entrada("direccion")} />{errorDe("direccion")}</label>
    </div>
  );
}
