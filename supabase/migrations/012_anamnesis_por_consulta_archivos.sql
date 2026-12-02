-- 012: anamnesis por consulta y archivos del paciente
--  · anamnesis: deja de ser una sola por paciente; cada consulta (primera vez, urgencia…) tiene la suya
--  · archivos_paciente + bucket privado `archivos`: documentos, radiografías, consentimientos, etc.

-- 1. Anamnesis por consulta
alter table public.anamnesis drop constraint if exists anamnesis_paciente_id_key;
alter table public.anamnesis add column if not exists fecha date not null default current_date;
alter table public.anamnesis add column if not exists tipo text not null default 'primera_consulta';
alter table public.anamnesis add column if not exists motivo text;
alter table public.anamnesis add column if not exists registrado_por uuid references public.perfiles(id) on delete set null;
create index if not exists idx_anamnesis_paciente on public.anamnesis (paciente_id, fecha desc);

-- «Urgencia» como tipo de consulta (el administrador puede crear otros en Configuración → Tipos de cita)
insert into public.tipos_cita (codigo, nombre, cobra, color, icono, orden) values ('urgencia', 'Urgencia', true, '#e74c3c', 'alerta', 5)
on conflict (codigo) do nothing;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'anamnesis_tipo_fkey') then
    alter table public.anamnesis add constraint anamnesis_tipo_fkey foreign key (tipo) references public.tipos_cita(codigo) on update cascade;
  end if;
end $$;

-- 2. Archivos del paciente
create table if not exists public.archivos_paciente (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references public.pacientes(id) on delete restrict,
  nombre        text not null check (length(btrim(nombre)) > 0),
  descripcion   text,
  ruta          text not null,
  mime          text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  tamano        integer not null check (tamano > 0),
  subido_por    uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_archivos_paciente on public.archivos_paciente (paciente_id, created_at desc);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_archivos_paciente_updated_at') then
    create trigger trg_archivos_paciente_updated_at before update on public.archivos_paciente for each row execute function public.set_updated_at();
    create trigger trg_archivos_paciente_auditoria after insert or update or delete on public.archivos_paciente for each row execute function public.fn_auditar();
  end if;
end $$;

alter table public.archivos_paciente enable row level security;
revoke all on public.archivos_paciente from anon;
revoke truncate, references, trigger on public.archivos_paciente from authenticated;
drop policy if exists archivos_leer on public.archivos_paciente;
create policy archivos_leer on public.archivos_paciente for select to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_insertar on public.archivos_paciente;
create policy archivos_insertar on public.archivos_paciente for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo') and subido_por = (select auth.uid()));
drop policy if exists archivos_actualizar on public.archivos_paciente;
create policy archivos_actualizar on public.archivos_paciente for update to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'))
  with check ((select public.rol_actual()) in ('administrador', 'odontologo'));
drop policy if exists archivos_eliminar on public.archivos_paciente;
create policy archivos_eliminar on public.archivos_paciente for delete to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'));

-- Bucket privado `archivos` (PDF e imágenes, máx. 15 MB). Ruta: <paciente_id>/<archivo_id>/<nombre>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archivos', 'archivos', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists archivos_storage_leer on storage.objects;
create policy archivos_storage_leer on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_storage_subir on storage.objects;
create policy archivos_storage_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_storage_eliminar on storage.objects;
create policy archivos_storage_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'odontologo'));
