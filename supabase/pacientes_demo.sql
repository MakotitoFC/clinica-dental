-- 10 pacientes de demostración (datos FICTICIOS) con su anamnesis por consulta y su odontograma inicial.
-- Ejecute en el SQL Editor de Supabase DESPUÉS de las migraciones 010 a 012 y con un odontólogo activo creado.
-- Es repetible: no duplica pacientes (por DNI), ni su episodio, ni su anamnesis de primera consulta.
-- Los odontogramas quedan en BORRADOR para que el odontólogo los revise y firme.
-- Para quitar todo lo de estos pacientes: delete ... where dni like '7100%' (solo funciona mientras no tengan citas,
-- pagos ni odontogramas firmados; si no, use supabase/limpiar_demo.sql como guía).

insert into public.pacientes
  (dni, nombres, apellido_paterno, apellido_materno, fecha_nacimiento, sexo, direccion, celular, correo)
values
  ('71000001', 'María Elena',   'Vásquez',   'Rojas',    '1988-04-12', 'F', 'Av. España 1250, Trujillo',           '987110001', 'maria.vasquez@ejemplo.com'),
  ('71000002', 'Juan Carlos',   'Alayo',     'Díaz',     '1975-09-30', 'M', 'Jr. Pizarro 480, Trujillo',           '987110002', 'juan.alayo@ejemplo.com'),
  ('71000003', 'Lucía',         'Cabrera',   'Montoya',  '2014-02-18', 'F', 'Urb. Los Pinos Mz B Lt 7, Trujillo',  '987110003', null),
  ('71000004', 'Diego Armando', 'Torres',    'Salinas',  '1996-11-05', 'M', 'Calle Los Cedros 322, La Esperanza',  '987110004', 'diego.torres@ejemplo.com'),
  ('71000005', 'Rosa Angélica', 'Mendoza',   'Cueva',    '1962-07-21', 'F', 'Av. Larco 905, Trujillo',             '987110005', null),
  ('71000006', 'Pedro Luis',    'Chávez',    'Gutiérrez','1983-01-09', 'M', 'Jr. Orbegoso 210, Trujillo',          '987110006', 'pedro.chavez@ejemplo.com'),
  ('71000007', 'Camila',        'Reyes',     'Paredes',  '2009-06-27', 'F', 'Urb. Santa María Mz F Lt 3, Trujillo','987110007', null),
  ('71000008', 'Andrés Felipe', 'Zavaleta',  'Linares',  '1991-12-15', 'M', 'Av. América Sur 1780, Trujillo',      '987110008', 'andres.zavaleta@ejemplo.com'),
  ('71000009', 'Carmen Rosa',   'Huamán',    'Flores',   '1970-03-03', 'F', 'Jr. Ayacucho 615, Trujillo',          '987110009', 'carmen.huaman@ejemplo.com'),
  ('71000010', 'Sebastián',     'Leyva',     'Ortiz',    '2018-10-22', 'M', 'Calle San Martín 140, Víctor Larco',  '987110010', null)
on conflict (dni) do nothing;

do $$
declare
  doc uuid := (select id from public.perfiles where rol = 'odontologo' and activo order by created_at limit 1);
  r record;
  ep uuid;
  oi uuid;
begin
  if doc is null then
    raise exception 'Cree primero un odontólogo activo (Configuración → Equipo).';
  end if;

  -- Anamnesis de la primera consulta (una por paciente) y, en dos casos, una de urgencia
  insert into public.anamnesis (paciente_id, fecha, tipo, motivo, alergias, antecedentes_medicos, antecedentes_odontologicos, medicamentos_actuales, registrado_por)
  select p.id, current_date - a.dias, 'primera_consulta', a.motivo, a.alergias, a.medicos, a.odonto, a.medicacion, doc
  from (values
    ('71000001', 40, 'Revisión general',               'Penicilina',          null,                          'Limpieza hace un año.',                 null),
    ('71000002', 38, 'Dolor al masticar',              null,                  'Diabetes tipo 2 controlada',  'Extracciones previas; bruxismo.',       'Metformina 850 mg'),
    ('71000003', 35, 'Control de niña',                null,                  null,                          'Primera visita al dentista.',           null),
    ('71000004', 33, 'Molestia en muelas del juicio',  null,                  null,                          null,                                    null),
    ('71000005', 30, 'Prótesis incómoda',              'Látex',               'Hipertensión arterial',       'Usa prótesis parcial removible.',       'Losartán 50 mg'),
    ('71000006', 28, 'Sensibilidad al frío',           null,                  null,                          'Sensibilidad en molares.',              null),
    ('71000007', 25, 'Evaluación de ortodoncia',       null,                  null,                          'Sin tratamientos previos.',             null),
    ('71000008', 22, 'Caries y limpieza',              null,                  null,                          null,                                    null),
    ('71000009', 20, 'Revisión de prótesis',           'Ibuprofeno, Aspirina','Gastritis crónica',           null,                                    'Omeprazol 20 mg'),
    ('71000010', 18, 'Caries en dientes de leche',     null,                  null,                          'Primera visita.',                       null)
  ) as a(dni, dias, motivo, alergias, medicos, odonto, medicacion)
  join public.pacientes p on p.dni = a.dni
  where not exists (select 1 from public.anamnesis x where x.paciente_id = p.id and x.tipo = 'primera_consulta');

  if exists (select 1 from public.tipos_cita where codigo = 'urgencia') then
    insert into public.anamnesis (paciente_id, fecha, tipo, motivo, alergias, antecedentes_medicos, medicamentos_actuales, registrado_por)
    select p.id, current_date - u.dias, 'urgencia', u.motivo, u.alergias, u.medicos, u.medicacion, doc
    from (values
      ('71000002', 5, 'Dolor intenso en molar superior', null, 'Diabetes tipo 2 controlada', 'Metformina 850 mg'),
      ('71000006', 3, 'Absceso en encía',                null, null,                         null)
    ) as u(dni, dias, motivo, alergias, medicos, medicacion)
    join public.pacientes p on p.dni = u.dni
    where not exists (select 1 from public.anamnesis x where x.paciente_id = p.id and x.tipo = 'urgencia');
  end if;

  -- Odontograma inicial (borrador) y de evolución (vacío) por paciente
  for r in select p.id, p.dni from public.pacientes p where p.dni between '71000001' and '71000010' order by p.dni loop
    if exists (select 1 from public.episodios_tratamiento e where e.paciente_id = r.id) then continue; end if;

    insert into public.episodios_tratamiento (paciente_id, fecha_inicio) values (r.id, current_date - 30) returning id into ep;
    insert into public.odontogramas (episodio_id, tipo) values (ep, 'inicial') returning id into oi;
    insert into public.odontogramas (episodio_id, tipo) values (ep, 'evolucion');

    -- hallazgos: (pieza, código NTS 150, color, superficies)
    insert into public.odontograma_hallazgos (odontograma_id, pieza_fdi, codigo_nts, color, estado, superficies, zona, autor_id, fecha)
    select oi, h.pieza, h.cod, h.col, case when h.col = 'rojo' then 'malo' else 'bueno' end, h.sup::text[], h.zona, doc, current_date - 30
    from (values
      ('71000001', 16, 'CD',  'rojo', '{O}',   null),  ('71000001', 26, 'CE',  'rojo', '{M,O}', null),
      ('71000001', 36, 'R',   'azul', '{O}',   null),  ('71000001', 46, 'AM',  'azul', '{O,D}', null),
      ('71000001', 18, 'AUS', 'azul', '{}',    null),  ('71000001', 28, 'AUS', 'azul', '{}',    null),

      ('71000002', 14, 'CD',  'rojo', '{O}',   null),  ('71000002', 24, 'AM',  'azul', '{O}',   null),
      ('71000002', 36, 'TC',  'azul', '{}',    null),  ('71000002', 36, 'CMC', 'azul', '{}',    null),
      ('71000002', 46, 'AUS', 'azul', '{}',    null),  ('71000002', 48, 'AUS', 'azul', '{}',    null),
      ('71000002', 17, 'CE',  'rojo', '{D}',   null),

      ('71000003', 16, 'S',   'azul', '{O}',   null),  ('71000003', 26, 'S',   'azul', '{O}',   null),
      ('71000003', 36, 'S',   'azul', '{O}',   null),  ('71000003', 46, 'S',   'azul', '{O}',   null),
      ('71000003', 21, 'FRA', 'rojo', '{}',    'corona'),

      ('71000004', 18, 'AUS', 'azul', '{}',    null),  ('71000004', 28, 'AUS', 'azul', '{}',    null),
      ('71000004', 38, 'CD',  'rojo', '{O}',   null),  ('71000004', 48, 'CD',  'rojo', '{O}',   null),
      ('71000004', 12, 'R',   'azul', '{M}',   null),  ('71000004', 22, 'R',   'azul', '{D}',   null),

      ('71000005', 14, 'AUS', 'azul', '{}',    null),  ('71000005', 15, 'AUS', 'azul', '{}',    null),
      ('71000005', 16, 'AUS', 'azul', '{}',    null),  ('71000005', 24, 'CM',  'azul', '{}',    null),
      ('71000005', 25, 'RR',  'rojo', '{}',    null),  ('71000005', 36, 'IMP', 'azul', '{}',    null),
      ('71000005', 37, 'M2',  'rojo', '{}',    null),  ('71000005', 46, 'CM',  'azul', '{}',    null),

      ('71000006', 17, 'CD',  'rojo', '{O}',   null),  ('71000006', 27, 'CD',  'rojo', '{O}',   null),
      ('71000006', 47, 'CE',  'rojo', '{O}',   null),  ('71000006', 35, 'AM',  'azul', '{O}',   null),
      ('71000006', 45, 'R',   'azul', '{O}',   null),

      ('71000007', 16, 'S',   'azul', '{O}',   null),  ('71000007', 26, 'S',   'azul', '{O}',   null),
      ('71000007', 14, 'CE',  'rojo', '{O}',   null),  ('71000007', 13, 'HP',  'rojo', '{}',    null),

      ('71000008', 15, 'CD',  'rojo', '{M,O}', null),  ('71000008', 25, 'CE',  'rojo', '{O}',   null),
      ('71000008', 36, 'TC',  'azul', '{}',    null),  ('71000008', 38, 'AUS', 'azul', '{}',    null),
      ('71000008', 48, 'AUS', 'azul', '{}',    null),  ('71000008', 11, 'R',   'azul', '{V,I}', null),

      ('71000009', 16, 'AUS', 'azul', '{}',    null),  ('71000009', 26, 'AUS', 'azul', '{}',    null),
      ('71000009', 17, 'AM',  'azul', '{O}',   null),  ('71000009', 24, 'CM',  'azul', '{}',    null),
      ('71000009', 34, 'RR',  'rojo', '{}',    null),  ('71000009', 44, 'CD',  'rojo', '{V}',   null),

      ('71000010', 54, 'CD',  'rojo', '{O}',   null),  ('71000010', 64, 'CE',  'rojo', '{O}',   null),
      ('71000010', 75, 'CD',  'rojo', '{O,D}', null),  ('71000010', 84, 'S',   'azul', '{O}',   null)
    ) as h(dni, pieza, cod, col, sup, zona)
    where h.dni = r.dni;
  end loop;
end $$;
