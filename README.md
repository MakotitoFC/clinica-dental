# Sistema de información — Centro Odontológico Mego Zarate S.A.C.

Aplicación web para la atención odontológica: pacientes, anamnesis, odontograma (NTS N.° 150-MINSA/2019/DGIESP),
revisión clínica (atenciones, diagnóstico, plan de tratamiento, recetas, exámenes auxiliares), calendario de citas y pagos.
Reemplaza el registro en Excel y Google Drive.

**Stack:** Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (PostgreSQL, Auth, Storage) ·
`@supabase/ssr` · Zod · lucide-react · [`react-odontogram`](https://www.npmjs.com/package/react-odontogram) 0.5.6.
Sin ORM: el esquema vive únicamente en `supabase/schema.sql`.

---

## 1. Puesta en marcha

### 1.1 Requisitos
Node.js 20 o superior y un proyecto de [Supabase](https://supabase.com).

### 1.2 Base de datos (Supabase → SQL Editor)
Ejecute **en un proyecto vacío**, en este orden:

1. `supabase/schema.sql` — tablas, restricciones, índices, triggers (auditoría, `updated_at`, bloqueo del odontograma
   inicial firmado), RLS, funciones, bucket privado `examenes` y su política. Termina con el diagrama ER en Mermaid.
2. Cree los usuarios (sección 1.3) y actívelos.
3. `supabase/seed.sql` — datos de prueba: 5 pacientes, citas de la semana actual, un odontograma inicial **firmado** con
   hallazgos y uno de evolución, plan de tratamiento, receta, examen y pagos. Requiere un odontólogo activo.

> **¿Ya había ejecutado una versión anterior de `schema.sql`?** No lo vuelva a ejecutar: aplique solo las migraciones que le falten
> (están en `supabase/migrations/`, cada una se ejecuta **una vez**):
>
> | Migración | Qué cambia |
> |---|---|
> | `001_ajustes_catalogo_nts.sql` | Ajusta el catálogo de hallazgos tras contrastarlo con la NTS 150 (agrega espigo-muñón, etc.) |
> | `002_funciones_clinicas.sql` | Funciones `crear_receta` y `crear_examen` (guardan cabecera y filas hijas de forma atómica) |
> | `003_lectura_admin_clinica.sql` | Administración puede **ver** (solo lectura) anamnesis y odontograma |
| `004_vistas_saldo_eficientes.sql` | Vistas de saldo más livianas (agregan una vez en vez de una subconsulta por fila); mismo resultado |
| `005_configuracion_centro.sql` | Pantalla **Configuración**: tabla `configuracion_centro` (datos del consultorio, horario, firma), buckets `marca` (logo, público) y `firmas` (privado) |
| `006_eliminar_pacientes.sql` | Permite **eliminar** pacientes sin historial (política DELETE; las FK `restrict` protegen citas, tratamientos y pagos) |
| `008_rol_asistente.sql` | Renombra el rol `administracion` a `asistente` (usuarios, políticas RLS, funciones y permisos) |
| `009_administrador_acceso_total.sql` | El administrador accede también a pacientes, citas y pagos (y lee anamnesis/odontograma) |
| `010_metodos_tratamientos_gastos.sql` | Métodos de pago configurables, catálogo de tratamientos y gastos |
| `011_flujo_citas_ortodoncia.sql` | Tipo de cita, estado «llegó», bloqueos de agenda y plan de ortodoncia (mensualidad y fase) |
| `013_anotaciones_archivos.sql` | Capa de anotaciones y trazos sobre las imágenes de los archivos del paciente |
| `012_anamnesis_por_consulta_archivos.sql` | Anamnesis por consulta (primera vez, urgencia…) y archivos del paciente (bucket `archivos`) |
| `007_permisos_por_rol.sql` | Columna `permisos` en `configuracion_centro` y trigger: los permisos por rol editables en Configuración (solo el administrador) |
n**Datos de demostración:** `npm run datos:demo` crea un paciente ficticio (DNI 70000010) con 10 atenciones, plan, odontogramas inicial y de evolución, recetas, exámenes y pagos; `supabase/limpiar_demo.sql` lo elimina.
>
> Las instalaciones nuevas ya traen todo esto en `schema.sql`.

### 1.3 Usuarios y roles
En Supabase, **Authentication → Providers → Email**: desactive *Allow new users to sign up* (los usuarios los crea el centro).

Al crear un usuario en **Authentication → Users → Add user** (marque *Auto Confirm User*), un trigger genera su fila en
`public.perfiles` **inactiva** y con el rol de menor privilegio. Los roles **no** se ven en la pantalla de Authentication: están
en la tabla `perfiles` (Table Editor), columnas `rol` y `activo`. Para asignarlos, en el SQL Editor:

```sql
update public.perfiles set rol = 'odontologo', activo = true, nombres = 'Luis', apellidos = 'Mego Zarate', cop = 'COP 00000'
 where id = (select id from auth.users where email = 'dentista@correo.com');

update public.perfiles set rol = 'asistente', activo = true, nombres = 'Rosa', apellidos = 'Quispe'
 where id = (select id from auth.users where email = 'secretaria@correo.com');
```

Valores de `rol`: `asistente`, `odontologo` y `administrador`.

Una vez que exista **un administrador** (créelo con el SQL de arriba), los demás usuarios se crean, activan y cambian de rol desde la sección **Equipo** de Configuración; no hace falta volver a usar SQL. El login no tiene registro ni cuentas de prueba: quien necesite acceso lo solicita al administrador.

**Roles:** `administrador` (equipo, auditoría y configuración), `odontologo` (atención clínica) y `asistente` (pacientes, citas y pagos; anamnesis y odontograma en solo lectura). Si su base aún usa el rol anterior `administracion`, ejecute `supabase/migrations/008_rol_asistente.sql`: lo renombra en usuarios, políticas RLS, funciones y permisos guardados.

### 1.4 Variables de entorno
Copie `.env.example` a `.env.local` y complete (Supabase → Project Settings → API):

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...     # SOLO servidor
```

`SUPABASE_SERVICE_ROLE_KEY` salta la seguridad por filas (RLS): nunca la ponga con prefijo `NEXT_PUBLIC_`, no la suba a un
repositorio ni la comparta. `.env.local` está en `.gitignore`. La aplicación en sí solo la usa en `lib/supabase/admin.ts`
(importa `server-only`); los scripts de `scripts/` la leen para tareas de desarrollo.

### 1.5 Ejecutar

```bash
npm install
npm run dev          # http://localhost:3000
```

Otros comandos: `npm run build`, `npm run typecheck`, `npm run types:supabase` (regenera `types/database.ts`).

### 1.6 Tipos de TypeScript
`types/database.ts` se genera desde el esquema real de su proyecto:

```bash
npm run types:supabase
```

Léalo del documento OpenAPI de PostgREST (con la clave de servicio de `.env.local`) y emite el mismo formato que la CLI. Vuelva a
ejecutarlo cada vez que cambie el esquema. La alternativa oficial equivalente es
`npx supabase gen types typescript --project-id <ID> --schema public > types/database.ts` (requiere `npx supabase login`).

---

## 2. Usuarios y permisos

Tres roles: **odontólogo**, **asistente** y **administrador** (cuentas y auditoría). La seguridad se aplica en dos capas:
**RLS en la base de datos** y, en la aplicación, `proxy.ts` (Next 16, antes *middleware*) más `exigirRolEnAccion()` en cada Server Action.

| Módulo / acción | Administración | Odontólogo | Administrador |
|---|:-:|:-:|:-:|
| Pacientes (registrar, editar, buscar, activar/desactivar) | ✔ | ✔ | — |
| Calendario de citas, estados, reprogramar, WhatsApp | ✔ | ✔ | — |
| Pagos y recibos (registrar, anular) | ✔ | ✔ | — |
| Anamnesis | solo lectura | ✔ edita | — |
| Odontograma | solo lectura | ✔ registra y firma | — |
| Atenciones, diagnósticos, plan de tratamiento | — | ✔ | — |
| Recetas y exámenes auxiliares (archivos) | — | ✔ | — |
| Presupuesto (costos del plan, para cobrar) | solo lectura | ✔ | — |
| **Equipo (en Configuración)**: crear, activar, cambiar rol, restablecer contraseña | — | — | ✔ |
| **Auditoría**: consultar la bitácora | — | — | ✔ |

El administrador **no ve datos de pacientes** (la base de datos se lo impide); solo cuentas y bitácora. Nadie puede borrar pacientes, citas ni pagos: se desactivan, cambian de estado o se **anulan con motivo**. Las tablas clínicas no
son legibles por usuarios anónimos y no hay políticas `using (true)` en ellas.

---

## 3. Estructura de carpetas

```
app/
  login/                         inicio de sesión (Server Action + Zod)
  sin-acceso/                    cuenta sin rol / inactiva
  (modulos)/                     área autenticada (layout con menú lateral)
    citas/                       calendario Día/Semana/Mes, detalle, formulario, recordatorios, WhatsApp
    pacientes/                   lista, alta/edición y ficha por pestañas
      [id]/                      datos · anamnesis · odontograma · atenciones · plan · recetas · exámenes
        odontograma/             EditorOdontograma, OdontogramaMinsa (envoltorio), CapaSimbolos, acciones
        clinica/                 pestañas clínicas y sus Server Actions
        recetas/[recetaId]/      receta imprimible
    configuracion/               datos del consultorio, logo, firma y horario
    pagos/                       saldos por paciente · [pacienteId]/ detalle, pagos y recibo imprimible
    usuarios/                    (administrador) crear usuarios, roles, activar/desactivar, contraseña temporal
    auditoria/                   (administrador) bitácora con filtros y detalle de campos modificados
components/Panel.tsx                panel lateral reutilizable
components/Modal.tsx                modal centrado con fondo desenfocado (p. ej. Nueva cita)
components/ui/                      Select, DatePicker, TimePicker (propios, bordes redondeados) y Tabla (estilo MaraDental)
lib/
  odontograma/
    nomenclaturaMinsa.ts         catálogo NTS 150 → qué se dibuja (coherente con catalogo_hallazgos_nts)
    geometria.ts                 FDI ↔ ids de la librería, posiciones de cada pieza
    contornosPiezas.ts           contornos de las coronas (recorte de superficies)
  supabase/                      clientes: navegador, servidor y admin (service_role, solo servidor)
  validaciones/                  esquemas Zod
  auth.ts · roles.ts             perfil actual, roles y rutas permitidas
  fechas.ts · dinero.ts          fechas locales, soles, monto en letras
proxy.ts                         sesión + control de acceso por rol (primera capa en la aplicación)
scripts/                         generar-tipos.mjs · datos-demo.mjs
supabase/
  schema.sql  seed.sql           esquema completo y datos de prueba
  migrations/                    cambios incrementales para bases ya creadas
types/database.ts                tipos generados desde Supabase
```

---

## 4. Cómo se integró `react-odontogram`

La librería **no se modifica**. Solo sabe dibujar las coronas de cada pieza (vista oclusal, `layout="circle"`) y gestionar el clic
sobre una pieza; no tiene superficies, siglas ni símbolos. Por eso:

1. **`OdontogramaMinsa.tsx`** (envoltorio propio) monta la librería con `singleSelect`, y encima superpone `CapaSimbolos`.
   La dentición decidua usa `maxTeeth={5}` y se renumera a FDI 51–85.
2. **`lib/odontograma/geometria.ts`** convierte entre la numeración FDI real y los ids internos. La librería dibuja su cuadrante
   «3» abajo a la izquierda y el «4» abajo a la derecha (al revés que la FDI): el envoltorio intercambia 3 ↔ 4 en el límite.
3. **`CapaSimbolos.tsx`** (SVG propio sobre el de la librería) dibuja numeración FDI, siglas en el recuadro de cada pieza
   y los símbolos de la NTS, **solo en azul o rojo**. Las superficies pintadas se recortan con el contorno real de cada corona.
4. **`nomenclaturaMinsa.ts`** define, por hallazgo: código, sigla, nombre, nivel (pieza/superficie), regla de color, si abarca dos
   piezas y qué símbolo se dibuja. Debe mantenerse coherente con la tabla `catalogo_hallazgos_nts`; los códigos y reglas se
   validan también en la base de datos (trigger) y en las Server Actions.
5. **Persistencia estructurada:** cada hallazgo es una fila de `odontograma_hallazgos` (pieza, superficies, código, estado, color,
   fecha, autor), no una imagen.

Reglas de la NTS 150 garantizadas por la **base de datos** (no solo por la interfaz):

- Solo los colores azul (buen estado / no patológico) y rojo (mal estado / patológico): `CHECK` y trigger de validación contra el catálogo.
- Numeración FDI válida (11–18, 21–28, 31–38, 41–48, 51–55, 61–65, 71–75, 81–85): tabla catálogo con llaves foráneas.
- **Odontograma inicial firmado = bloqueado**: un trigger impide `UPDATE`/`DELETE` del odontograma y de sus hallazgos.
  La firma registra quién y cuándo, y solo la puede hacer un odontólogo activo.
- Odontograma de evolución: solo procedimientos **culminados** del plan de tratamiento del mismo episodio.
- Un par inicial/evolución por **episodio de tratamiento**; al culminar el plan, un reingreso abre un episodio nuevo y los anteriores quedan en el historial.
- Campos *Especificaciones* y *Observaciones* por odontograma.

### Diferencias conocidas con el gráfico oficial
- El gráfico usa **arcadas en vista oclusal** (como el odontograma de MaraDental), no las filas frontales con raíz del gráfico N.° 01/02
  de la norma (permanentes arriba, deciduos al centro, permanentes abajo). La numeración FDI y los recuadros de siglas sí siguen la norma.
- **Trazos sobre la raíz y los ápices:** la vista oclusal no muestra raíces. Los trazos que la norma ubica allí se dibujan en la **franja
  entre la corona y el número** (el número se desplaza hacia afuera para dejarles sitio), y los que van a nivel de ápices recorren la arcada
  por fuera de las coronas. Es una adaptación de ubicación; el símbolo, el color y el significado son los de la norma.
- **Flechas de extruida e intruida:** la copia de la norma que se usó repite la misma indicación de sentido para ambas; se aplicó la
  convención habitual (extruida hacia oclusal/incisal, intruida hacia apical). Conviene confirmarlo con el odontólogo.
- La **exportación** es la impresión del navegador (*Imprimir → Guardar como PDF*); no replica el formato exacto del gráfico oficial.

### Trazos de la norma sobre la dentadura (numeral 5.3)
Cada hallazgo se dibuja con su símbolo, solo en **azul** (buen estado / no patológico) o **rojo** (mal estado / patológico). Los que
abarcan dos piezas piden la segunda pieza y la base de datos y la aplicación validan que sean de la misma arcada (y vecinas cuando la norma lo exige:
diastema, transposición, fusión, supernumeraria).

**60 hallazgos: 49 se dibujan tal como indica la norma · 11 adaptados a la vista oclusal (raíz/ápice) · 0 pendientes.**
*Fluorosis* no es un hallazgo gráfico: la norma indica detallarla en *Especificaciones*. Tabla generada desde `lib/odontograma/nomenclaturaMinsa.ts`.

| Código | Hallazgo | Categoría | Nivel | Color | Representación | Estado |
|---|---|---|---|---|---|---|
| MB | Mancha blanca | Caries | superficie | rojo | superficie pintada + sigla | Implementado |
| CE | Caries de esmalte | Caries | superficie | rojo | superficie pintada + sigla | Implementado |
| CD | Caries de dentina | Caries | superficie | rojo | superficie pintada + sigla | Implementado |
| CDP | Caries de dentina con compromiso pulpar | Caries | superficie | rojo | superficie pintada + sigla | Implementado |
| HP | Hipoplasia | Defectos del esmalte | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| HM | Hipomineralización | Defectos del esmalte | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| O | Opacidad del esmalte | Defectos del esmalte | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| D | Decoloración del esmalte | Defectos del esmalte | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| S | Sellante | Sellantes | superficie | azul/rojo según estado | recorrido del sellante en fosas y fisuras + sigla | Implementado |
| FFP | Fosas y fisuras profundas | Fosas y fisuras | superficie | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| FRA | Fractura (corona o raíz) | Fractura | pieza | rojo | línea roja sobre la corona o la raíz | Implementado (adaptado a la vista oclusal) |
| AUS | Pieza dentaria ausente | Ausencia | pieza | azul | aspa azul | Implementado |
| PE | Pieza dentaria en erupción | Posición vertical | pieza | azul | flecha en zigzag hacia oclusal | Implementado (adaptado a la vista oclusal) |
| EXT | Pieza dentaria extruida | Posición vertical | pieza | azul | flecha recta hacia oclusal | Implementado (adaptado a la vista oclusal) |
| INT | Pieza dentaria intruida | Posición vertical | pieza | azul | flecha recta hacia apical | Implementado (adaptado a la vista oclusal) |
| AM | Amalgama dental | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| R | Resina | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| IV | Ionómero de vidrio | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| IM | Incrustación metálica | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| IE | Incrustación estética | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| C | Carilla estética | Restauración definitiva | superficie | azul/rojo según estado | superficie pintada + sigla | Implementado |
| RT | Restauración temporal | Restauración temporal | superficie | rojo | contorno rojo de la superficie | Implementado |
| ETO | Edéntulo total | Edentulismo | pieza (2 piezas) | azul | línea recta sobre las coronas | Implementado |
| SUP | Pieza dentaria supernumeraria | Anomalías de número | pieza (2 piezas) | azul | S encerrada en círculo entre las piezas | Implementado |
| DIA | Diastema | Anomalías de posición | pieza (2 piezas) | azul | paréntesis invertido )( entre piezas | Implementado |
| GIR | Giroversión | Anomalías de posición | pieza | azul | flecha curva azul | Implementado |
| POS_M | Mesializado | Posición dentaria | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| POS_D | Distalizado | Posición dentaria | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| POS_V | Vestibularizado | Posición dentaria | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| POS_P | Palatinizado | Posición dentaria | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| POS_L | Lingualizado | Posición dentaria | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| CLA | Pieza dentaria en clavija | Anomalías de forma | pieza | azul | triángulo alrededor del número | Implementado |
| E | Pieza dentaria ectópica | Anomalías de ubicación | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| MAC | Macrodoncia | Anomalías de tamaño | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| MIC | Microdoncia | Anomalías de tamaño | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| FUS | Fusión | Anomalías de forma | pieza (2 piezas) | azul | dos circunferencias entrelazadas | Implementado |
| GEM | Geminación | Anomalías de forma | pieza | azul | circunferencia alrededor del número | Implementado |
| I | Impactación | Anomalías de ubicación | pieza | azul | sigla en el recuadro (así lo indica la norma) | Implementado |
| DES | Superficie desgastada | Desgaste | superficie | rojo | superficie pintada + sigla | Implementado |
| RR | Remanente radicular | Remanente radicular | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| M1 | Movilidad patológica grado 1 | Movilidad patológica | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| M2 | Movilidad patológica grado 2 | Movilidad patológica | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| M3 | Movilidad patológica grado 3 | Movilidad patológica | pieza | rojo | sigla en el recuadro (así lo indica la norma) | Implementado |
| CT | Corona temporal | Corona temporal | pieza | rojo | cuadrado sobre la corona + sigla | Implementado |
| CM | Corona metálica | Corona | pieza | azul/rojo según estado | cuadrado sobre la corona + sigla | Implementado |
| CF | Corona fenestrada | Corona | pieza | azul/rojo según estado | cuadrado sobre la corona + sigla | Implementado |
| CMC | Corona metal cerámica | Corona | pieza | azul/rojo según estado | cuadrado sobre la corona + sigla | Implementado |
| CV | Corona veneer | Corona | pieza | azul/rojo según estado | cuadrado sobre la corona + sigla | Implementado |
| CJ | Corona jacket | Corona | pieza | azul/rojo según estado | cuadrado sobre la corona + sigla | Implementado |
| EM | Espigo-muñón | Espigo-muñón | pieza | azul/rojo según estado | cuadrado en la corona + línea en la raíz | Implementado (adaptado a la vista oclusal) |
| IMP | Implante dental | Implante | pieza | azul/rojo según estado | sigla en el recuadro (así lo indica la norma) | Implementado |
| AOF | Aparato ortodóntico fijo | Ortodoncia | pieza (2 piezas) | azul/rojo según estado | cuadrados con cruz en los extremos unidos por recta | Implementado (adaptado a la vista oclusal) |
| AOR | Aparato ortodóntico removible | Ortodoncia | pieza (2 piezas) | azul/rojo según estado | línea en zig-zag a nivel de ápices | Implementado (adaptado a la vista oclusal) |
| PF | Prótesis fija | Prótesis | pieza (2 piezas) | azul/rojo según estado | línea a nivel de ápices + líneas verticales en pilares | Implementado (adaptado a la vista oclusal) |
| PR | Prótesis removible | Prótesis | pieza (2 piezas) | azul/rojo según estado | dos líneas paralelas a nivel de ápices | Implementado (adaptado a la vista oclusal) |
| PT | Prótesis total | Prótesis | pieza (2 piezas) | azul/rojo según estado | dos líneas paralelas sobre las coronas | Implementado |
| TC | Tratamiento de conductos | Tratamiento pulpar | pieza | azul/rojo según estado | línea recta en la raíz + sigla | Implementado (adaptado a la vista oclusal) |
| PC | Pulpectomía | Tratamiento pulpar | pieza | azul/rojo según estado | línea recta en la raíz + sigla | Implementado (adaptado a la vista oclusal) |
| PP | Pulpotomía | Tratamiento pulpar | pieza | azul/rojo según estado | pulpa coronal + sigla | Implementado |
| TRA | Transposición | Anomalías de posición | pieza (2 piezas) | azul | dos flechas curvas entrecruzadas | Implementado |

---

## 5. Otros módulos

- **Configuración** (`/configuracion`, para los tres roles): datos del consultorio (razón social, RUC, dirección, teléfono, correo), **logo**,
  **horario de atención** (de 1 a 4 bloques; lo que queda entre ellos es descanso), duración de cita por defecto, mensaje al pie del recibo y
  **firma y sello del odontólogo** (imagen privada que solo él puede cargar y ver; sale en la receta). El logo y el nombre se muestran en el menú,
  el login, los recibos y las recetas. Se guarda en una sola fila (`configuracion_centro`) y se mantiene en memoria 2 minutos para no consultar
  la base en cada página. Las imágenes se validan por su contenido (PNG/JPG/WEBP, máx. 1 MB).
- **Documentos impresos con el diseño del talonario:** la **receta** (dos hojas lado a lado, «RP.» e «INDICACIONES», A4 horizontal), el **recibo**, el **plan de
  tratamiento y presupuesto** (nuevo: botón *Imprimir plan y presupuesto* en la pestaña Plan) y la impresión del **odontograma** usan el mismo membrete: logo,
  «Mego Zárate / Consultorio Odontológico», dirección, teléfonos, horario, doble línea azul, marca de agua y «Fecha:». Todos los datos salen de
  *Configuración* (`components/documentos/`, `lib/membrete.ts`); el logo se carga allí. Los colores se fuerzan para impresión (`print-color-adjust`).
- **Horario y doctor:** el horario (por defecto **6:00–12:00 y 16:00–20:00**) se configura en la pantalla anterior y lo aplican el calendario, el
  formulario de citas y las Server Actions (`lib/horario.ts`). El calendario comprime los descansos, no permite agendar fuera de horario ni citas
  que crucen un descanso, y la base impide dos citas vigentes superpuestas. Con un solo odontólogo el formulario no pide elegirlo.
- **Calendario de citas:** vistas Día, Semana y Mes (sin selector de odontólogo mientras haya uno solo); estados (programada, confirmada, atendida, cancelada,
  reprogramada, no asistió); la base impide dos citas vigentes superpuestas del mismo odontólogo. *Reprogramar* deja la cita original
  como «reprogramada» y crea una nueva enlazada a ella.
- **WhatsApp:** botones que abren `https://wa.me/51<celular>?text=<mensaje codificado>` con plantilla (nombre, fecha, hora y nombre del
  consultorio) para recordatorio, cancelación y reprogramación. La campana lista los **recordatorios pendientes de mañana** para enviarlos
  uno por uno (el navegador solo permite abrir WhatsApp tras cada clic). No usa la API oficial de WhatsApp.
- **Pagos:** presupuesto desde el plan de tratamiento, pagos por cita (efectivo, Yape/Plin, tarjeta, transferencia), saldo por paciente y
  por tratamiento, y **recibo interno imprimible** (no es comprobante electrónico SUNAT). Los pagos no se editan: se anulan con motivo.
- **Exámenes auxiliares:** el resultado (PDF, JPG, PNG o WEBP, hasta 20 MB) se guarda en el bucket **privado** `examenes`
  (`<paciente>/<examen>/<archivo>`) y se abre con una URL firmada de 60 segundos. Solo el odontólogo accede.
- **Equipo (Configuración):** solo puede haber un odontólogo activo. el administrador crea la cuenta (Supabase Auth con la clave de servicio, solo en el servidor), define el rol y recibe una
  **contraseña temporal que se muestra una sola vez**. No puede quitarse a sí mismo el rol ni desactivarse, y siempre debe quedar al menos un
  administrador activo. Las contraseñas no se guardan en la aplicación.
- **Auditoría:** triggers de la base de datos registran quién, cuándo, tabla, operación y valores anteriores/nuevos en las tablas
  clínicas, de citas, de pagos y de usuarios, sin código de la aplicación. La bitácora es de solo anexado (ni siquiera el administrador puede
  editarla) y solo el administrador la consulta, con filtros por tabla, operación, usuario y fechas (hora de Lima).
- **Privacidad:** DNI, nombres y términos de búsqueda no viajan en la URL (la búsqueda usa Server Actions).

## 6. Rendimiento y consultas (sin polling)
La aplicación **no hace polling**: no hay temporizadores que consulten el servidor ni suscripciones en tiempo real.

- **Calendario:** las citas se piden solo al cambiar de rango, al pulsar *Actualizar* o al volver a la pestaña tras más de 2 minutos; los rangos
  ya visitados se reutilizan 2 minutos. Los cambios (estado, reprogramación, nueva cita) se reflejan localmente sin volver a consultar, y los
  recordatorios de mañana se piden **una vez** al abrir la pantalla. La línea de «hora actual» se calcula al renderizar (sin reloj en segundo plano).
- **Sesión:** el perfil se resuelve **una vez por petición** (`cache()` de React), no una vez por layout, página y acción; el token se valida con
  `getClaims()` (localmente cuando el proyecto usa claves asimétricas). El rol y el estado *activo* se leen de la base en cada petición, así que
  desactivar a un usuario corta su acceso de inmediato.
- **Búsquedas:** mínimo 2 caracteres y espera de 400 ms tras dejar de escribir. Las listas devuelven como máximo 30–60 filas.
- **Base de datos:** índices en DNI, apellidos, fecha de cita y `paciente_id`; vistas de saldo con agregación única (migración 004).
- Limitación consciente: si dos personas agendan a la vez, la otra pantalla verá el cambio al pulsar *Actualizar* o al volver a la pestaña.

## 7. Validaciones
DNI de 8 dígitos y celular de 9 dígitos (empieza en 9): en Zod (formulario y Server Action) **y** como `CHECK` en la base de datos.

## 8. Fuera de alcance de la versión 1
API oficial de WhatsApp · facturación electrónica SUNAT · firma digital.

## 9. Pendientes y limitaciones conocidas
- Gráfico oficial N.° 01/02 en filas frontales y exportación a PDF con ese formato exacto.
- El logotipo es un icono provisional (`app/(modulos)/Sidebar.tsx` y `app/login/page.tsx`).
- No se ha probado con carga ni con varios usuarios simultáneos; la verificación realizada fue: compilación y comprobación de tipos,
  pruebas del esquema y de las políticas RLS en PostgreSQL local, consultas contra el proyecto real y revisión visual de las pantallas.
