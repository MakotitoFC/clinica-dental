import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { ROLES, puedeEntrar, rutaInicial, type Rol } from "@/lib/roles";

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => {
          items.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          items.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { pathname } = request.nextUrl;
  const redirigir = (destino: string) => {
    const r = NextResponse.redirect(new URL(destino, request.url));
    response.cookies.getAll().forEach((c) => r.cookies.set(c)); // conserva cookies refrescadas
    return r;
  };

  // getClaims(): valida el JWT sin llamar a Supabase Auth cuando es posible (y renueva la sesión si venció).
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;

  if (!userId) return pathname === "/login" ? response : redirigir("/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("rol, activo")
    .eq("id", userId)
    .maybeSingle();

  const rol = perfil?.activo && ROLES.includes(perfil.rol as Rol) ? (perfil.rol as Rol) : null;

  if (!rol) return pathname === "/sin-acceso" ? response : redirigir("/sin-acceso");
  if (pathname === "/login" || pathname === "/sin-acceso" || pathname === "/") {
    return redirigir(rutaInicial(rol));
  }
  if (!puedeEntrar(rol, pathname)) return redirigir("/inicio");

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
