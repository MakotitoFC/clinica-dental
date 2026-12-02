-- 015: resultado de un examen = archivo del paciente
alter table public.archivos_paciente add column if not exists examen_id uuid references public.examenes_auxiliares(id) on delete set null;
create index if not exists idx_archivos_paciente_examen on public.archivos_paciente (examen_id);
