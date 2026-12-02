import "server-only";
import { createClient } from "@/lib/supabase/server";

export interface MetodoPago { codigo: string; nombre: string; activo: boolean }

/** Métodos de pago del consultorio (catálogo editable en Configuración). Con `soloActivos` solo los que se pueden elegir. */
export async function listarMetodosPago(soloActivos = false): Promise<MetodoPago[]> {
  const supabase = await createClient();
  let q = supabase.from("metodos_pago").select("codigo, nombre, activo").order("orden").order("nombre");
  if (soloActivos) q = q.eq("activo", true);
  const { data } = await q;
  return data ?? [];
}
