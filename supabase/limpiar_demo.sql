-- Borra por completo al paciente de demostración (DNI 70000010, `npm run datos:demo`) y al de ortodoncia (DNI 70000020, `npm run datos:ortodoncia`).
-- Ejecútelo en el SQL Editor de Supabase (rol postgres). Se desactivan los triggers solo durante esta transacción,
-- porque el odontograma inicial firmado es inalterable y no se puede borrar desde la aplicación (NTS 150).
begin;
set local session_replication_role = replica;

delete from storage.objects where bucket_id = 'archivos' and (storage.foldername(name))[1] in (select id::text from public.pacientes where dni in ('70000010', '70000020'));
delete from public.archivos_paciente where paciente_id in (select id from public.pacientes where dni in ('70000010', '70000020'));
delete from public.pagos where paciente_id in (select id from public.pacientes where dni in ('70000010', '70000020'));
delete from public.odontograma_hallazgos where odontograma_id in (
  select o.id from public.odontogramas o join public.episodios_tratamiento e on e.id = o.episodio_id
  join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.odontogramas where episodio_id in (
  select e.id from public.episodios_tratamiento e join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.recetas where atencion_id in (
  select a.id from public.atenciones a join public.episodios_tratamiento e on e.id = a.episodio_id
  join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.examenes_auxiliares where atencion_id in (
  select a.id from public.atenciones a join public.episodios_tratamiento e on e.id = a.episodio_id
  join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.planes_tratamiento where episodio_id in (
  select e.id from public.episodios_tratamiento e join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.atenciones where episodio_id in (
  select e.id from public.episodios_tratamiento e join public.pacientes p on p.id = e.paciente_id where p.dni in ('70000010', '70000020'));
delete from public.citas where paciente_id in (select id from public.pacientes where dni in ('70000010', '70000020'));
delete from public.episodios_tratamiento where paciente_id in (select id from public.pacientes where dni in ('70000010', '70000020'));
delete from public.anamnesis where paciente_id in (select id from public.pacientes where dni in ('70000010', '70000020'));
delete from public.pacientes where dni in ('70000010', '70000020');
commit;
