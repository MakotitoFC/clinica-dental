-- 013: anotaciones y trazos sobre las imágenes de los archivos del paciente.
-- Se guardan como una capa vectorial (JSON) aparte: el archivo original NO se modifica.
-- Cada trazo indica su propósito (hallazgo, por tratar, referencia, nota). Solo el odontólogo anota (lo valida la aplicación).
alter table public.archivos_paciente add column if not exists anotaciones jsonb not null default '[]'::jsonb;
