-- Catálogo de tratamientos de ejemplo. Precios REFERENCIALES en soles (S/): ajústelos a las tarifas reales del consultorio
-- (también se pueden editar luego en Configuración → Tratamientos).
-- Ejecute en el SQL Editor de Supabase DESPUÉS de las migraciones 010 y 011. Es repetible: no duplica nombres existentes.

insert into public.tratamientos (nombre, precio, duracion_min, color)
select v.nombre, v.precio, v.duracion, v.color
from (values
  -- Prevención y diagnóstico
  ('Consulta odontológica',                      0.00,  30, '#8e5ea2'),
  ('Profilaxis y destartraje',                  80.00,  45, '#14b8a6'),
  ('Aplicación de flúor',                       40.00,  20, '#14b8a6'),
  ('Sellante de fosas y fisuras (por pieza)',   50.00,  20, '#14b8a6'),
  ('Radiografía periapical',                    25.00,  10, '#64748b'),
  ('Radiografía panorámica',                    70.00,  15, '#64748b'),
  -- Restauraciones
  ('Resina compuesta (por pieza)',             120.00,  40, '#016d94'),
  ('Amalgama (por pieza)',                      90.00,  40, '#016d94'),
  ('Ionómero de vidrio (por pieza)',            80.00,  30, '#016d94'),
  ('Carilla estética (por pieza)',             450.00,  60, '#0ea5e9'),
  -- Endodoncia y prótesis
  ('Tratamiento de conductos (unirradicular)', 350.00,  60, '#e74c3c'),
  ('Tratamiento de conductos (multirradicular)', 550.00, 90, '#e74c3c'),
  ('Corona metal cerámica (por pieza)',        600.00,  60, '#f39c12'),
  ('Corona de zirconio (por pieza)',           900.00,  60, '#f39c12'),
  ('Espigo muñón',                             150.00,  40, '#f39c12'),
  ('Prótesis parcial removible',               800.00,  60, '#f39c12'),
  ('Prótesis total (por maxilar)',            1000.00,  60, '#f39c12'),
  -- Cirugía
  ('Extracción simple',                        100.00,  30, '#e11d74'),
  ('Extracción de tercer molar (cordal)',      250.00,  60, '#e11d74'),
  ('Implante dental (por pieza)',             2500.00,  90, '#e11d74'),
  -- Estética y ortodoncia
  ('Blanqueamiento dental en consultorio',     350.00,  60, '#0ea5e9'),
  ('Ortodoncia: instalación de brackets metálicos', 1500.00, 60, '#27ae60'),
  ('Ortodoncia: control mensual',               80.00,  30, '#27ae60'),
  ('Retenedor / férula de retención',          250.00,  30, '#27ae60'),
  ('Placa de relajación (bruxismo)',           300.00,  30, '#64748b')
) as v(nombre, precio, duracion, color)
where not exists (select 1 from public.tratamientos t where lower(btrim(t.nombre)) = lower(btrim(v.nombre)));
