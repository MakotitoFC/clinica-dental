import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Enlace temporal (5 min) a la firma del consultorio para incluirla en los documentos impresos.
 * El bucket `firmas` es privado; se firma desde el servidor y solo se llama desde páginas
 * que ya validaron el rol del usuario.
 */
export async function urlFirma(): Promise<string | null> {
  const admin = createAdminClient();
  const { data: cfg } = await admin.from("configuracion_centro").select("firma_path").eq("id", 1).maybeSingle();
  if (!cfg?.firma_path) return null;
  const { data } = await admin.storage.from("firmas").createSignedUrl(cfg.firma_path, 300);
  return data?.signedUrl ?? null;
}
