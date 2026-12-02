-- Reinicio de usuarios para pasar a los roles nuevos: administrador, odontologo y asistente.
-- Ejecute en el SQL Editor de Supabase, DESPUÉS de aplicar migrations/008_rol_asistente.sql.
-- Se hace en tres pasos; revise el resultado de cada SELECT antes de continuar.

-- PASO 1. Ver quién existe hoy (y cuántos registros clínicos tiene cada uno).
select p.id, u.email, p.nombres, p.apellidos, p.rol, p.activo,
       (select count(*) from public.atenciones a where a.odontologo_id = p.id) as atenciones,
       (select count(*) from public.pagos g where g.registrado_por = p.id) as pagos
from public.perfiles p join auth.users u on u.id = p.id
order by p.created_at;

-- PASO 2. Cuentas de PRUEBA (@mego.test). Las que no tienen registros se borran; la que ya tiene historial
-- (odontologo.prueba) no se puede borrar —la base protege la historia clínica— y se desactiva y bloquea.
delete from auth.users
 where email in ('administrador.prueba@mego.test', 'administracion.prueba@mego.test');
update public.perfiles set activo = false
 where id = (select id from auth.users where email = 'odontologo.prueba@mego.test');
update auth.users set banned_until = 'infinity' where email = 'odontologo.prueba@mego.test';

-- PASO 3. Dejar los roles de las cuentas REALES que se quedan (cambie los correos por los suyos):
--   · La cuenta del doctor NO se borra si tiene atenciones; solo confirme su rol.
update public.perfiles set rol = 'odontologo',    activo = true, nombres = 'Luis',  apellidos = 'Mego Zarate'
 where id = (select id from auth.users where email = 'fcaffo18@gmail.com');
update public.perfiles set rol = 'administrador', activo = true, nombres = 'Nombre', apellidos = 'Apellido'
 where id = (select id from auth.users where email = 'godv80018@gmail.com');

-- Para crear un asistente nuevo: primero créele la cuenta en Supabase (Authentication → Users → Add user,
-- con «Auto Confirm User»), o desde la app: Configuración → Equipo → Agregar miembro. Si la creó en Supabase:
-- update public.perfiles set rol = 'asistente', activo = true, nombres = 'Rosa', apellidos = 'Quispe'
--  where id = (select id from auth.users where email = 'correo.del.asistente@ejemplo.com');

-- Verificación final: debe haber, como mucho, 1 odontólogo activo y al menos 1 administrador activo.
select rol, count(*) filter (where activo) as activos, count(*) as total from public.perfiles group by rol order by rol;
