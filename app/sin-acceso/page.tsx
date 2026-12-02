import { cerrarSesion } from "@/app/login/actions";

export default function SinAcceso() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold">Cuenta pendiente de activación</h1>
      <p className="text-slate-600">
        Su usuario existe, pero aún no tiene un rol asignado o está inactivo. Pida al administrador que lo
        active.
      </p>
      <form action={cerrarSesion}>
        <button className="rounded-lg border border-slate-300 px-4 py-2">Cerrar sesión</button>
      </form>
    </main>
  );
}
