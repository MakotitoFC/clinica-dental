-- 011: flujo de citas y ortodoncia
--  · tipos_cita (catálogo) y citas: tipo de cita y nuevo estado «llego» (el paciente ya está en la clínica)
--  · bloqueos_agenda: horas o días en que el odontólogo no está disponible
--  · planes_tratamiento: plan de ortodoncia con mensualidad y fase (tratamiento / retención)

-- 1. Tipos de cita (catálogo editable en Configuración): definen si se espera cobro
create table if not exists public.tipos_cita (
  codigo      text primary key check (codigo ~ '^[a-z0-9_]{2,30}$'),
  nombre      text not null check (length(btrim(nombre)) > 0),
  cobra       boolean not null default true,
  color       text not null default '#016d94' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icono       text not null default 'diente',
  activo      boolean not null default true,
  orden       smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
insert into public.tipos_cita (codigo, nombre, cobra, color, icono, orden) values
  ('primera_consulta', 'Primera consulta', false, '#8e5ea2', 'estetoscopio', 1), ('tratamiento', 'Tratamiento', true, '#016d94', 'diente', 2),
  ('ortodoncia', 'Ortodoncia', true, '#27ae60', 'sonrisa', 3), ('control', 'Control', false, '#f39c12', 'calendario', 4)
on conflict (codigo) do nothing;

alter table public.tipos_cita enable row level security;
revoke all on public.tipos_cita from anon;
revoke truncate, references, trigger on public.tipos_cita from authenticated;
drop policy if exists tipos_cita_leer on public.tipos_cita;
create policy tipos_cita_leer on public.tipos_cita for select to authenticated using ((select public.rol_actual()) is not null);
drop policy if exists tipos_cita_insertar on public.tipos_cita;
create policy tipos_cita_insertar on public.tipos_cita for insert to authenticated with check ((select public.rol_actual()) = 'administrador');
drop policy if exists tipos_cita_actualizar on public.tipos_cita;
create policy tipos_cita_actualizar on public.tipos_cita for update to authenticated
  using ((select public.rol_actual()) = 'administrador') with check ((select public.rol_actual()) = 'administrador');

-- Color para etiquetar cada tratamiento del catálogo
alter table public.tratamientos add column if not exists color text not null default '#016d94' check (color ~ '^#[0-9a-fA-F]{6}$');

-- 2. Citas: tipo (referencia al catálogo) y nuevo estado «llego» (el paciente ya está en la clínica)
alter table public.citas add column if not exists tipo text not null default 'tratamiento';
alter table public.citas drop constraint if exists citas_tipo_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'citas_tipo_fkey') then
    alter table public.citas add constraint citas_tipo_fkey foreign key (tipo) references public.tipos_cita(codigo) on update cascade;
  end if;
end $$;

alter table public.citas drop constraint if exists citas_estado_check;
alter table public.citas add constraint citas_estado_check
  check (estado in ('programada', 'confirmada', 'llego', 'atendida', 'cancelada', 'reprogramada', 'no_asistio'));

-- «llego» ocupa el horario igual que programada/confirmada/atendida
alter table public.citas drop constraint if exists ex_cita_sin_solape;
alter table public.citas add constraint ex_cita_sin_solape exclude using gist (
  odontologo_id with =,
  tsrange(fecha + hora_inicio, fecha + hora_inicio + make_interval(mins => duracion_min)) with &&
) where (estado in ('programada', 'confirmada', 'llego', 'atendida'));

-- 3. Bloqueos de agenda (el administrador o el asistente los crean; se eliminan al dejar de aplicar)
create table if not exists public.bloqueos_agenda (
  id             uuid primary key default gen_random_uuid(),
  odontologo_id  uuid not null references public.perfiles(id) on delete cascade,
  fecha          date not null,
  hora_inicio    time not null,
  hora_fin       time not null,
  motivo         text,
  created_by     uuid default auth.uid() references public.perfiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint chk_bloqueo_horas check (hora_fin > hora_inicio)
);
create index if not exists idx_bloqueos_fecha on public.bloqueos_agenda (fecha, odontologo_id);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_tipos_cita_updated_at') then
    create trigger trg_tipos_cita_updated_at before update on public.tipos_cita for each row execute function public.set_updated_at();
    create trigger trg_tipos_cita_auditoria after insert or update or delete on public.tipos_cita for each row execute function public.fn_auditar();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_bloqueos_agenda_updated_at') then
    create trigger trg_bloqueos_agenda_updated_at before update on public.bloqueos_agenda for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_bloqueos_agenda_auditoria') then
    create trigger trg_bloqueos_agenda_auditoria after insert or update or delete on public.bloqueos_agenda for each row execute function public.fn_auditar();
  end if;
end $$;

alter table public.bloqueos_agenda enable row level security;
revoke all on public.bloqueos_agenda from anon;
revoke truncate, references, trigger on public.bloqueos_agenda from authenticated;
drop policy if exists bloqueos_leer on public.bloqueos_agenda;
create policy bloqueos_leer on public.bloqueos_agenda for select to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists bloqueos_insertar on public.bloqueos_agenda;
create policy bloqueos_insertar on public.bloqueos_agenda for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador', 'asistente'));
drop policy if exists bloqueos_eliminar on public.bloqueos_agenda;
create policy bloqueos_eliminar on public.bloqueos_agenda for delete to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente'));

-- 4. Plan de ortodoncia: mensualidad (referencial, no obligatoria) y fase
alter table public.planes_tratamiento add column if not exists es_ortodoncia boolean not null default false;
alter table public.planes_tratamiento add column if not exists mensualidad numeric(10, 2) check (mensualidad is null or mensualidad > 0);
alter table public.planes_tratamiento add column if not exists fase text not null default 'tratamiento';
alter table public.planes_tratamiento drop constraint if exists planes_tratamiento_fase_check;
alter table public.planes_tratamiento add constraint planes_tratamiento_fase_check check (fase in ('tratamiento', 'retencion'));
