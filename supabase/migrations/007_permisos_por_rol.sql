-- Permisos editables por rol (Configuración → Permisos por rol).
-- Se guardan como JSON { "rol.permiso": true|false }; solo el administrador puede cambiarlos.
alter table public.configuracion_centro add column if not exists permisos jsonb not null default '{}'::jsonb;

create or replace function public.fn_config_permisos_solo_administrador()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if new.permisos is distinct from old.permisos and coalesce((select public.rol_actual()), 'sistema') not in ('administrador', 'sistema') then
    raise exception 'Solo el administrador puede cambiar los permisos por rol.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists trg_configuracion_permisos on public.configuracion_centro;
create trigger trg_configuracion_permisos
  before update on public.configuracion_centro
  for each row execute function public.fn_config_permisos_solo_administrador();
