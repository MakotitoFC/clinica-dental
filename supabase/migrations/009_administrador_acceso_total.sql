-- El administrador puede hacer todo lo que hace el asistente (pacientes, calendario de los odontólogos, pagos,
-- lectura de anamnesis y odontograma) además de equipo, auditoría y configuración.
-- Lo clínico (atenciones, odontograma, recetas, exámenes) sigue siendo solo del odontólogo.
-- Reescribe las políticas RLS que nombran al asistente para incluir también al administrador. Es repetible.
do $$
declare r record; q text; w text;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check from pg_policies
    where schemaname = 'public' and (qual like '%asistente%' or with_check like '%asistente%')
      and coalesce(qual, '') not like '%administrador%' and coalesce(with_check, '') not like '%administrador%'
  loop
    q := r.qual; w := r.with_check;
    q := replace(q, '''asistente''::text, ', '''asistente''::text, ''administrador''::text, ');
    w := replace(w, '''asistente''::text, ', '''asistente''::text, ''administrador''::text, ');
    q := replace(q, '= ''asistente''::text', '= ANY (ARRAY[''asistente''::text, ''administrador''::text])');
    w := replace(w, '= ''asistente''::text', '= ANY (ARRAY[''asistente''::text, ''administrador''::text])');
    execute format('alter policy %I on %I.%I %s %s', r.policyname, r.schemaname, r.tablename,
      case when q is not null then format('using (%s)', q) else '' end,
      case when w is not null then format('with check (%s)', w) else '' end);
  end loop;
end $$;
