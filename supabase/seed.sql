-- =====================================================================
-- Datos de prueba — Centro Odontológico Mego Zarate S.A.C.
-- Ejecutar DESPUÉS de schema.sql y DESPUÉS de crear y activar usuarios.
--
-- CÓMO CREAR LOS USUARIOS DE PRUEBA
--  1. Panel de Supabase > Authentication > Users > "Add user" > "Create new user"
--     (marcar "Auto Confirm User"). Crear, por ejemplo:
--        admin@mego.test      (administrador)
--        secretaria@mego.test (asistente)
--        dentista@mego.test   (odontologo)
--  2. Al crearlos, un trigger genera su fila en public.perfiles INACTIVA.
--     Vincule el rol y active cada perfil ejecutando en el SQL Editor:
--
--     update public.perfiles set rol='administrador', activo=true, nombres='Ana',   apellidos='Administradora'
--      where id = (select id from auth.users where email='admin@mego.test');
--     update public.perfiles set rol='asistente', activo=true, nombres='Rosa', apellidos='Quispe'
--      where id = (select id from auth.users where email='secretaria@mego.test');
--     update public.perfiles set rol='odontologo', activo=true, nombres='Luis', apellidos='Mego Zarate', cop='COP 00000'
--      where id = (select id from auth.users where email='dentista@mego.test');
--
--  3. Ejecute este archivo. Requiere al menos un odontólogo activo.
-- =====================================================================

do $$
declare
  v_odo   uuid;
  v_sem   date := date_trunc('week', current_date)::date;   -- lunes de la semana actual
  v_pac   uuid[] := array[]::uuid[];
  v_id    uuid;
  v_ep    uuid;
  v_at    uuid;
  v_plan  uuid;
  v_det1  uuid;
  v_det2  uuid;
  v_det3  uuid;
  v_oi    uuid;
  v_oe    uuid;
  v_rec   uuid;
  v_cita  uuid;
  r       record;
begin
  select id into v_odo from public.perfiles where rol = 'odontologo' and activo order by created_at limit 1;
  if v_odo is null then
    raise exception 'No hay un odontologo activo. Siga las instrucciones del encabezado de seed.sql.';
  end if;
  if exists (select 1 from public.pacientes where dni = '70000001') then
    raise notice 'El seed ya fue aplicado; no se hace nada.';
    return;
  end if;

  -- 5 pacientes -------------------------------------------------------
  for r in select * from (values
    ('70000001','María Elena','Quispe','Huamán','1988-03-14','F','Av. Grau 123, Piura','987654321','maria.quispe@example.com'),
    ('70000002','Carlos Alberto','Ramírez','Torres','1975-11-02','M','Jr. Lima 456, Piura','976543210','carlos.ramirez@example.com'),
    ('70000003','Lucía','Flores','Vega','2012-07-21','F','Calle Los Pinos 78, Castilla','965432109',null),
    ('70000004','José Luis','Mendoza','Castro','1992-01-30','M','Urb. Miraflores B-12, Piura','954321098','jose.mendoza@example.com'),
    ('70000005','Ana Patricia','Salazar','Ruiz','1965-09-09','F','Av. Sullana 900, Piura','943210987',null)
  ) as t(dni,nombres,ap,am,nac,sexo,dir,cel,mail)
  loop
    insert into public.pacientes (dni,nombres,apellido_paterno,apellido_materno,fecha_nacimiento,sexo,direccion,celular,correo)
    values (r.dni,r.nombres,r.ap,r.am,r.nac::date,r.sexo,r.dir,r.cel,r.mail)
    returning id into v_id;
    v_pac := v_pac || v_id;
  end loop;

  insert into public.anamnesis (paciente_id, antecedentes_medicos, alergias, medicamentos_actuales, antecedentes_odontologicos) values
    (v_pac[1], 'Hipertensión controlada', 'Penicilina', 'Losartán 50 mg', 'Extracciones previas, sin complicaciones'),
    (v_pac[2], 'Ninguno', null, null, 'Limpieza dental hace 2 años'),
    (v_pac[3], 'Ninguno', 'Látex', null, 'Primera consulta');

  -- Citas de la semana actual (lunes a sábado) + una para mañana ----------
  insert into public.citas (paciente_id, odontologo_id, fecha, hora_inicio, duracion_min, motivo, estado) values
    (v_pac[1], v_odo, v_sem + 0, '09:00', 45, 'Control y curación',        'atendida'),
    (v_pac[2], v_odo, v_sem + 0, '10:00', 30, 'Dolor en molar',            'atendida'),
    (v_pac[3], v_odo, v_sem + 1, '09:30', 30, 'Profilaxis',                'confirmada'),
    (v_pac[4], v_odo, v_sem + 2, '11:00', 60, 'Endodoncia pieza 36',       'programada'),
    (v_pac[5], v_odo, v_sem + 3, '09:00', 30, 'Revisión de prótesis',      'programada'),
    (v_pac[2], v_odo, v_sem + 3, '10:00', 30, 'Control',                   'cancelada'),
    (v_pac[1], v_odo, v_sem + 4, '12:00', 45, 'Restauración con resina',   'programada'),
    (v_pac[4], v_odo, v_sem + 5, '09:00', 30, 'Evaluación ortodoncia',     'no_asistio');
  insert into public.citas (paciente_id, odontologo_id, fecha, hora_inicio, duracion_min, motivo, estado) values
    (v_pac[3], v_odo, current_date + 1, '17:00', 30, 'Control de sellantes', 'programada');

  -- Episodio, atención, diagnósticos y plan de la paciente 1 ---------------
  insert into public.episodios_tratamiento (paciente_id) values (v_pac[1]) returning id into v_ep;

  select id into v_cita from public.citas where paciente_id = v_pac[1] and fecha = v_sem limit 1;
  insert into public.atenciones (episodio_id, odontologo_id, cita_id, motivo_consulta, examen_clinico)
  values (v_ep, v_odo, v_cita, 'Dolor al masticar en lado derecho', 'Caries en 16 y 46; ausencia de 36')
  returning id into v_at;

  insert into public.diagnosticos (atencion_id, pieza_fdi, cie10, descripcion, tipo) values
    (v_at, 16, 'K02.1', 'Caries de dentina oclusal', 'definitivo'),
    (v_at, 46, 'K02.1', 'Caries de dentina oclusal', 'definitivo'),
    (v_at, 36, 'K08.1', 'Pérdida de diente por caries', 'definitivo');

  insert into public.planes_tratamiento (episodio_id, estado) values (v_ep, 'en_curso') returning id into v_plan;
  insert into public.plan_tratamiento_detalle (plan_id, procedimiento, pieza_fdi, superficies, costo, estado, fecha_culminacion)
    values (v_plan, 'Restauración con resina', 16, '{O}', 120.00, 'culminado', current_date) returning id into v_det1;
  insert into public.plan_tratamiento_detalle (plan_id, procedimiento, pieza_fdi, superficies, costo)
    values (v_plan, 'Restauración con resina', 46, '{O}', 120.00) returning id into v_det2;
  insert into public.plan_tratamiento_detalle (plan_id, procedimiento, pieza_fdi, costo)
    values (v_plan, 'Prótesis fija 35-37', 36, 900.00) returning id into v_det3;

  insert into public.recetas (atencion_id, odontologo_id, indicaciones_generales)
  values (v_at, v_odo, 'Evitar alimentos muy fríos o calientes por 24 horas') returning id into v_rec;
  insert into public.receta_detalle (receta_id, medicamento, dosis, frecuencia, duracion, indicaciones) values
    (v_rec, 'Ibuprofeno 400 mg', '1 tableta', 'Cada 8 horas', '3 días', 'Después de las comidas'),
    (v_rec, 'Clindamicina 300 mg', '1 cápsula', 'Cada 8 horas', '5 días', 'Paciente alérgica a penicilina');

  with ex as (
    insert into public.examenes_auxiliares (atencion_id, tipo, descripcion, estado)
    values (v_at, 'radiografia', 'Radiografía periapical de 16 y 46', 'indicado') returning id)
  insert into public.examen_auxiliar_piezas (examen_id, pieza_fdi)
  select ex.id, p from ex, unnest(array[16, 46]) p;

  -- Odontograma INICIAL: se arma en borrador y se firma (queda bloqueado) --
  insert into public.odontogramas (episodio_id, tipo, especificaciones, observaciones)
  values (v_ep, 'inicial', 'Se solicita radiografía periapical de las piezas 16 y 46.', 'Paciente colaboradora.')
  returning id into v_oi;

  insert into public.odontograma_hallazgos
    (odontograma_id, pieza_fdi, pieza_fdi_fin, superficies, zona, codigo_nts, estado, color, descripcion, autor_id) values
    (v_oi, 16, null, '{O}', null,     'CD',  'malo',  'rojo', 'Caries de dentina oclusal', v_odo),
    (v_oi, 46, null, '{O}', null,     'CD',  'malo',  'rojo', 'Caries de dentina oclusal', v_odo),
    (v_oi, 36, null, '{}',  null,     'AUS', 'bueno', 'azul', 'Pieza ausente', v_odo),
    (v_oi, 21, null, '{M,O}', null,   'R',   'bueno', 'azul', 'Resina en buen estado', v_odo),
    (v_oi, 26, null, '{}',  null,     'CMC', 'bueno', 'azul', 'Corona metal cerámica', v_odo),
    (v_oi, 11, null, '{}',  'corona', 'FRA', 'malo',  'rojo', 'Fractura coronal', v_odo),
    (v_oi, 35, 37,   '{}',  null,     'PF',  'malo',  'rojo', 'Prótesis fija desadaptada', v_odo);

  update public.odontogramas set estado = 'firmado', firmado_por = v_odo where id = v_oi;

  -- Odontograma de EVOLUCIÓN: solo procedimientos culminados del plan -------
  insert into public.odontogramas (episodio_id, tipo, observaciones)
  values (v_ep, 'evolucion', 'Evolución del tratamiento') returning id into v_oe;

  insert into public.odontograma_hallazgos
    (odontograma_id, pieza_fdi, superficies, codigo_nts, estado, color, descripcion, plan_detalle_id, autor_id)
  values (v_oe, 16, '{O}', 'R', 'bueno', 'azul', 'Restauración con resina culminada', v_det1, v_odo);

  -- Pagos -----------------------------------------------------------------
  insert into public.pagos (paciente_id, plan_id, cita_id, monto, medio_pago, observacion, registrado_por) values
    (v_pac[1], v_plan, v_cita, 120.00, 'efectivo',  'Pago de la restauración de la pieza 16', v_odo),
    (v_pac[1], v_plan, null,   300.00, 'yape_plin', 'Adelanto de prótesis fija',               v_odo);

  raise notice 'Seed aplicado: 5 pacientes, citas, odontograma inicial firmado y de evolución.';
end $$;
