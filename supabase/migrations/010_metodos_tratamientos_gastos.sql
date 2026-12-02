-- 010: métodos de pago configurables, catálogo de tratamientos y gastos (para el gráfico de ingresos contra gastos).

-- 1. Métodos de pago (catálogo editable por el administrador)
create table if not exists public.metodos_pago (
  codigo      text primary key check (codigo ~ '^[a-z0-9_]{2,30}$'),
  nombre      text not null check (length(btrim(nombre)) > 0),
  activo      boolean not null default true,
  orden       smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
insert into public.metodos_pago (codigo, nombre, orden) values
  ('efectivo', 'Efectivo', 1), ('yape_plin', 'Yape / Plin', 2), ('tarjeta', 'Tarjeta', 3), ('transferencia', 'Transferencia', 4)
on conflict (codigo) do nothing;

-- pagos.medio_pago deja de ser una lista fija y pasa a referenciar el catálogo
alter table public.pagos drop constraint if exists pagos_medio_pago_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'pagos_medio_pago_fkey') then
    alter table public.pagos add constraint pagos_medio_pago_fkey foreign key (medio_pago) references public.metodos_pago(codigo) on update cascade;
  end if;
end $$;

-- 2. Catálogo de tratamientos (nombre, precio de referencia y duración estimada)
create table if not exists public.tratamientos (
  id            uuid primary key default gen_random_uuid(),
  nombre        text not null check (length(btrim(nombre)) > 0),
  precio        numeric(10,2) not null check (precio >= 0),
  duracion_min  integer check (duracion_min is null or duracion_min between 5 and 480),
  activo        boolean not null default true,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists uq_tratamientos_nombre on public.tratamientos (lower(btrim(nombre)));

-- 3. Gastos del consultorio (se anulan, no se borran)
create table if not exists public.gastos (
  id                uuid primary key default gen_random_uuid(),
  fecha             date not null default current_date,
  concepto          text not null check (length(btrim(concepto)) > 0),
  categoria         text,
  monto             numeric(10,2) not null check (monto > 0),
  medio_pago        text references public.metodos_pago(codigo) on update cascade,
  observacion       text,
  anulado           boolean not null default false,
  motivo_anulacion  text,
  registrado_por    uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  constraint chk_gasto_anulacion check (not anulado or length(btrim(coalesce(motivo_anulacion, ''))) > 0)
);
create index if not exists idx_gastos_fecha on public.gastos (fecha desc);

-- Triggers de actualización y auditoría
do $$
declare t text;
begin
  foreach t in array array['metodos_pago', 'tratamientos', 'gastos'] loop
    if not exists (select 1 from pg_trigger where tgname = 'trg_' || t || '_updated_at') then
      execute format('create trigger trg_%1$s_updated_at before update on public.%1$I for each row execute function public.set_updated_at()', t);
    end if;
    if not exists (select 1 from pg_trigger where tgname = 'trg_' || t || '_auditoria') then
      execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$I for each row execute function public.fn_auditar()', t);
    end if;
  end loop;
end $$;

-- Seguridad (RLS)
alter table public.metodos_pago enable row level security;
alter table public.tratamientos enable row level security;
alter table public.gastos enable row level security;
revoke all on public.metodos_pago, public.tratamientos, public.gastos from anon;
revoke truncate, references, trigger on public.metodos_pago, public.tratamientos, public.gastos from authenticated;
revoke delete on public.metodos_pago, public.gastos from authenticated;

drop policy if exists metodos_leer on public.metodos_pago;
create policy metodos_leer on public.metodos_pago for select to authenticated using ((select public.rol_actual()) is not null);
drop policy if exists metodos_gestionar on public.metodos_pago;
create policy metodos_gestionar on public.metodos_pago for insert to authenticated with check ((select public.rol_actual()) = 'administrador');
drop policy if exists metodos_actualizar on public.metodos_pago;
create policy metodos_actualizar on public.metodos_pago for update to authenticated
  using ((select public.rol_actual()) = 'administrador') with check ((select public.rol_actual()) = 'administrador');

drop policy if exists tratamientos_leer on public.tratamientos;
create policy tratamientos_leer on public.tratamientos for select to authenticated using ((select public.rol_actual()) is not null);
drop policy if exists tratamientos_insertar on public.tratamientos;
create policy tratamientos_insertar on public.tratamientos for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador', 'odontologo'));
drop policy if exists tratamientos_actualizar on public.tratamientos;
create policy tratamientos_actualizar on public.tratamientos for update to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'))
  with check ((select public.rol_actual()) in ('administrador', 'odontologo'));
drop policy if exists tratamientos_eliminar on public.tratamientos;
create policy tratamientos_eliminar on public.tratamientos for delete to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'));

-- Gastos: solo el administrador (información financiera del consultorio)
drop policy if exists gastos_leer on public.gastos;
create policy gastos_leer on public.gastos for select to authenticated using ((select public.rol_actual()) = 'administrador');
drop policy if exists gastos_insertar on public.gastos;
create policy gastos_insertar on public.gastos for insert to authenticated
  with check ((select public.rol_actual()) = 'administrador' and registrado_por = (select auth.uid()));
drop policy if exists gastos_actualizar on public.gastos;
create policy gastos_actualizar on public.gastos for update to authenticated
  using ((select public.rol_actual()) = 'administrador') with check ((select public.rol_actual()) = 'administrador');
