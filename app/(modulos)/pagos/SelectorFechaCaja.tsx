"use client";

import { useRouter } from "next/navigation";
import { DatePicker } from "@/components/ui/DatePicker";

/** Día de la caja: al cambiarlo se vuelve a cargar la vista con esa fecha. */
export function SelectorFechaCaja({ fecha, hoy }: { fecha: string; hoy: string }) {
  const router = useRouter();
  return (
    <div className="w-52">
      <DatePicker value={fecha} max={hoy} onChange={(v) => v && router.push(`/pagos?vista=caja&fecha=${v}`)} />
    </div>
  );
}
