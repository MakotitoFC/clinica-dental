-- Administración puede VER (solo lectura) la anamnesis y el odontograma de los pacientes.
-- Escribir/firmar sigue siendo exclusivo del odontólogo. Ejecutar UNA vez.
do $$
declare t text;
begin
  foreach t in array array['anamnesis','episodios_tratamiento','odontogramas','odontograma_hallazgos']
  loop
    execute format($f$create policy %1$s_admin_leer on public.%1$I
      for select to authenticated using ((select public.rol_actual()) = 'administracion')$f$, t);
  end loop;
end $$;
