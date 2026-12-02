-- Configuración del centro: datos del consultorio, logo, firma, horario de atención, etc.
-- Ejecutar UNA vez (schema.sql ya la incluye para instalaciones nuevas).
-- Una sola fila (id = 1). Lectura: cualquier usuario activo. Escritura: administración, odontólogo y administrador
-- (la firma y su archivo solo los gestiona el odontólogo).

create table public.configuracion_centro (
  id                    smallint primary key default 1 check (id = 1),
  razon_social          text not null default 'Centro Odontológico Mego Zarate S.A.C.' check (length(btrim(razon_social)) > 0),
  nombre_comercial      text,
  ruc                   char(11) check (ruc is null or ruc ~ '^[0-9]{11}$'),
  direccion             text,
  ciudad                text,
  telefono              text,
  correo                text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  logo_path             text,                       -- bucket público `marca`
  firma_path            text,                       -- bucket privado `firmas` (solo el odontólogo)
  firma_nombre          text,                       -- texto bajo la firma (ej. C.D. Luis Mego Zarate)
  firma_cop             text,
  horario               jsonb not null default '{"bloques":[{"inicio":"06:00","fin":"12:00"},{"inicio":"16:00","fin":"20:00"}]}'::jsonb,
  duracion_cita_defecto smallint not null default 30 check (duracion_cita_defecto between 5 and 480),
  mensaje_pie_recibo    text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
insert into public.configuracion_centro (id, nombre_comercial, direccion, ciudad, telefono)
values (1, 'Mego Zárate', 'Av. Manuel Vera Enriquez 497 - Casino Militar - Urb. Las Quintanas', 'Trujillo', '044 - 294773 - Móvil 926 911 018')
on conflict (id) do nothing;

-- Validación del horario: 1 a 4 bloques "HH:MM", inicio < fin, sin superposición
create or replace function public.fn_validar_horario()
returns trigger language plpgsql as $$
declare
  b jsonb; ini int; fin int; fin_previo int := -1; n int;
  re text := '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$';
begin
  if jsonb_typeof(new.horario->'bloques') is distinct from 'array' then
    raise exception 'El horario debe contener una lista de bloques.' using errcode = '23514';
  end if;
  n := jsonb_array_length(new.horario->'bloques');
  if n < 1 or n > 4 then
    raise exception 'El horario debe tener entre 1 y 4 bloques de atención.' using errcode = '23514';
  end if;
  for b in select value from jsonb_array_elements(new.horario->'bloques') order by value->>'inicio' loop
    if coalesce(b->>'inicio', '') !~ re or coalesce(b->>'fin', '') !~ re then
      raise exception 'Cada bloque necesita una hora de inicio y de fin válidas (HH:MM).' using errcode = '23514';
    end if;
    ini := split_part(b->>'inicio', ':', 1)::int * 60 + split_part(b->>'inicio', ':', 2)::int;
    fin := split_part(b->>'fin', ':', 1)::int * 60 + split_part(b->>'fin', ':', 2)::int;
    if fin <= ini then
      raise exception 'En cada bloque la hora de fin debe ser posterior a la de inicio.' using errcode = '23514';
    end if;
    if ini < fin_previo then
      raise exception 'Los bloques de atención no pueden superponerse.' using errcode = '23514';
    end if;
    fin_previo := fin;
  end loop;
  return new;
end $$;

create trigger trg_configuracion_validar_horario
  before insert or update on public.configuracion_centro
  for each row execute function public.fn_validar_horario();
create trigger trg_configuracion_centro_updated_at
  before update on public.configuracion_centro
  for each row execute function public.set_updated_at();
create trigger trg_configuracion_centro_auditoria
  after insert or update or delete on public.configuracion_centro
  for each row execute function public.fn_auditar();

-- Solo el odontólogo puede cambiar la firma
create or replace function public.fn_config_firma_solo_odontologo()
returns trigger language plpgsql as $$
begin
  if (new.firma_path, new.firma_nombre, new.firma_cop) is distinct from (old.firma_path, old.firma_nombre, old.firma_cop)
     and coalesce(public.rol_actual(), 'sistema') not in ('odontologo', 'sistema') then
    raise exception 'Solo el odontólogo puede cambiar su firma.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_configuracion_firma
  before update on public.configuracion_centro
  for each row execute function public.fn_config_firma_solo_odontologo();

alter table public.configuracion_centro enable row level security;
revoke all on public.configuracion_centro from anon;
revoke insert, delete, truncate, references, trigger on public.configuracion_centro from authenticated;

create policy configuracion_leer on public.configuracion_centro for select to authenticated
  using ((select public.rol_actual()) is not null);
create policy configuracion_actualizar on public.configuracion_centro for update to authenticated
  using ((select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'))
  with check ((select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'));

-- Storage: logo (bucket público, 1 MB) y firma (bucket privado, solo odontólogo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('firmas', 'firmas', false, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy marca_escribir on storage.objects for insert to authenticated
  with check (bucket_id = 'marca' and (select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'));
create policy marca_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'marca' and (select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'))
  with check (bucket_id = 'marca' and (select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'));
create policy marca_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'marca' and (select public.rol_actual()) in ('administracion', 'odontologo', 'administrador'));

create policy firmas_leer on storage.objects for select to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_escribir on storage.objects for insert to authenticated
  with check (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo')
  with check (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
