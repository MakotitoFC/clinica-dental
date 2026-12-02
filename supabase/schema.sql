-- =====================================================================
-- Centro Odontológico Mego Zarate S.A.C. — Esquema de base de datos v1
-- PostgreSQL 15+ / Supabase.  Pegar completo en el SQL Editor y ejecutar
-- UNA sola vez sobre un proyecto vacío.
--
-- Roles de la aplicación (perfiles.rol):
--   asistente : secretaria / asistente  -> pacientes, citas, pagos
--   odontologo     : todo lo anterior + revisión clínica, odontograma,
--                    recetas, exámenes auxiliares
--   administrador  : gestión de usuarios (perfiles) y lectura de auditoría
--
-- Seguridad: RLS activo en TODAS las tablas. Sin acceso anónimo.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Extensiones
-- ---------------------------------------------------------------------
create schema if not exists extensions;
create extension if not exists btree_gist with schema extensions;  -- evita citas solapadas
create extension if not exists pg_trgm    with schema extensions;  -- búsqueda por nombre

-- ---------------------------------------------------------------------
-- 1. Funciones utilitarias
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- 2. Catálogo de piezas dentarias (numeración FDI)
--    Permanentes 11-18, 21-28, 31-38, 41-48; deciduas 51-55, 61-65, 71-75, 81-85
-- ---------------------------------------------------------------------
create table public.catalogo_piezas_fdi (
  codigo     smallint primary key,
  denticion  text     not null check (denticion in ('permanente','decidua')),
  arcada     text     not null check (arcada in ('superior','inferior')),
  cuadrante  smallint not null check (cuadrante between 1 and 8),
  posicion   smallint not null check (posicion between 1 and 8),
  constraint chk_fdi_valida check (
       (codigo between 11 and 18) or (codigo between 21 and 28)
    or (codigo between 31 and 38) or (codigo between 41 and 48)
    or (codigo between 51 and 55) or (codigo between 61 and 65)
    or (codigo between 71 and 75) or (codigo between 81 and 85))
);

insert into public.catalogo_piezas_fdi (codigo, denticion, arcada, cuadrante, posicion)
select c * 10 + p,
       case when c <= 4 then 'permanente' else 'decidua' end,
       case when c in (1,2,5,6) then 'superior' else 'inferior' end,
       c, p
from generate_series(1, 8) c
cross join generate_series(1, 8) p
where (c <= 4) or (p <= 5);

-- ---------------------------------------------------------------------
-- 3. Perfiles (vinculados a auth.users)
-- ---------------------------------------------------------------------
create table public.perfiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  nombres     text not null,
  apellidos   text not null,
  rol         text not null default 'asistente'
              check (rol in ('asistente','odontologo','administrador')),
  cop         text,                                   -- N.° de colegiatura (odontólogos)
  activo      boolean not null default false,         -- un administrador debe activarlo
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- Rol del usuario autenticado (NULL si no hay sesión o el perfil está inactivo).
-- SECURITY DEFINER para no caer en recursión de RLS sobre perfiles.
create or replace function public.rol_actual()
returns text language sql stable security definer set search_path = '' as $$
  select p.rol from public.perfiles p where p.id = auth.uid() and p.activo
$$;
revoke all on function public.rol_actual() from public, anon;
grant execute on function public.rol_actual() to authenticated;

-- Al crear un usuario en Supabase Auth se crea su perfil INACTIVO y con el rol
-- de menor privilegio; un administrador (o el SQL de la sección 20) lo activa.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.perfiles (id, nombres, apellidos)
  values (new.id,
          coalesce(new.raw_user_meta_data->>'nombres', split_part(new.email, '@', 1)),
          coalesce(new.raw_user_meta_data->>'apellidos', ''))
  on conflict (id) do nothing;
  return new;
end $$;

create trigger trg_auth_users_nuevo_perfil
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------
-- 4. Pacientes
-- ---------------------------------------------------------------------
create table public.pacientes (
  id                uuid primary key default gen_random_uuid(),
  dni               char(8) not null unique check (dni ~ '^[0-9]{8}$'),
  nombres           text not null check (length(btrim(nombres)) > 0),
  apellido_paterno  text not null check (length(btrim(apellido_paterno)) > 0),
  apellido_materno  text,
  fecha_nacimiento  date not null check (fecha_nacimiento <= current_date),
  sexo              text not null check (sexo in ('F','M')),
  direccion         text,
  celular           char(9) check (celular is null or celular ~ '^9[0-9]{8}$'),
  correo            text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  activo            boolean not null default true,
  created_by        uuid default auth.uid() references public.perfiles(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_pacientes_apellidos on public.pacientes (lower(apellido_paterno), lower(apellido_materno), lower(nombres));
create index idx_pacientes_nombre_trgm on public.pacientes using gin
  ((lower(nombres || ' ' || apellido_paterno || ' ' || coalesce(apellido_materno, ''))) extensions.gin_trgm_ops);

-- ---------------------------------------------------------------------
-- 5. Anamnesis (una por paciente; los cambios quedan en auditoria)
-- ---------------------------------------------------------------------
create table public.anamnesis (
  id                          uuid primary key default gen_random_uuid(),
  paciente_id                 uuid not null unique references public.pacientes(id) on delete cascade,
  antecedentes_medicos        text,
  alergias                    text,          -- si no es vacío, la ficha muestra alerta
  medicamentos_actuales       text,
  antecedentes_odontologicos  text,
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 6. Episodios de tratamiento
--    Cada episodio tiene su par de odontogramas (inicial / evolución) y su plan.
--    Un reingreso tras culminar el plan abre un episodio nuevo.
-- ---------------------------------------------------------------------
create table public.episodios_tratamiento (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references public.pacientes(id) on delete restrict,
  estado        text not null default 'activo' check (estado in ('activo','culminado')),
  fecha_inicio  date not null default current_date,
  fecha_cierre  date,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  constraint chk_episodio_cierre check (
    (estado = 'activo' and fecha_cierre is null)
    or (estado = 'culminado' and fecha_cierre is not null and fecha_cierre >= fecha_inicio))
);
create index idx_episodios_paciente on public.episodios_tratamiento (paciente_id);
create unique index uq_episodio_activo_por_paciente
  on public.episodios_tratamiento (paciente_id) where estado = 'activo';

-- ---------------------------------------------------------------------
-- 7. Citas
-- ---------------------------------------------------------------------
create table public.citas (
  id                      uuid primary key default gen_random_uuid(),
  paciente_id             uuid not null references public.pacientes(id) on delete restrict,
  odontologo_id           uuid not null references public.perfiles(id) on delete restrict,
  fecha                   date not null,
  hora_inicio             time not null,
  duracion_min            integer not null default 30 check (duracion_min between 5 and 480),
  motivo                  text not null,
  estado                  text not null default 'programada'
                          check (estado in ('programada','confirmada','atendida','cancelada','reprogramada','no_asistio')),
  reprogramada_de         uuid references public.citas(id) on delete set null,
  recordatorio_enviado_en timestamptz,
  observaciones           text,
  created_by              uuid default auth.uid() references public.perfiles(id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  -- Un odontólogo no puede tener dos citas vigentes superpuestas
  constraint ex_cita_sin_solape exclude using gist (
    odontologo_id with =,
    tsrange(fecha + hora_inicio, fecha + hora_inicio + make_interval(mins => duracion_min)) with &&
  ) where (estado in ('programada','confirmada','atendida'))
);
create index idx_citas_fecha          on public.citas (fecha, hora_inicio);
create index idx_citas_odontologo_dia on public.citas (odontologo_id, fecha);
create index idx_citas_paciente       on public.citas (paciente_id);

-- ---------------------------------------------------------------------
-- 8. Atenciones, diagnósticos
-- ---------------------------------------------------------------------
create table public.atenciones (
  id                uuid primary key default gen_random_uuid(),
  episodio_id       uuid not null references public.episodios_tratamiento(id) on delete restrict,
  odontologo_id     uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  cita_id           uuid references public.citas(id) on delete set null,
  fecha             timestamptz not null default now(),
  motivo_consulta   text not null,
  enfermedad_actual text,
  examen_clinico    text,
  observaciones     text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index idx_atenciones_episodio on public.atenciones (episodio_id, fecha desc);

create table public.diagnosticos (
  id           uuid primary key default gen_random_uuid(),
  atencion_id  uuid not null references public.atenciones(id) on delete cascade,
  pieza_fdi    smallint references public.catalogo_piezas_fdi(codigo),
  cie10        text check (cie10 is null or cie10 ~ '^[A-Z][0-9]{2}(\.[0-9A-Z]{1,4})?$'),
  descripcion  text not null,
  tipo         text not null default 'presuntivo' check (tipo in ('presuntivo','definitivo')),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index idx_diagnosticos_atencion on public.diagnosticos (atencion_id);

-- ---------------------------------------------------------------------
-- 9. Plan de tratamiento (uno por episodio) y su detalle / presupuesto
-- ---------------------------------------------------------------------
create table public.planes_tratamiento (
  id             uuid primary key default gen_random_uuid(),
  episodio_id    uuid not null unique references public.episodios_tratamiento(id) on delete restrict,
  estado         text not null default 'propuesto'
                 check (estado in ('propuesto','aprobado','en_curso','culminado','cancelado')),
  fecha          date not null default current_date,
  observaciones  text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table public.plan_tratamiento_detalle (
  id                 uuid primary key default gen_random_uuid(),
  plan_id            uuid not null references public.planes_tratamiento(id) on delete cascade,
  diagnostico_id     uuid references public.diagnosticos(id) on delete set null,
  procedimiento      text not null,
  pieza_fdi          smallint references public.catalogo_piezas_fdi(codigo),
  superficies        text[] not null default '{}'
                     check (superficies <@ array['V','P','L','M','D','O','I']),
  costo              numeric(10,2) not null check (costo >= 0),
  estado             text not null default 'pendiente' check (estado in ('pendiente','culminado')),
  fecha_culminacion  date,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  constraint chk_detalle_culminacion check (estado <> 'culminado' or fecha_culminacion is not null)
);
create index idx_plan_detalle_plan on public.plan_tratamiento_detalle (plan_id);

-- ---------------------------------------------------------------------
-- 10. Recetas
-- ---------------------------------------------------------------------
create table public.recetas (
  id                     uuid primary key default gen_random_uuid(),
  atencion_id            uuid not null references public.atenciones(id) on delete restrict,
  odontologo_id          uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  fecha                  date not null default current_date,
  indicaciones_generales text,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index idx_recetas_atencion on public.recetas (atencion_id);

create table public.receta_detalle (
  id            uuid primary key default gen_random_uuid(),
  receta_id     uuid not null references public.recetas(id) on delete cascade,
  medicamento   text not null,
  dosis         text not null,
  frecuencia    text not null,
  duracion      text not null,
  indicaciones  text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index idx_receta_detalle_receta on public.receta_detalle (receta_id);

-- ---------------------------------------------------------------------
-- 11. Exámenes auxiliares
--     Archivo en el bucket privado `examenes`; ruta: <paciente_id>/<examen_id>/<archivo>
-- ---------------------------------------------------------------------
create table public.examenes_auxiliares (
  id               uuid primary key default gen_random_uuid(),
  atencion_id      uuid not null references public.atenciones(id) on delete restrict,
  tipo             text not null check (tipo in ('radiografia','tomografia','otro')),
  descripcion      text not null,
  estado           text not null default 'indicado' check (estado in ('indicado','realizado','informado')),
  fecha_indicacion date not null default current_date,
  archivo_path     text,
  archivo_nombre   text,
  archivo_mime     text check (archivo_mime is null or archivo_mime in
                     ('application/pdf','image/jpeg','image/png','image/webp')),
  informe          text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index idx_examenes_atencion on public.examenes_auxiliares (atencion_id);

create table public.examen_auxiliar_piezas (
  id          uuid primary key default gen_random_uuid(),
  examen_id   uuid not null references public.examenes_auxiliares(id) on delete cascade,
  pieza_fdi   smallint not null references public.catalogo_piezas_fdi(codigo),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (examen_id, pieza_fdi)
);

-- ---------------------------------------------------------------------
-- 12. Catálogo de hallazgos NTS N.° 150-MINSA/2019/DGIESP
--     codigo : clave única (coincide con la sigla salvo colisiones: POS_D vs D)
--     sigla  : lo que se escribe en el recuadro de la pieza
--     nivel  : 'pieza' (sin superficies) | 'superficie' (>= 1 superficie)
--     regla_color : 'azul' | 'rojo' | 'segun_estado' (bueno=azul, malo=rojo)
--     Contrastado con el numeral 5.3 de la NTS N.° 150-MINSA/2019/DGIESP.
--     (Fluorosis no es hallazgo gráfico: se detalla en Especificaciones.)
-- ---------------------------------------------------------------------
create table public.catalogo_hallazgos_nts (
  codigo          text primary key,
  sigla           text,
  nombre          text not null,
  categoria       text not null,
  nivel           text not null check (nivel in ('pieza','superficie')),
  regla_color     text not null check (regla_color in ('azul','rojo','segun_estado')),
  requiere_rango  boolean not null default false,   -- abarca varias piezas (pieza_fdi_fin)
  representacion  text not null,                    -- cómo lo dibuja el gráfico oficial
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

insert into public.catalogo_hallazgos_nts
  (codigo, sigla, nombre, categoria, nivel, regla_color, requiere_rango, representacion) values
-- Caries
('MB',  'MB',  'Mancha blanca',                   'Caries',                  'superficie','rojo',false,'Superficie pintada + sigla'),
('CE',  'CE',  'Caries de esmalte',               'Caries',                  'superficie','rojo',false,'Superficie pintada + sigla'),
('CD',  'CD',  'Caries de dentina',               'Caries',                  'superficie','rojo',false,'Superficie pintada + sigla'),
('CDP', 'CDP', 'Caries de dentina profunda',      'Caries',                  'superficie','rojo',false,'Superficie pintada + sigla'),
-- Defectos del esmalte
('HP',  'HP',  'Hipoplasia del esmalte',          'Defectos del esmalte',    'pieza','rojo',false,'Sigla en el recuadro'),
('HM',  'HM',  'Hipomineralización',              'Defectos del esmalte',    'pieza','rojo',false,'Sigla en el recuadro'),
('O',   'O',   'Opacidad del esmalte',            'Defectos del esmalte',    'pieza','rojo',false,'Sigla en el recuadro'),
('D',   'D',   'Decoloración del esmalte',        'Defectos del esmalte',    'pieza','rojo',false,'Sigla en el recuadro'),
-- Sellante y fosas/fisuras
('S',   'S',   'Sellante',                        'Sellante',                'superficie','segun_estado',false,'Sigla en el recuadro'),
('FFP', 'FFP', 'Fosas y fisuras profundas',       'Fosas y fisuras',         'superficie','azul',false,'Sigla en el recuadro'),
-- Restauración definitiva
('AM',  'AM',  'Amalgama dental',                 'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
('R',   'R',   'Resina compuesta',                'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
('IV',  'IV',  'Ionómero de vidrio',              'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
('IM',  'IM',  'Incrustación metálica',           'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
('IE',  'IE',  'Incrustación estética',           'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
('C',   'C',   'Carilla estética',                'Restauración definitiva', 'superficie','segun_estado',false,'Superficie pintada + sigla'),
-- Restauración temporal
('RT',  null,  'Restauración temporal',           'Restauración temporal',   'superficie','rojo',false,'Contorno rojo de las superficies comprometidas (sin sigla)'),
-- Coronas
('CM',  'CM',  'Corona metálica',                 'Corona',                  'pieza','segun_estado',false,'Sigla + contorno de la corona'),
('CF',  'CF',  'Corona metal fenestrada',         'Corona',                  'pieza','segun_estado',false,'Sigla + contorno de la corona'),
('CMC', 'CMC', 'Corona metal cerámica',           'Corona',                  'pieza','segun_estado',false,'Sigla + contorno de la corona'),
('CV',  'CV',  'Corona veneer',                   'Corona',                  'pieza','segun_estado',false,'Sigla + contorno de la corona'),
('CJ',  'CJ',  'Corona jacket',                   'Corona',                  'pieza','segun_estado',false,'Sigla + contorno de la corona'),
('CT',  'CT',  'Corona temporal',                 'Corona temporal',         'pieza','rojo',false,'Sigla + contorno de la corona'),
-- Tratamiento pulpar
('TC',  'TC',  'Tratamiento de conductos',        'Tratamiento pulpar',      'pieza','segun_estado',false,'Línea en la raíz + sigla'),
('PC',  'PC',  'Pulpectomía',                     'Tratamiento pulpar',      'pieza','segun_estado',false,'Línea en la raíz + sigla'),
('PP',  'PP',  'Pulpotomía',                      'Tratamiento pulpar',      'pieza','segun_estado',false,'Línea en la cámara + sigla'),
-- Implante, remanente, movilidad, desgaste
('EM',  null,  'Espigo-muñón',                   'Espigo-muñón',            'pieza','segun_estado',false,'Línea vertical en la raíz unida a un cuadrado en la corona'),
('IMP', 'IMP', 'Implante dental',                 'Implante',                'pieza','segun_estado',false,'Sigla en el recuadro'),
('RR',  'RR',  'Remanente radicular',             'Remanente radicular',     'pieza','rojo',false,'Sigla en el recuadro'),
('M1',  'M1',  'Movilidad grado 1',               'Movilidad',               'pieza','rojo',false,'Sigla en el recuadro'),
('M2',  'M2',  'Movilidad grado 2',               'Movilidad',               'pieza','rojo',false,'Sigla en el recuadro'),
('M3',  'M3',  'Movilidad grado 3',               'Movilidad',               'pieza','rojo',false,'Sigla en el recuadro'),
('DES', 'DES', 'Superficie desgastada',           'Desgaste',                'superficie','rojo',false,'Sigla en el recuadro'),
-- Posición
('POS_M','M',  'Mesializado',                     'Posición dentaria',       'pieza','azul',false,'Sigla en el recuadro'),
('POS_D','D',  'Distalizado',                     'Posición dentaria',       'pieza','azul',false,'Sigla en el recuadro'),
('POS_V','V',  'Vestibularizado',                 'Posición dentaria',       'pieza','azul',false,'Sigla en el recuadro'),
('POS_P','P',  'Palatinizado',                    'Posición dentaria',       'pieza','azul',false,'Sigla en el recuadro'),
('POS_L','L',  'Lingualizado',                    'Posición dentaria',       'pieza','azul',false,'Sigla en el recuadro'),
-- Anomalías de tamaño, ubicación, erupción
('MAC', 'MAC', 'Macrodoncia',                     'Anomalía de tamaño',      'pieza','azul',false,'Sigla en el recuadro'),
('MIC', 'MIC', 'Microdoncia',                     'Anomalía de tamaño',      'pieza','azul',false,'Sigla en el recuadro'),
('E',   'E',   'Pieza ectópica',                  'Anomalía de ubicación',   'pieza','azul',false,'Sigla en el recuadro'),
('I',   'I',   'Pieza impactada',                 'Anomalía de ubicación',   'pieza','azul',false,'Sigla en el recuadro'),
('AUS', null,  'Pieza ausente',                   'Ausencia',                'pieza','azul',false,'Aspa azul sobre la pieza'),
('FRA', null,  'Fractura (corona o raíz)',        'Fractura',                'pieza','rojo',false,'Línea roja en corona o raíz'),
('PE',  null,  'Pieza en erupción',               'Erupción',                'pieza','azul',false,'Flecha en zigzag azul'),
('EXT', null,  'Pieza extruida',                  'Posición vertical',       'pieza','azul',false,'Flecha vertical azul hacia oclusal'),
('INT', null,  'Pieza intruida',                  'Posición vertical',       'pieza','azul',false,'Flecha vertical azul hacia apical'),
-- Otras anomalías
('DIA', null,  'Diastema',                        'Anomalía de posición',    'pieza','azul',true, 'Paréntesis invertido azul entre las piezas'),
('GIR', null,  'Giroversión',                     'Anomalía de posición',    'pieza','azul',false,'Flecha curva azul en sentido de la giroversión, a nivel oclusal'),
('TRA', null,  'Transposición',                   'Anomalía de posición',    'pieza','azul',true, 'Dos flechas curvas azules entrecruzadas a la altura de los números'),
('SUP', 'S',   'Pieza supernumeraria',            'Anomalía de número',      'pieza','azul',true, 'Letra S en circunferencia azul entre los ápices de las piezas adyacentes'),
('FUS', null,  'Fusión',                          'Anomalía de forma',       'pieza','azul',true, 'Dos circunferencias interceptadas azules encerrando los números'),
('GEM', null,  'Geminación',                      'Anomalía de forma',       'pieza','azul',false,'Circunferencia azul encerrando el número'),
('CLA', null,  'Pieza clavija',                   'Anomalía de forma',       'pieza','azul',false,'Triángulo azul circunscribiendo el número'),
-- Edentulismo, prótesis y ortodoncia
('ETO', null,  'Edéntulo total',                  'Edentulismo',             'pieza','azul',true, 'Línea recta horizontal azul sobre las coronas de las piezas ausentes'),
('PF',  null,  'Prótesis fija',                   'Prótesis',                'pieza','segun_estado',true,'Línea horizontal (extensión del puente) con líneas verticales sobre los pilares, a nivel de ápices'),
('PR',  null,  'Prótesis removible',              'Prótesis',                'pieza','segun_estado',true,'Dos líneas horizontales paralelas a nivel de ápices'),
('PT',  null,  'Prótesis total',                  'Prótesis',                'pieza','segun_estado',true,'Dos líneas rectas paralelas horizontales sobre las coronas del maxilar'),
('AOF', null,  'Aparato ortodóntico fijo',        'Ortodoncia',              'pieza','segun_estado',true,'Cuadrados con cruz en los ápices de las piezas extremas, unidos por línea recta'),
('AOR', null,  'Aparato ortodóntico removible',   'Ortodoncia',              'pieza','segun_estado',true,'Línea en zig-zag a la altura de los ápices');

-- ---------------------------------------------------------------------
-- 13. Odontogramas y hallazgos
-- ---------------------------------------------------------------------
create table public.odontogramas (
  id              uuid primary key default gen_random_uuid(),
  episodio_id     uuid not null references public.episodios_tratamiento(id) on delete restrict,
  tipo            text not null check (tipo in ('inicial','evolucion')),
  estado          text not null default 'borrador' check (estado in ('borrador','firmado')),
  firmado_por     uuid references public.perfiles(id) on delete restrict,
  firmado_en      timestamptz,
  especificaciones text,   -- NTS 150: aquí se indican exámenes auxiliares citando la pieza
  observaciones   text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (episodio_id, tipo),   -- un par inicial/evolución por episodio
  constraint chk_odontograma_firma check (
    (estado = 'firmado' and firmado_por is not null and firmado_en is not null)
    or (estado = 'borrador' and firmado_por is null and firmado_en is null))
);

create table public.odontograma_hallazgos (
  id               uuid primary key default gen_random_uuid(),
  odontograma_id   uuid not null references public.odontogramas(id) on delete cascade,
  pieza_fdi        smallint not null references public.catalogo_piezas_fdi(codigo),
  pieza_fdi_fin    smallint references public.catalogo_piezas_fdi(codigo),  -- hallazgos que abarcan varias piezas
  superficies      text[] not null default '{}' check (superficies <@ array['V','P','L','M','D','O','I']),
  zona             text check (zona in ('corona','raiz')),                 -- p. ej. fractura
  codigo_nts       text not null references public.catalogo_hallazgos_nts(codigo),
  estado           text not null check (estado in ('bueno','malo')),
  color            text not null check (color in ('azul','rojo')),         -- NTS 150: solo dos colores
  descripcion      text,
  plan_detalle_id  uuid references public.plan_tratamiento_detalle(id) on delete restrict, -- obligatorio en evolución
  fecha            date not null default current_date,
  autor_id         uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint chk_hallazgo_color_estado check (
    (color = 'azul' and estado = 'bueno') or (color = 'rojo' and estado = 'malo')),
  constraint chk_hallazgo_rango check (pieza_fdi_fin is null or pieza_fdi_fin <> pieza_fdi)
);
create index idx_hallazgos_odontograma on public.odontograma_hallazgos (odontograma_id);
create index idx_hallazgos_pieza       on public.odontograma_hallazgos (pieza_fdi);
create index idx_odontogramas_episodio on public.odontogramas (episodio_id);

-- 13.1 Bloqueo del odontograma INICIAL firmado (inalterable, sin enmiendas)
create or replace function public.fn_odontograma_bloqueo()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if new.tipo = 'inicial' and new.estado = 'firmado' then
      raise exception 'El odontograma inicial se crea en borrador y se firma despues.' using errcode = '42501';
    end if;
    return new;
  end if;

  if old.tipo = 'inicial' and old.estado = 'firmado' then
    raise exception 'Odontograma inicial firmado: bloqueado e inalterable (NTS 150-MINSA/2019/DGIESP).'
      using errcode = '42501';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;

  if new.tipo <> old.tipo or new.episodio_id <> old.episodio_id then
    raise exception 'No se puede cambiar el tipo ni el episodio de un odontograma.' using errcode = '23514';
  end if;
  if old.estado = 'firmado' and new.estado = 'borrador' then
    raise exception 'Un odontograma firmado no puede volver a borrador.' using errcode = '23514';
  end if;
  if old.estado = 'borrador' and new.estado = 'firmado' then
    new.firmado_en  := now();
    new.firmado_por := coalesce(auth.uid(), new.firmado_por);
    if not exists (select 1 from public.perfiles p
                   where p.id = new.firmado_por and p.rol = 'odontologo' and p.activo) then
      raise exception 'Solo un odontologo activo puede firmar el odontograma.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger trg_odontogramas_bloqueo
  before insert or update or delete on public.odontogramas
  for each row execute function public.fn_odontograma_bloqueo();

create or replace function public.fn_hallazgo_bloqueo()
returns trigger language plpgsql as $$
begin
  if tg_op in ('UPDATE','DELETE') and exists (
       select 1 from public.odontogramas o
       where o.id = old.odontograma_id and o.tipo = 'inicial' and o.estado = 'firmado') then
    raise exception 'Odontograma inicial firmado: sus hallazgos no se pueden modificar ni eliminar.'
      using errcode = '42501';
  end if;
  if tg_op in ('INSERT','UPDATE') and exists (
       select 1 from public.odontogramas o
       where o.id = new.odontograma_id and o.tipo = 'inicial' and o.estado = 'firmado') then
    raise exception 'Odontograma inicial firmado: no se pueden agregar hallazgos.'
      using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;

create trigger trg_hallazgos_a_bloqueo
  before insert or update or delete on public.odontograma_hallazgos
  for each row execute function public.fn_hallazgo_bloqueo();

-- 13.2 Validación de hallazgos contra el catálogo NTS 150
create or replace function public.fn_hallazgo_validar()
returns trigger language plpgsql as $$
declare
  c public.catalogo_hallazgos_nts%rowtype;
  o public.odontogramas%rowtype;
  d public.plan_tratamiento_detalle%rowtype;
  p public.planes_tratamiento%rowtype;
begin
  select * into c from public.catalogo_hallazgos_nts where codigo = new.codigo_nts;

  if (c.regla_color = 'azul' and new.color <> 'azul')
     or (c.regla_color = 'rojo' and new.color <> 'rojo') then
    raise exception 'El hallazgo % solo admite color %.', c.codigo, c.regla_color using errcode = '23514';
  end if;
  if c.nivel = 'superficie' and cardinality(new.superficies) = 0 then
    raise exception 'El hallazgo % se marca por superficie: indique al menos una.', c.codigo using errcode = '23514';
  end if;
  if c.nivel = 'pieza' and cardinality(new.superficies) > 0 then
    raise exception 'El hallazgo % se marca por pieza completa, sin superficies.', c.codigo using errcode = '23514';
  end if;
  if c.requiere_rango and new.pieza_fdi_fin is null then
    raise exception 'El hallazgo % abarca varias piezas: indique pieza_fdi_fin.', c.codigo using errcode = '23514';
  end if;
  if not c.requiere_rango and new.pieza_fdi_fin is not null then
    raise exception 'El hallazgo % no admite pieza_fdi_fin.', c.codigo using errcode = '23514';
  end if;

  -- Odontograma de evolución: solo procedimientos culminados del plan del mismo episodio
  select * into o from public.odontogramas where id = new.odontograma_id;
  if o.tipo = 'evolucion' then
    if new.plan_detalle_id is null then
      raise exception 'En el odontograma de evolucion cada registro debe vincularse a un procedimiento culminado del plan.'
        using errcode = '23514';
    end if;
    select * into d from public.plan_tratamiento_detalle where id = new.plan_detalle_id;
    select * into p from public.planes_tratamiento where id = d.plan_id;
    if d.estado <> 'culminado' or p.episodio_id <> o.episodio_id then
      raise exception 'El procedimiento debe estar culminado y pertenecer al plan de este episodio.'
        using errcode = '23514';
    end if;
  end if;
  return new;
end $$;

create trigger trg_hallazgos_b_validar
  before insert or update on public.odontograma_hallazgos
  for each row execute function public.fn_hallazgo_validar();

-- ---------------------------------------------------------------------
-- 14. Pagos
-- ---------------------------------------------------------------------
create table public.pagos (
  id               uuid primary key default gen_random_uuid(),
  numero_recibo    bigint generated always as identity unique,
  paciente_id      uuid not null references public.pacientes(id) on delete restrict,
  plan_id          uuid references public.planes_tratamiento(id) on delete restrict,
  cita_id          uuid references public.citas(id) on delete set null,
  monto            numeric(10,2) not null check (monto > 0),
  fecha            date not null default current_date,
  medio_pago       text not null check (medio_pago in ('efectivo','yape_plin','tarjeta','transferencia')),
  observacion      text,
  anulado          boolean not null default false,
  motivo_anulacion text,
  registrado_por   uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint chk_pago_anulacion check (not anulado or length(btrim(coalesce(motivo_anulacion,''))) > 0)
);
create index idx_pagos_paciente on public.pagos (paciente_id, fecha desc);
create index idx_pagos_plan     on public.pagos (plan_id);
create index idx_pagos_cita     on public.pagos (cita_id);

-- Pagos: coherencia paciente/plan/cita y solo se puede anular (no reescribir)
create or replace function public.fn_pago_validar()
returns trigger language plpgsql as $$
begin
  if new.plan_id is not null and not exists (
       select 1 from public.planes_tratamiento pl
       join public.episodios_tratamiento e on e.id = pl.episodio_id
       where pl.id = new.plan_id and e.paciente_id = new.paciente_id) then
    raise exception 'El plan no pertenece al paciente del pago.' using errcode = '23514';
  end if;
  if new.cita_id is not null and not exists (
       select 1 from public.citas c where c.id = new.cita_id and c.paciente_id = new.paciente_id) then
    raise exception 'La cita no pertenece al paciente del pago.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if (new.monto, new.fecha, new.medio_pago, new.paciente_id, new.plan_id, new.cita_id, new.numero_recibo)
       is distinct from
       (old.monto, old.fecha, old.medio_pago, old.paciente_id, old.plan_id, old.cita_id, old.numero_recibo) then
      raise exception 'Un pago registrado no se modifica: anulelo y registre uno nuevo.' using errcode = '42501';
    end if;
    if old.anulado and not new.anulado then
      raise exception 'Un pago anulado no se puede reactivar.' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger trg_pagos_validar
  before insert or update on public.pagos
  for each row execute function public.fn_pago_validar();

-- Saldos (security_invoker: respetan RLS del usuario que consulta; agregan una sola vez, sin subconsultas por fila)
create view public.v_saldo_plan with (security_invoker = true) as
select pl.id as plan_id, e.paciente_id, pl.episodio_id, pl.estado,
       coalesce(d.total, 0) as presupuesto,
       coalesce(g.total, 0) as pagado,
       coalesce(d.total, 0) - coalesce(g.total, 0) as saldo
from public.planes_tratamiento pl
join public.episodios_tratamiento e on e.id = pl.episodio_id
left join (select plan_id, sum(costo) as total from public.plan_tratamiento_detalle group by plan_id) d on d.plan_id = pl.id
left join (select plan_id, sum(monto) as total from public.pagos where not anulado and plan_id is not null group by plan_id) g on g.plan_id = pl.id;

create view public.v_saldo_paciente with (security_invoker = true) as
select pa.id as paciente_id,
       coalesce(p.total, 0) as presupuesto,
       coalesce(g.total, 0) as pagado,
       coalesce(p.total, 0) - coalesce(g.total, 0) as saldo
from public.pacientes pa
left join (select paciente_id, sum(presupuesto) as total from public.v_saldo_plan where estado <> 'cancelado' group by paciente_id) p on p.paciente_id = pa.id
left join (select paciente_id, sum(monto) as total from public.pagos where not anulado group by paciente_id) g on g.paciente_id = pa.id;

-- ---------------------------------------------------------------------
-- 15. Auditoría (quién, cuándo, tabla, operación, valores anteriores y nuevos)
-- ---------------------------------------------------------------------
create table public.auditoria (
  id                bigint generated always as identity primary key,
  fecha             timestamptz not null default now(),
  tabla             text not null,
  registro_id       text,
  operacion         text not null check (operacion in ('INSERT','UPDATE','DELETE')),
  usuario_id        uuid,
  usuario_rol       text,
  datos_anteriores  jsonb,
  datos_nuevos      jsonb
);
create index idx_auditoria_tabla_fecha on public.auditoria (tabla, fecha desc);
create index idx_auditoria_registro    on public.auditoria (registro_id);
create index idx_auditoria_usuario     on public.auditoria (usuario_id);

create or replace function public.fn_auditar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_id text;
begin
  v_id := coalesce(to_jsonb(new)->>'id', to_jsonb(old)->>'id');
  insert into public.auditoria (tabla, registro_id, operacion, usuario_id, usuario_rol, datos_anteriores, datos_nuevos)
  values (tg_table_name, v_id, tg_op, auth.uid(), coalesce(public.rol_actual(), 'sistema'),
          case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
          case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end);
  return null;
end $$;
revoke all on function public.fn_auditar() from public, anon, authenticated;

-- La bitácora es inmutable (ni siquiera el service_role la puede reescribir)
create or replace function public.fn_auditoria_inmutable()
returns trigger language plpgsql as $$
begin
  raise exception 'La tabla de auditoria es de solo anexado.' using errcode = '42501';
end $$;
create trigger trg_auditoria_inmutable
  before update or delete on public.auditoria
  for each row execute function public.fn_auditoria_inmutable();

-- ---------------------------------------------------------------------
-- 16. Triggers updated_at y auditoría
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'perfiles','pacientes','anamnesis','episodios_tratamiento','citas','atenciones','diagnosticos',
    'planes_tratamiento','plan_tratamiento_detalle','recetas','receta_detalle',
    'examenes_auxiliares','examen_auxiliar_piezas','odontogramas','odontograma_hallazgos',
    'pagos','catalogo_hallazgos_nts']
  loop
    execute format('create trigger trg_%1$s_updated_at before update on public.%1$I
                    for each row execute function public.set_updated_at()', t);
  end loop;

  foreach t in array array[
    'perfiles','pacientes','anamnesis','episodios_tratamiento','citas','atenciones','diagnosticos',
    'planes_tratamiento','plan_tratamiento_detalle','recetas','receta_detalle',
    'examenes_auxiliares','examen_auxiliar_piezas','odontogramas','odontograma_hallazgos','pagos']
  loop
    execute format('create trigger trg_%1$s_auditoria after insert or update or delete on public.%1$I
                    for each row execute function public.fn_auditar()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 17. Privilegios y Row Level Security
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;
revoke update, delete on public.auditoria from authenticated;
revoke insert         on public.auditoria from authenticated;
revoke insert, update, delete on public.catalogo_hallazgos_nts, public.catalogo_piezas_fdi from authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'catalogo_piezas_fdi','catalogo_hallazgos_nts','perfiles','pacientes','anamnesis',
    'episodios_tratamiento','citas','atenciones','diagnosticos','planes_tratamiento',
    'plan_tratamiento_detalle','recetas','receta_detalle','examenes_auxiliares',
    'examen_auxiliar_piezas','odontogramas','odontograma_hallazgos','pagos','auditoria']
  loop
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

-- 17.1 Catálogos (datos no clínicos): lectura para usuarios con perfil activo
create policy catalogo_piezas_leer on public.catalogo_piezas_fdi
  for select to authenticated using ((select public.rol_actual()) is not null);
create policy catalogo_nts_leer on public.catalogo_hallazgos_nts
  for select to authenticated using ((select public.rol_actual()) is not null);

-- 17.2 Perfiles
create policy perfiles_leer on public.perfiles for select to authenticated using (
  id = (select auth.uid())
  or (select public.rol_actual()) = 'administrador'
  or (rol = 'odontologo' and activo and (select public.rol_actual()) in ('administrador','asistente','odontologo')));
create policy perfiles_admin_insertar on public.perfiles for insert to authenticated
  with check ((select public.rol_actual()) = 'administrador');
create policy perfiles_admin_actualizar on public.perfiles for update to authenticated
  using ((select public.rol_actual()) = 'administrador')
  with check ((select public.rol_actual()) = 'administrador');

-- 17.3 Pacientes y citas: administración + odontólogo (DELETE solo de fichas sin historial; si no, activo / estado)
create policy pacientes_leer on public.pacientes for select to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy pacientes_insertar on public.pacientes for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy pacientes_actualizar on public.pacientes for update to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'))
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
-- DELETE: solo fichas sin historial (las FK `restrict` de citas, episodios y pagos protegen la historia clínica)
create policy pacientes_eliminar on public.pacientes for delete to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));

create policy citas_leer on public.citas for select to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy citas_insertar on public.citas for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy citas_actualizar on public.citas for update to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'))
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo'));

-- 17.4 Pagos: administración + odontólogo; sin DELETE (se anulan)
create policy pagos_leer on public.pagos for select to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy pagos_insertar on public.pagos for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo')
              and registrado_por = (select auth.uid()));
create policy pagos_actualizar on public.pagos for update to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'))
  with check ((select public.rol_actual()) in ('administrador','asistente','odontologo'));

-- 17.5 Presupuesto: administración lo LEE (para cobrar); el odontólogo lo gestiona
create policy planes_leer on public.planes_tratamiento for select to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));
create policy planes_detalle_leer on public.plan_tratamiento_detalle for select to authenticated
  using ((select public.rol_actual()) in ('administrador','asistente','odontologo'));

-- 17.6 Información clínica: SOLO odontólogo (select / insert / update)
do $$
declare t text;
begin
  foreach t in array array[
    'anamnesis','episodios_tratamiento','diagnosticos','planes_tratamiento',
    'plan_tratamiento_detalle','receta_detalle','examenes_auxiliares',
    'examen_auxiliar_piezas','odontogramas','odontograma_hallazgos']
  loop
    if t not in ('planes_tratamiento','plan_tratamiento_detalle') then
      execute format($f$create policy %1$s_odontologo_leer on public.%1$I
        for select to authenticated using ((select public.rol_actual()) = 'odontologo')$f$, t);
    end if;
    execute format($f$create policy %1$s_odontologo_insertar on public.%1$I
      for insert to authenticated with check ((select public.rol_actual()) = 'odontologo')$f$, t);
    execute format($f$create policy %1$s_odontologo_actualizar on public.%1$I
      for update to authenticated using ((select public.rol_actual()) = 'odontologo')
      with check ((select public.rol_actual()) = 'odontologo')$f$, t);
  end loop;

  -- DELETE solo en detalles/borradores (los triggers protegen el odontograma inicial firmado)
  foreach t in array array[
    'diagnosticos','plan_tratamiento_detalle','receta_detalle','examen_auxiliar_piezas','odontograma_hallazgos']
  loop
    execute format($f$create policy %1$s_odontologo_eliminar on public.%1$I
      for delete to authenticated using ((select public.rol_actual()) = 'odontologo')$f$, t);
  end loop;
end $$;

create policy odontogramas_odontologo_eliminar on public.odontogramas
  for delete to authenticated
  using ((select public.rol_actual()) = 'odontologo' and estado = 'borrador');

-- Atenciones y recetas: el odontólogo ve todas, pero solo edita las propias
create policy atenciones_odontologo_leer on public.atenciones for select to authenticated
  using ((select public.rol_actual()) = 'odontologo');
create policy atenciones_odontologo_insertar on public.atenciones for insert to authenticated
  with check ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()));
create policy atenciones_odontologo_actualizar on public.atenciones for update to authenticated
  using ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()))
  with check ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()));

create policy recetas_odontologo_leer on public.recetas for select to authenticated
  using ((select public.rol_actual()) = 'odontologo');
create policy recetas_odontologo_insertar on public.recetas for insert to authenticated
  with check ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()));
create policy recetas_odontologo_actualizar on public.recetas for update to authenticated
  using ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()))
  with check ((select public.rol_actual()) = 'odontologo' and odontologo_id = (select auth.uid()));

-- Administración: solo lectura de anamnesis y odontograma
do $$
declare t text;
begin
  foreach t in array array['anamnesis','episodios_tratamiento','odontogramas','odontograma_hallazgos']
  loop
    execute format($f$create policy %1$s_admin_leer on public.%1$I
      for select to authenticated using ((select public.rol_actual()) in ('administrador','asistente'))$f$, t);
  end loop;
end $$;

-- 17.7 Auditoría: solo lectura para el administrador (se escribe vía trigger)
create policy auditoria_admin_leer on public.auditoria for select to authenticated
  using ((select public.rol_actual()) = 'administrador');

-- 17.8 Vistas de saldo
revoke all on public.v_saldo_plan, public.v_saldo_paciente from anon;
grant select on public.v_saldo_plan, public.v_saldo_paciente to authenticated;

-- ---------------------------------------------------------------------
-- 17.9 Funciones atómicas de la revisión clínica (receta y examen con sus filas hijas)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- 18. Storage: bucket privado `examenes` (PDF e imágenes, máx. 20 MB)
--     Ruta: <paciente_id>/<examen_id>/<archivo>. Solo el odontólogo accede.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('examenes', 'examenes', false, 20971520,
        array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy examenes_storage_leer on storage.objects for select to authenticated
  using (bucket_id = 'examenes' and (select public.rol_actual()) = 'odontologo');
create policy examenes_storage_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'examenes' and (select public.rol_actual()) = 'odontologo');
create policy examenes_storage_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'examenes' and (select public.rol_actual()) = 'odontologo')
  with check (bucket_id = 'examenes' and (select public.rol_actual()) = 'odontologo');
create policy examenes_storage_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'examenes' and (select public.rol_actual()) = 'odontologo');

-- ---------------------------------------------------------------------
-- 18.1 Configuración del centro (datos, logo, firma, horario). Una sola fila.
-- ---------------------------------------------------------------------
create table public.configuracion_centro (
  id                    smallint primary key default 1 check (id = 1),
  razon_social          text not null default 'Centro Odontológico Mego Zarate S.A.C.' check (length(btrim(razon_social)) > 0),
  nombre_comercial      text,
  ruc                   char(11) check (ruc is null or ruc ~ '^[0-9]{11}$'),
  direccion             text,
  ciudad                text,
  telefono              text,
  correo                text check (correo is null or correo ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  logo_path             text,                       -- bucket público `marca`
  firma_path            text,                       -- bucket privado `firmas` (solo el odontólogo)
  firma_nombre          text,                       -- texto bajo la firma (ej. C.D. Luis Mego Zarate)
  firma_cop             text,
  horario               jsonb not null default '{"bloques":[{"inicio":"06:00","fin":"12:00"},{"inicio":"16:00","fin":"20:00"}]}'::jsonb,
  duracion_cita_defecto smallint not null default 30 check (duracion_cita_defecto between 5 and 480),
  mensaje_pie_recibo    text,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
insert into public.configuracion_centro (id, nombre_comercial, direccion, ciudad, telefono)
values (1, 'Mego Zárate', 'Av. Manuel Vera Enriquez 497 - Casino Militar - Urb. Las Quintanas', 'Trujillo', '044 - 294773 - Móvil 926 911 018')
on conflict (id) do nothing;

-- Validación del horario: 1 a 4 bloques "HH:MM", inicio < fin, sin superposición
create or replace function public.fn_validar_horario()
returns trigger language plpgsql as $$
declare
  b jsonb; ini int; fin int; fin_previo int := -1; n int;
  re text := '^(([01][0-9]|2[0-3]):[0-5][0-9]|24:00)$';
begin
  if jsonb_typeof(new.horario->'bloques') is distinct from 'array' then
    raise exception 'El horario debe contener una lista de bloques.' using errcode = '23514';
  end if;
  n := jsonb_array_length(new.horario->'bloques');
  if n < 1 or n > 4 then
    raise exception 'El horario debe tener entre 1 y 4 bloques de atención.' using errcode = '23514';
  end if;
  for b in select value from jsonb_array_elements(new.horario->'bloques') order by value->>'inicio' loop
    if coalesce(b->>'inicio', '') !~ re or coalesce(b->>'fin', '') !~ re then
      raise exception 'Cada bloque necesita una hora de inicio y de fin válidas (HH:MM).' using errcode = '23514';
    end if;
    ini := split_part(b->>'inicio', ':', 1)::int * 60 + split_part(b->>'inicio', ':', 2)::int;
    fin := split_part(b->>'fin', ':', 1)::int * 60 + split_part(b->>'fin', ':', 2)::int;
    if fin <= ini then
      raise exception 'En cada bloque la hora de fin debe ser posterior a la de inicio.' using errcode = '23514';
    end if;
    if ini < fin_previo then
      raise exception 'Los bloques de atención no pueden superponerse.' using errcode = '23514';
    end if;
    fin_previo := fin;
  end loop;
  return new;
end $$;

create trigger trg_configuracion_validar_horario
  before insert or update on public.configuracion_centro
  for each row execute function public.fn_validar_horario();
create trigger trg_configuracion_centro_updated_at
  before update on public.configuracion_centro
  for each row execute function public.set_updated_at();
create trigger trg_configuracion_centro_auditoria
  after insert or update or delete on public.configuracion_centro
  for each row execute function public.fn_auditar();

-- Solo el odontólogo puede cambiar la firma
create or replace function public.fn_config_firma_solo_odontologo()
returns trigger language plpgsql as $$
begin
  if (new.firma_path, new.firma_nombre, new.firma_cop) is distinct from (old.firma_path, old.firma_nombre, old.firma_cop)
     and coalesce(public.rol_actual(), 'sistema') not in ('odontologo', 'sistema') then
    raise exception 'Solo el odontólogo puede cambiar su firma.' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_configuracion_firma
  before update on public.configuracion_centro
  for each row execute function public.fn_config_firma_solo_odontologo();

-- Permisos editables por rol (solo el administrador los cambia)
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

alter table public.configuracion_centro enable row level security;
revoke all on public.configuracion_centro from anon;
revoke insert, delete, truncate, references, trigger on public.configuracion_centro from authenticated;

create policy configuracion_leer on public.configuracion_centro for select to authenticated
  using ((select public.rol_actual()) is not null);
create policy configuracion_actualizar on public.configuracion_centro for update to authenticated
  using ((select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'))
  with check ((select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'));

-- Storage: logo (bucket público, 1 MB) y firma (bucket privado, solo odontólogo)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marca', 'marca', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('firmas', 'firmas', false, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy marca_escribir on storage.objects for insert to authenticated
  with check (bucket_id = 'marca' and (select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'));
create policy marca_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'marca' and (select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'))
  with check (bucket_id = 'marca' and (select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'));
create policy marca_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'marca' and (select public.rol_actual()) in ('asistente', 'odontologo', 'administrador'));

create policy firmas_leer on storage.objects for select to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_escribir on storage.objects for insert to authenticated
  with check (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_actualizar on storage.objects for update to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo')
  with check (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');
create policy firmas_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'firmas' and (select public.rol_actual()) = 'odontologo');

-- ---------------------------------------------------------------------
-- 19. Recomendaciones de configuración (en el panel de Supabase)
--   * Authentication > Providers > Email: DESACTIVAR "Allow new users to sign up".
--     Los usuarios los crea el administrador. (Aun así, un usuario nuevo queda con
--     perfil inactivo y sin acceso hasta que se active.)
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 20. Activar al primer administrador (ejecutar DESPUÉS de crear el usuario en Auth)
--   update public.perfiles
--      set rol = 'administrador', activo = true, nombres = 'Nombre', apellidos = 'Apellido'
--    where id = (select id from auth.users where email = 'admin@correo.com');
-- ---------------------------------------------------------------------

-- ---------------------------------------------------------------------
-- 21. Diagrama entidad-relación (Mermaid)
-- ---------------------------------------------------------------------
/*
erDiagram
  AUTH_USERS ||--o| PERFILES : "tiene"
  PACIENTES ||--o| ANAMNESIS : "tiene"
  PACIENTES ||--o{ EPISODIOS_TRATAMIENTO : "inicia"
  PACIENTES ||--o{ CITAS : "agenda"
  PACIENTES ||--o{ PAGOS : "realiza"
  PERFILES ||--o{ CITAS : "atiende (odontologo)"
  PERFILES ||--o{ ATENCIONES : "realiza"
  PERFILES ||--o{ RECETAS : "emite"
  EPISODIOS_TRATAMIENTO ||--o{ ATENCIONES : "agrupa"
  EPISODIOS_TRATAMIENTO ||--o| PLANES_TRATAMIENTO : "tiene"
  EPISODIOS_TRATAMIENTO ||--|{ ODONTOGRAMAS : "inicial y evolucion"
  CITAS ||--o{ ATENCIONES : "origina"
  CITAS ||--o{ PAGOS : "cobra"
  CITAS ||--o| CITAS : "reprogramada_de"
  ATENCIONES ||--o{ DIAGNOSTICOS : "registra"
  ATENCIONES ||--o{ RECETAS : "genera"
  ATENCIONES ||--o{ EXAMENES_AUXILIARES : "indica"
  RECETAS ||--|{ RECETA_DETALLE : "contiene"
  EXAMENES_AUXILIARES ||--|{ EXAMEN_AUXILIAR_PIEZAS : "se refiere a"
  PLANES_TRATAMIENTO ||--|{ PLAN_TRATAMIENTO_DETALLE : "detalla"
  PLANES_TRATAMIENTO ||--o{ PAGOS : "se paga con"
  DIAGNOSTICOS ||--o{ PLAN_TRATAMIENTO_DETALLE : "motiva"
  ODONTOGRAMAS ||--o{ ODONTOGRAMA_HALLAZGOS : "contiene"
  PLAN_TRATAMIENTO_DETALLE ||--o{ ODONTOGRAMA_HALLAZGOS : "culminado en evolucion"
  CATALOGO_HALLAZGOS_NTS ||--o{ ODONTOGRAMA_HALLAZGOS : "clasifica"
  CATALOGO_PIEZAS_FDI ||--o{ ODONTOGRAMA_HALLAZGOS : "pieza"
  CATALOGO_PIEZAS_FDI ||--o{ EXAMEN_AUXILIAR_PIEZAS : "pieza"
  CATALOGO_PIEZAS_FDI ||--o{ PLAN_TRATAMIENTO_DETALLE : "pieza"
  CATALOGO_PIEZAS_FDI ||--o{ DIAGNOSTICOS : "pieza"
  PERFILES ||--o{ ODONTOGRAMA_HALLAZGOS : "autor"
  PERFILES ||--o{ ODONTOGRAMAS : "firma"
  PERFILES ||--o{ AUDITORIA : "origina"
*/

-- ---------------------------------------------------------------------
-- 19. Métodos de pago, catálogo de tratamientos y gastos (migración 010)
-- ---------------------------------------------------------------------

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

-- ---------------------------------------------------------------------
-- 20. Flujo de citas y ortodoncia (migración 011)
-- ---------------------------------------------------------------------

-- 1. Tipos de cita (catálogo editable en Configuración): definen si se espera cobro
create table if not exists public.tipos_cita (
  codigo      text primary key check (codigo ~ '^[a-z0-9_]{2,30}$'),
  nombre      text not null check (length(btrim(nombre)) > 0),
  cobra       boolean not null default true,
  color       text not null default '#016d94' check (color ~ '^#[0-9a-fA-F]{6}$'),
  icono       text not null default 'diente',
  activo      boolean not null default true,
  orden       smallint not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
insert into public.tipos_cita (codigo, nombre, cobra, color, icono, orden) values
  ('primera_consulta', 'Primera consulta', false, '#8e5ea2', 'estetoscopio', 1), ('tratamiento', 'Tratamiento', true, '#016d94', 'diente', 2),
  ('ortodoncia', 'Ortodoncia', true, '#27ae60', 'sonrisa', 3), ('control', 'Control', false, '#f39c12', 'calendario', 4)
on conflict (codigo) do nothing;

alter table public.tipos_cita enable row level security;
revoke all on public.tipos_cita from anon;
revoke truncate, references, trigger on public.tipos_cita from authenticated;
drop policy if exists tipos_cita_leer on public.tipos_cita;
create policy tipos_cita_leer on public.tipos_cita for select to authenticated using ((select public.rol_actual()) is not null);
drop policy if exists tipos_cita_insertar on public.tipos_cita;
create policy tipos_cita_insertar on public.tipos_cita for insert to authenticated with check ((select public.rol_actual()) = 'administrador');
drop policy if exists tipos_cita_actualizar on public.tipos_cita;
create policy tipos_cita_actualizar on public.tipos_cita for update to authenticated
  using ((select public.rol_actual()) = 'administrador') with check ((select public.rol_actual()) = 'administrador');

-- Color para etiquetar cada tratamiento del catálogo
alter table public.tratamientos add column if not exists color text not null default '#016d94' check (color ~ '^#[0-9a-fA-F]{6}$');

-- 2. Citas: tipo (referencia al catálogo) y nuevo estado «llego» (el paciente ya está en la clínica)
alter table public.citas add column if not exists tipo text not null default 'tratamiento';
alter table public.citas drop constraint if exists citas_tipo_check;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'citas_tipo_fkey') then
    alter table public.citas add constraint citas_tipo_fkey foreign key (tipo) references public.tipos_cita(codigo) on update cascade;
  end if;
end $$;

alter table public.citas drop constraint if exists citas_estado_check;
alter table public.citas add constraint citas_estado_check
  check (estado in ('programada', 'confirmada', 'llego', 'atendida', 'cancelada', 'reprogramada', 'no_asistio'));

-- «llego» ocupa el horario igual que programada/confirmada/atendida
alter table public.citas drop constraint if exists ex_cita_sin_solape;
alter table public.citas add constraint ex_cita_sin_solape exclude using gist (
  odontologo_id with =,
  tsrange(fecha + hora_inicio, fecha + hora_inicio + make_interval(mins => duracion_min)) with &&
) where (estado in ('programada', 'confirmada', 'llego', 'atendida'));

-- 3. Bloqueos de agenda (el administrador o el asistente los crean; se eliminan al dejar de aplicar)
create table if not exists public.bloqueos_agenda (
  id             uuid primary key default gen_random_uuid(),
  odontologo_id  uuid not null references public.perfiles(id) on delete cascade,
  fecha          date not null,
  hora_inicio    time not null,
  hora_fin       time not null,
  motivo         text,
  created_by     uuid default auth.uid() references public.perfiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  constraint chk_bloqueo_horas check (hora_fin > hora_inicio)
);
create index if not exists idx_bloqueos_fecha on public.bloqueos_agenda (fecha, odontologo_id);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_tipos_cita_updated_at') then
    create trigger trg_tipos_cita_updated_at before update on public.tipos_cita for each row execute function public.set_updated_at();
    create trigger trg_tipos_cita_auditoria after insert or update or delete on public.tipos_cita for each row execute function public.fn_auditar();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_bloqueos_agenda_updated_at') then
    create trigger trg_bloqueos_agenda_updated_at before update on public.bloqueos_agenda for each row execute function public.set_updated_at();
  end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_bloqueos_agenda_auditoria') then
    create trigger trg_bloqueos_agenda_auditoria after insert or update or delete on public.bloqueos_agenda for each row execute function public.fn_auditar();
  end if;
end $$;

alter table public.bloqueos_agenda enable row level security;
revoke all on public.bloqueos_agenda from anon;
revoke truncate, references, trigger on public.bloqueos_agenda from authenticated;
drop policy if exists bloqueos_leer on public.bloqueos_agenda;
create policy bloqueos_leer on public.bloqueos_agenda for select to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists bloqueos_insertar on public.bloqueos_agenda;
create policy bloqueos_insertar on public.bloqueos_agenda for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador', 'asistente'));
drop policy if exists bloqueos_eliminar on public.bloqueos_agenda;
create policy bloqueos_eliminar on public.bloqueos_agenda for delete to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente'));

-- 4. Plan de ortodoncia: mensualidad (referencial, no obligatoria) y fase
alter table public.planes_tratamiento add column if not exists es_ortodoncia boolean not null default false;
alter table public.planes_tratamiento add column if not exists mensualidad numeric(10, 2) check (mensualidad is null or mensualidad > 0);
alter table public.planes_tratamiento add column if not exists fase text not null default 'tratamiento';
alter table public.planes_tratamiento drop constraint if exists planes_tratamiento_fase_check;
alter table public.planes_tratamiento add constraint planes_tratamiento_fase_check check (fase in ('tratamiento', 'retencion'));

-- ---------------------------------------------------------------------
-- 21. Anamnesis por consulta y archivos del paciente (migración 012)
-- ---------------------------------------------------------------------
-- 1. Anamnesis por consulta
alter table public.anamnesis drop constraint if exists anamnesis_paciente_id_key;
alter table public.anamnesis add column if not exists fecha date not null default current_date;
alter table public.anamnesis add column if not exists tipo text not null default 'primera_consulta';
alter table public.anamnesis add column if not exists motivo text;
alter table public.anamnesis add column if not exists registrado_por uuid references public.perfiles(id) on delete set null;
create index if not exists idx_anamnesis_paciente on public.anamnesis (paciente_id, fecha desc);

-- «Urgencia» como tipo de consulta (el administrador puede crear otros en Configuración → Tipos de cita)
insert into public.tipos_cita (codigo, nombre, cobra, color, icono, orden) values ('urgencia', 'Urgencia', true, '#e74c3c', 'alerta', 5)
on conflict (codigo) do nothing;

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'anamnesis_tipo_fkey') then
    alter table public.anamnesis add constraint anamnesis_tipo_fkey foreign key (tipo) references public.tipos_cita(codigo) on update cascade;
  end if;
end $$;

-- 2. Archivos del paciente
create table if not exists public.archivos_paciente (
  id            uuid primary key default gen_random_uuid(),
  paciente_id   uuid not null references public.pacientes(id) on delete restrict,
  nombre        text not null check (length(btrim(nombre)) > 0),
  descripcion   text,
  ruta          text not null,
  mime          text not null check (mime in ('application/pdf', 'image/jpeg', 'image/png', 'image/webp')),
  tamano        integer not null check (tamano > 0),
  subido_por    uuid not null default auth.uid() references public.perfiles(id) on delete restrict,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists idx_archivos_paciente on public.archivos_paciente (paciente_id, created_at desc);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'trg_archivos_paciente_updated_at') then
    create trigger trg_archivos_paciente_updated_at before update on public.archivos_paciente for each row execute function public.set_updated_at();
    create trigger trg_archivos_paciente_auditoria after insert or update or delete on public.archivos_paciente for each row execute function public.fn_auditar();
  end if;
end $$;

alter table public.archivos_paciente enable row level security;
revoke all on public.archivos_paciente from anon;
revoke truncate, references, trigger on public.archivos_paciente from authenticated;
drop policy if exists archivos_leer on public.archivos_paciente;
create policy archivos_leer on public.archivos_paciente for select to authenticated
  using ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_insertar on public.archivos_paciente;
create policy archivos_insertar on public.archivos_paciente for insert to authenticated
  with check ((select public.rol_actual()) in ('administrador', 'asistente', 'odontologo') and subido_por = (select auth.uid()));
drop policy if exists archivos_actualizar on public.archivos_paciente;
create policy archivos_actualizar on public.archivos_paciente for update to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'))
  with check ((select public.rol_actual()) in ('administrador', 'odontologo'));
drop policy if exists archivos_eliminar on public.archivos_paciente;
create policy archivos_eliminar on public.archivos_paciente for delete to authenticated
  using ((select public.rol_actual()) in ('administrador', 'odontologo'));

-- Bucket privado `archivos` (PDF e imágenes, máx. 15 MB). Ruta: <paciente_id>/<archivo_id>/<nombre>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('archivos', 'archivos', false, 15728640, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists archivos_storage_leer on storage.objects;
create policy archivos_storage_leer on storage.objects for select to authenticated
  using (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_storage_subir on storage.objects;
create policy archivos_storage_subir on storage.objects for insert to authenticated
  with check (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'asistente', 'odontologo'));
drop policy if exists archivos_storage_eliminar on storage.objects;
create policy archivos_storage_eliminar on storage.objects for delete to authenticated
  using (bucket_id = 'archivos' and (select public.rol_actual()) in ('administrador', 'odontologo'));

-- ---------------------------------------------------------------------
-- 22. Anotaciones sobre archivos (migración 013)
-- ---------------------------------------------------------------------
alter table public.archivos_paciente add column if not exists anotaciones jsonb not null default '[]'::jsonb;

-- ---------------------------------------------------------------------
-- 23. Archivos vinculados a la atención (migración 014)
-- ---------------------------------------------------------------------
-- Es opcional: un archivo puede seguir sin atención. Si la atención se elimina, el archivo se conserva.
alter table public.archivos_paciente add column if not exists atencion_id uuid references public.atenciones(id) on delete set null;
create index if not exists idx_archivos_paciente_atencion on public.archivos_paciente (atencion_id);

-- ---------------------------------------------------------------------
-- 24. Resultados de exámenes como archivos del paciente (migración 015)
-- ---------------------------------------------------------------------
alter table public.archivos_paciente add column if not exists examen_id uuid references public.examenes_auxiliares(id) on delete set null;
create index if not exists idx_archivos_paciente_examen on public.archivos_paciente (examen_id);
