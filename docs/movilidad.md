# Movilidad funcionaria: personas, puestos y estructura

Datos de RR.HH. que comparten los sistemas de la entidad, ordenados según los sistemas de la Ley 1178. Cada
esquema guarda lo que le corresponde a su sistema; la estructura no se mezcla con los puestos.

| Sistema (Ley 1178) | Qué guarda | Esquema |
|---|---|---|
| Organización Administrativa (SOA, R.S. 217055) | Estructura orgánica funcional: dependencias (unidades, áreas), organigrama | `organizacion` |
| Programación de Operaciones (SPO) | POA: operaciones y tareas | `poa` (futuro, todavía no existe) |
| Administración de Personal (SAP, D.S. 26115) | Puestos, personas, asignaciones, movimientos, delegaciones | `personal` y `movilidad` |

Las Normas Básicas del Sistema de Organización Administrativa (R.S. 217055), artículo 7, explican por qué los
puestos no van en `organizacion` ([texto de la norma](https://usfx.bo/Documentos/PlanEstrategicoInstitucional/NormasBasicasSistemaOrganizacionAdministrativa.pdf)):

> a) El Sistema de Programación de Operaciones considerando el Plan Estratégico Institucional, la misión y los
> objetivos institucionales, establece los objetivos de gestión, las operaciones y recursos de la entidad, en base
> a los cuales se identifican las necesidades de organización. El Sistema de Organización Administrativa a su vez,
> prevé y establece la estructura organizacional para la elaboración y ejecución del Programa de Operaciones Anual.
>
> b) El Sistema de Administración de Personal, define, en relación con el Sistema de Organización Administrativa,
> las normas y procesos de programación de puestos, contratación y asignación de funciones del personal necesario
> para desarrollar las funciones de las unidades organizacionales. El Sistema de Organización Administrativa a su
> vez, conforma las áreas y unidades, establece medios e instancias de comunicación y coordinación interna y
> externa y procesos que sirven de base para la programación de puestos, la contratación y asignación de funciones.

Es decir: el SOA conforma las áreas y unidades; el SAP programa los puestos sobre esa base. Por eso
`organizacion` guarda solo la estructura y `movilidad` guarda los puestos, las asignaciones y los actos.

## Esquemas y tablas

| Esquema | Tabla | Qué guarda |
|---|---|---|
| `personal` | `persona` | La persona: nombre, documento, contacto. Es el ancla estable (no cambia aunque cambie de puesto). Puede existir **sin cuenta** (`userId` nulo); al borrar la cuenta, la persona queda |
| `organizacion` | `dependencia` | Cajas del organigrama: DGE → unidad → área (`nivel`), con `padre_id`, código, sigla, vigencia y `nivel_jerarquico` (directivo, apoyo, control, ejecutivo administrativo o sustantivo; nulo = hereda el de la que depende, salvo el directivo) |
| `movilidad` | `puesto` | Puesto del SAP: ítem de planta o puesto eventual (`tipo_vinculo`), código, número, denominación, dependencia y si es la **jefatura** de esa dependencia |
| `movilidad` | `asignacion` | Persona ↔ puesto por un periodo: **la movilidad**. Tipo: titular, interino, rotación, comisión o suplencia |
| `movilidad` | `movimiento` | El acto de RR.HH. (memorándum, resolución) que abre o cierra asignaciones |
| `movilidad` | `delegacion` | Quién cubre la autoridad de otra persona por un periodo (vacación, viaje) |
| `parametrica` | `tipo_vinculo`, `tipo_movimiento` | Catálogos que RR.HH. puede ampliar (se cargan con valores iniciales) |

`persona` es la antigua `identidad.personal_data`, movida con sus filas; en el código el modelo sigue llamándose
`PersonalData`. El puesto estaba antes en `organizacion`; la migración `20261128120000_puesto_a_movilidad` lo movió
a `movilidad` con sus índices, restricciones y claves foráneas.

## Reglas

- **Fechas:** `hasta` es el último día, **inclusive**; `NULL` = vigente (no se usa `1900-01-01`).
- **Nunca se sobrescribe:** un cambio cierra una asignación (`hasta`) y abre otra. Así se puede responder qué puesto
  tenía alguien en cualquier fecha.
- **Varias a la vez:** una persona puede ser titular de un puesto e interina en otro, o estar en dos dependencias
  (rotación), cada una con sus fechas.
- **Un solo titular por puesto y periodo:** lo asegura la base (restricción de exclusión `asignacion_titular_unico`).
  Interino, rotación, comisión y suplencia pueden convivir con el titular.
- Al registrar una rotación, RR.HH. decide si la titularidad de origen sigue vigente (dos asignaciones) o se cierra.

## Consultas por fecha (`prisma/ddl`)

Funciones SQL en archivos repetibles, como `ddl/R__*.sql` de rr-hh. `pnpm db:funciones` las aplica (también corre
después de `pnpm db:deploy`); se pueden correr las veces que haga falta.

| Función | Devuelve |
|---|---|
| `movilidad.asignaciones_en_fecha(fecha)` | **Todas** las asignaciones vigentes ese día, con puesto, dependencia y si es jefatura |
| `movilidad.jefatura_en_fecha(dependencia, fecha)` | Quién ejerce la jefatura: suplente o interino antes que el titular; si delegó, el delegado. Sin fila: acéfala |
| `movilidad.jefe_inmediato_en_fecha(persona, fecha)` | El jefe inmediato **por cada asignación** de la persona; si la jefatura está acéfala o es la propia persona, sube por el organigrama |

```sql
SELECT * FROM movilidad.asignaciones_en_fecha();                   -- hoy
SELECT * FROM movilidad.asignaciones_en_fecha('2026-03-15');
SELECT * FROM movilidad.jefe_inmediato_en_fecha('<persona_id>', '2026-11-20');
```

**Pruebas:** `pnpm db:test-funciones` corre `prisma/ddl/tests/*.test.sql`. Cada archivo arma su caso dentro de una
transacción que se descarta al final (no deja nada en la base) y falla con `FALLA: …` si un resultado no es el esperado.
`movilidad.test.sql` cubre: titular más interina en dos puestos, el último día inclusive, el fin de un interinato,
jefatura acéfala que sube a la unidad, delegación por vacación y su fin, la directora sin jefe, el rechazo de un segundo
titular superpuesto y de fechas invertidas. También corre en CI (paso "SQL functions", sobre una base vacía).
Al cambiar o agregar una función, agregar su caso ahí.

## Rol y permisos

| Permiso | Para qué |
|---|---|
| `persona:read` / `persona:update` | Ver / editar personas |
| `organizacion:read` / `organizacion:update` | Ver / editar la **estructura orgánica**: dependencias y organigrama (SOA) |
| `movilidad:read` / `movilidad:update` | Ver / registrar **puestos** (SAP), asignaciones, movimientos y delegaciones |

Los puestos pasaron a `movilidad` porque son del SAP: el listado de puestos pide `movilidad:read` y la pantalla de
puestos también. La importación de la planilla sigue pidiendo los tres `…:update`, porque crea dependencias, puestos,
personas y asignaciones.

Roles locales (los crea `pnpm db:roles`, o `pnpm db:seed` en una base nueva):
- **RR.HH.**: los seis permisos, más entrar al panel. Ve solo las secciones "Organización" y "Movilidad funcionaria"
  (no usuarios, roles ni sistemas). Conserva `organizacion:update` mientras la estructura llegue por su planilla;
  más adelante esa parte será de Planificación. Los roles de los sistemas (p. ej. SIGECON) no los asigna RR.HH.
- **RR.HH. (consulta)**: solo lectura (p. ej. auditoría).
- **admin**: también los tiene.

## Importar la planilla

Pantalla **Movilidad funcionaria → Importar planilla** (`/manager/movilidad/importar`, pide los tres `…:update`) o,
desde la consola, `pnpm rrhh:importar <planilla.xlsx> [--aplicar]`. El nombre del script se conserva porque lo usan
otros proyectos. La misma lógica en los dos (`src/server/movilidad/planilla.ts` lee y revisa;
`src/server/movilidad/importar.ts` compara con la base y guarda):

1. **Revisar:** muestra por hoja cuántas filas son nuevas, cambian o quedan iguales, cuántos **movimientos de fin**
   (bajas) se registrarían, los **errores** fila por fila y los avisos. No guarda nada.
2. **Importar:** solo si no hay errores; guarda todo o nada (una transacción). Cada asignación nueva registra también
   su movimiento (designación, interinato…, con el documento) y quién importó. Si la fila trae **Movimiento de fin**,
   se registra además el movimiento que cierra la asignación (ver abajo).
3. Se puede repetir: cada fila se reconoce por su clave (código de dependencia, código de puesto, C.I., persona + puesto
   + desde), así que no duplica. **Nunca borra**: lo que no está en la planilla queda como está; cerrar algo es poner su
   fecha de fin.

**Movimiento de fin:** la columna opcional de Asignaciones dice cómo terminó la asignación (`Baja`, `Conclusión`…,
los valores de `parametrica.tipo_movimiento`). Solo vale junto con «Hasta»: como «Hasta» es el último día en el
puesto, el movimiento se guarda con fecha efectiva **el día siguiente**. Se crea tanto para asignaciones nuevas como
para las que ya existen, y solo si todavía no tienen movimiento de fin: volver a importar la misma planilla no lo
duplica. El resumen de la revisión muestra cuántas bajas se registrarían.

**Nivel jerárquico:** dice dónde va cada dependencia en el organigrama (Estructura orgánica → Organigrama): la
directiva arriba; debajo, a los costados del tronco, el nivel de apoyo en su propia banda y luego el de control en la
siguiente; las unidades ejecutivas en una
fila; sus áreas (nivel operativo) apiladas debajo de cada una. Un área sin nivel propio hereda el de su unidad. Si la
hoja Dependencias **no tiene la columna**, la importación no toca el nivel guardado; con la columna, la celda vacía lo
deja en «hereda». También se cambia en la vista Lista con el permiso `organizacion:update`
(`organizacion.nivelJerarquico`). Sin ningún nivel cargado, el organigrama se acomoda por profundidad.

**Formato** (una hoja por tabla, encabezados en la fila 1; los obligatorios llevan `*`):

| Hoja | Columnas |
|---|---|
| Dependencias | Código*, Sigla, Nombre*, Nivel* (Dirección, Unidad, Área), Depende de (código), Vigente desde*, Vigente hasta, Orden, Observaciones, Nivel jerárquico (opcional: Directivo, Apoyo, Control, Ejecutivo administrativo, Ejecutivo sustantivo; acepta «Nivel de Control», «Nivel Ejecutivo y Operativo Sustantivo»…) |
| Puestos | Código de puesto*, Tipo de vínculo* (Ítem de planta, Eventual, Consultor), N° ítem o contrato, Denominación*, Código de dependencia*, ¿Jefatura?* (Sí/No), Vigente desde*, Vigente hasta, Observaciones |
| Personas | C.I.*, Complemento / expedido, Nombres*, Primer apellido*, Segundo apellido, Fecha de nacimiento, Género (M/F), Celular, Correo institucional |
| Asignaciones | C.I.*, Código de puesto*, Tipo* (Titular, Interino, Rotación, Comisión, Suplencia), Desde*, Hasta, Tipo de movimiento, Movimiento de fin (Baja, Conclusión…), Documento, Observaciones |
| Delegaciones | C.I. de quien delega*, C.I. de quien la recibe*, Desde*, Hasta, Motivo, Documento (opcional) |

Revisa: obligatorios, valores de las listas, fechas (de Excel o `DD/MM/AAAA`; fin no antes del inicio), claves
repetidas, referencias entre hojas, que el organigrama no dé vueltas, un solo titular por puesto y periodo (también
contra lo que ya está en la base), que un «Movimiento de fin» traiga «Hasta» y que la cuenta con ese correo no esté
vinculada a otra persona. El **correo institucional** vincula a la persona con su cuenta si ya existe. Si no existe y
la persona tiene una **asignación vigente** en la planilla, la importación **crea la cuenta** (nombre completo, correo
verificado y el rol base `user`; los demás roles salen de su puesto, ver Roles por puesto) y la vincula; respeta
los dominios permitidos de Configuración → Acceso. Quien no tiene puesto vigente (una baja) no recibe cuenta: el correo
queda guardado (aviso). La vista previa cuenta las cuentas nuevas; volver a importar no crea otra.

**Roles por puesto** (`acceso.regla_rol`, pantalla **Movilidad → Roles por cargo**, permiso `role`): una regla da un
rol a quien ocupa un puesto con esa **denominación** (comparada sin tildes, mayúsculas ni espacios de más) y/o en esa
**dependencia**; una regla sin ninguna de las dos vale para todos los que tienen puesto vigente. Los roles por puesto
**no se guardan en el usuario**: `getEffectivePermissions` (`src/server/roles-por-puesto.ts`) los calcula cada vez
desde los puestos vigentes **hoy** (titular, interino, suplencia, rotación, comisión, y los del delegante mientras dure
una delegación) y las reglas vigentes hoy. Así siguen al instante cualquier cambio: una designación registrada en el
sistema, un interinato que termina, un contrato que vence o una regla que pasa a otro cargo. En el token y en los
permisos se marcan `porPuesto`. Una regla **nunca se borra**: se cierra con fecha, y «Pasar a otro cargo» la cierra hoy
y abre la nueva desde mañana; con el historial de puestos de RR.HH. se sabe qué rol tuvo cada quien en cada fecha. Cada
sistema hace la carga inicial de sus reglas (SIGECON: `pnpm datos:reglas-roles`). La importación solo da el rol base
`user` al crear la cuenta. Los roles dados **a mano** (pantalla Usuarios, invitación) quedan en `acceso.historial_rol`:
quién, cuándo, qué rol y si se dio o se quitó.

**Días de acceso después de terminar el contrato** (31/12/2026, **Configuración → Seguridad y acceso**, permiso
`systemConfig:update`; `configuracion.access_settings.contractGraceDays`, de 0 a 30 días calendario, **0 de fábrica**). Un
eventual pierde sus roles la noche en que termina su contrato, aunque tenga pendientes o RR.HH. todavía no haya cargado
el nuevo. Con el plazo conserva los mismos roles esos días más. `src/server/plazo-acceso.ts`:
- solo quien no tiene **ningún puesto vigente**, y solo por un puesto a contrato (Eventual o Consultor), como titular;
- no vale si RR.HH. registró cómo terminó (baja, conclusión…: la asignación tiene `movimiento_fin_id`);
- **las fechas no cambian**: el puesto figura terminado en todas las pantallas y no cuenta para los documentos. A los
  sistemas les llega solo si lo piden (`GET /external/hr/positions?grace=true`, para hoy), con `endedOn` y `accessUntil`;
- a quien RR.HH. le registró su baja o conclusión, los sistemas le avisan su último día (`GET /external/hr/departures?emails=`);
  de quien solo llegó a la fecha de fin no se dice nada;
- cada cambio del plazo queda en `configuracion.contract_grace_change` (de cuántos a cuántos días, quién y cuándo). La
  tarjeta dice hasta qué día entraría quien terminó ayer y a cuántas personas alcanza, antes de guardar.

La planilla de la UCE se genera en SIGECON (`scripts/datos-uce/plantilla-rrhh.py`, ver su
`docs/fuentes-organigrama-2026.md` §5); la copia con nombres y C.I. no va a ningún repositorio.

**Probado (22/11/2026):** 10 pruebas unitarias del lector (`planilla.unit.spec.ts`); la planilla real de la UCE da 23
dependencias, 190 puestos, 177 personas y 177 asignaciones, con 12 errores que RR.HH. debe completar (10 ítems vacantes
sin dependencia, 2 asignaciones sin fecha de ingreso). Con esos huecos llenados a modo de prueba, importada en una copia
de la base: la segunda importación da todo "iguales"; al 20/11 hay 164 asignaciones vigentes (13 contratos vencieron el
17–18/11) y todas tienen jefe inmediato salvo la DGE.

## Pantallas

Todas las de movilidad y la estructura tienen un **selector de fecha** (hoy por defecto): con otra fecha muestran cómo
estaba todo ese día.

| Pantalla | Ruta | Permiso | Qué hace |
|---|---|---|---|
| Estructura orgánica | `/manager/organizacion/estructura` | `organizacion:read` | Árbol DGE → unidad → área con quién ejerce cada jefatura (o **Acéfala**), interinos y delegaciones, personas, puestos y vacantes; enlace a sus puestos. Es la **consulta a una fecha** (SOA) |
| Personal | `/manager/movilidad/personal` | `persona:read` | Personas con sus puestos en la fecha; busca por nombre o C.I., filtra por dependencia; opción de incluir a quienes no tienen puesto ese día |
| Ficha | `/manager/movilidad/personal/$id` | `persona:read` | Puestos vigentes con su **jefe inmediato** (y si es por delegación), datos, cuenta, historial de puestos con el movimiento que abrió y cerró cada uno, movimientos y delegaciones |
| Registrar movimiento | botón en la ficha | `movilidad:update` | Tipo (alta, designación, interinato, rotación, comisión, suplencia, conclusión, baja), **fecha efectiva** (primer día del cambio: lo que se cierra termina el día anterior), documento; qué puestos cierra y cuál asigna (con su tipo y fecha de fin opcional). El tipo propone qué hacer (p. ej. baja cierra todo). Todo en una transacción; un segundo titular se rechaza con un mensaje claro |
| Puestos | `/manager/movilidad/puestos` | `movilidad:read` | Puestos por dependencia con quién los ocupa o "Vacante"; filtro de solo vacantes (SAP) |
| Contratos por vencer | `/manager/movilidad/contratos` | `movilidad:read` (registrar: `movilidad:update`) | Eventuales y consultores cuyo contrato terminó, o termina en 30 días, sin otro después. Se marca a una o varias personas y se registra su **nuevo contrato** (número, desde, hasta; el cargo y la dependencia vienen del anterior y se pueden cambiar) o que **no continúa** (movimiento Conclusión, solo si ya terminó). Un contrato no se renueva: el nuevo es otro puesto (`EV-011-2027`) con su asignación y su Alta, y el anterior no se toca. Todo o nada; se rechaza un número repetido o unas fechas que se crucen. Código: `src/server/movilidad/contratos.ts` |
| Delegaciones | `/manager/movilidad/delegaciones` | `movilidad:read` (registrar y terminar: `movilidad:update`) | Vigentes (o todas), nueva delegación y "Terminar hoy" (nunca se borran) |
| Importar planilla | `/manager/movilidad/importar` | los tres `…:update` | Ver arriba |

Menú del panel: dos grupos, **Organización** (Estructura orgánica) y **Movilidad funcionaria** (Personal, Puestos,
Contratos por vencer, Delegaciones, Roles por cargo, Importar planilla).

Servidor: `src/server/movilidad/consultas.ts` (personas, puestos, movimiento y delegaciones),
`src/server/organizacion/consultas.ts` (organigrama y opciones de dependencias), `src/server/routers/movilidad.ts` y
`src/server/routers/organizacion.ts`, registrados como `movilidad` y `organizacion` en `src/server/router.ts`.

**Probado en Firefox (22/11/2026)** con la planilla de la UCE importada en una copia de la base: 164 personas al 20/11,
estructura con 4 dependencias acéfalas, 13 puestos vacantes; ficha con jefe inmediato e historial; un interinato
registrado desde la ficha aparece al 25/11; un segundo titular en un puesto ocupado se rechaza y no deja nada guardado;
una delegación del jefe de la UAF cambia el jefe inmediato de su personal ("por delegación") y se termina.

## Pendiente

- Editar datos de una persona, crear o cerrar dependencias y puestos desde pantalla (hoy: con la planilla).
- Los códigos de dependencia son provisionales: la UCE pasará los oficiales.
- API para que los sistemas (SIGECON) consulten los cargos vigentes de un usuario.
- La planilla de la UCE aún tiene 10 ítems vacantes sin dependencia y 2 asignaciones sin "Desde": RR.HH. los completa y se vuelve a importar (la base de desarrollo tiene una copia cargada sin esas filas).
- En otra instalación, tras `git pull`: `pnpm install`, `pnpm db:deploy` y `pnpm db:roles`; los datos se importan de nuevo con la planilla.
