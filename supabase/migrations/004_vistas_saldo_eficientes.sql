-- Vistas de saldo más eficientes: en vez de una subconsulta correlacionada POR FILA (que se repetía para cada
-- paciente y cada plan), se agregan una sola vez los costos y los pagos y se unen. Mismo resultado, mismas columnas.
-- Ejecutar UNA vez. (schema.sql ya incluye esta versión para instalaciones nuevas.)

create or replace view public.v_saldo_plan with (security_invoker = true) as
select pl.id as plan_id, e.paciente_id, pl.episodio_id, pl.estado,
       coalesce(d.total, 0) as presupuesto,
       coalesce(g.total, 0) as pagado,
       coalesce(d.total, 0) - coalesce(g.total, 0) as saldo
from public.planes_tratamiento pl
join public.episodios_tratamiento e on e.id = pl.episodio_id
left join (select plan_id, sum(costo) as total from public.plan_tratamiento_detalle group by plan_id) d on d.plan_id = pl.id
left join (select plan_id, sum(monto) as total from public.pagos where not anulado and plan_id is not null group by plan_id) g on g.plan_id = pl.id;

create or replace view public.v_saldo_paciente with (security_invoker = true) as
select pa.id as paciente_id,
       coalesce(p.total, 0) as presupuesto,
       coalesce(g.total, 0) as pagado,
       coalesce(p.total, 0) - coalesce(g.total, 0) as saldo
from public.pacientes pa
left join (select paciente_id, sum(presupuesto) as total from public.v_saldo_plan where estado <> 'cancelado' group by paciente_id) p on p.paciente_id = pa.id
left join (select paciente_id, sum(monto) as total from public.pagos where not anulado group by paciente_id) g on g.paciente_id = pa.id;
