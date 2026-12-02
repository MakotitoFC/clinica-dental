-- 014: vincula los archivos del paciente (radiografías, escáneres, fotos, consentimientos) con la atención donde se originaron.
-- Es opcional: un archivo puede seguir sin atención. Si la atención se elimina, el archivo se conserva.
alter table public.archivos_paciente add column if not exists atencion_id uuid references public.atenciones(id) on delete set null;
create index if not exists idx_archivos_paciente_atencion on public.archivos_paciente (atencion_id);
