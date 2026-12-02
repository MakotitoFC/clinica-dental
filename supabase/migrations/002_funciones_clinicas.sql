-- Funciones atómicas para crear receta (cabecera + medicamentos) y orden de examen (cabecera + piezas).
-- SECURITY INVOKER: se ejecutan con los permisos (y RLS) del usuario que llama.
-- Ejecutar UNA vez si schema.sql ya había sido ejecutado antes de este cambio.

create or replace function public.crear_receta(p_atencion uuid, p_indicaciones text, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'La receta debe tener al menos un medicamento.' using errcode = '23514';
  end if;
  insert into public.recetas (atencion_id, indicaciones_generales)
  values (p_atencion, nullif(btrim(p_indicaciones), '')) returning id into v_id;
  insert into public.receta_detalle (receta_id, medicamento, dosis, frecuencia, duracion, indicaciones)
  select v_id, i->>'medicamento', i->>'dosis', i->>'frecuencia', i->>'duracion', nullif(btrim(i->>'indicaciones'), '')
  from jsonb_array_elements(p_items) i;
  return v_id;
end $$;

create or replace function public.crear_examen(p_atencion uuid, p_tipo text, p_descripcion text, p_piezas smallint[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare v_id uuid;
begin
  insert into public.examenes_auxiliares (atencion_id, tipo, descripcion)
  values (p_atencion, p_tipo, p_descripcion) returning id into v_id;
  insert into public.examen_auxiliar_piezas (examen_id, pieza_fdi)
  select v_id, p from unnest(coalesce(p_piezas, '{}')) p;
  return v_id;
end $$;

revoke all on function public.crear_receta(uuid, text, jsonb) from public, anon;
revoke all on function public.crear_examen(uuid, text, text, smallint[]) from public, anon;
grant execute on function public.crear_receta(uuid, text, jsonb) to authenticated;
grant execute on function public.crear_examen(uuid, text, text, smallint[]) to authenticated;
