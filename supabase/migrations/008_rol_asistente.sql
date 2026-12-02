-- Roles nuevos: administrador, odontologo y asistente.
-- El rol «administracion» (recepción) pasa a llamarse «asistente»: se renombra en perfiles, en todas las políticas RLS,
-- en las funciones/triggers de la base y en los permisos guardados en Configuración. Es idempotente.

-- 1. Perfiles: nueva restricción y conversión de los usuarios existentes
alter table public.perfiles drop constraint if exists perfiles_rol_check;
update public.perfiles set rol = 'asistente' where rol = 'administracion';
alter table public.perfiles add constraint perfiles_rol_check check (rol in ('administrador', 'odontologo', 'asistente'));
alter table public.perfiles alter column rol set default 'asistente';

-- 2. Políticas RLS (public y storage) que nombran el rol anterior
do $$
declare r record;
begin
  for r in
    select schemaname, tablename, policyname, qual, with_check
    from pg_policies
    where schemaname in ('public', 'storage') and (qual like '%administracion%' or with_check like '%administracion%')
  loop
    execute format('alter policy %I on %I.%I %s %s',
      r.policyname, r.schemaname, r.tablename,
      case when r.qual is not null then format('using (%s)', replace(r.qual, 'administracion', 'asistente')) else '' end,
      case when r.with_check is not null then format('with check (%s)', replace(r.with_check, 'administracion', 'asistente')) else '' end);
  end loop;
end $$;

-- 3. Funciones y triggers de la base que mencionan el rol anterior
do $$
declare r record;
begin
  for r in
    select p.oid
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prokind = 'f' and p.prosrc like '%administracion%'
  loop
    execute replace(pg_get_functiondef(r.oid), 'administracion', 'asistente');
  end loop;
end $$;

-- 4. Permisos editables guardados en Configuración («administracion.pagos» -> «asistente.pagos»)
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'configuracion_centro' and column_name = 'permisos') then
    update public.configuracion_centro
       set permisos = coalesce((select jsonb_object_agg(replace(key, 'administracion.', 'asistente.'), value) from jsonb_each(permisos)), '{}'::jsonb);
  end if;
end $$;
