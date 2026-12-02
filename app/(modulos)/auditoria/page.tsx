import { requerirRol } from "@/lib/auth";
import { consultarAuditoria } from "./actions";
import { ConsultaAuditoria } from "./ConsultaAuditoria";

export default async function PaginaAuditoria() {
  await requerirRol("administrador");
  const r = await consultarAuditoria({ tabla: null, operacion: null, usuarioId: null, desde: null, hasta: null, pagina: 0 });

  return (
    <div className="mx-auto max-w-[1400px] space-y-4 p-4 sm:p-6">
      {r.ok ? (
        <ConsultaAuditoria inicial={r.datos} />
      ) : (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-[13px] text-red-700">{r.error}</p>
      )}
    </div>
  );
}
