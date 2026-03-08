# Plataforma de Evaluaciones Online - Guia Unica

Este es el unico documento del proyecto. Incluye:
- Arranque del entorno.
- Proceso paso a paso por equipos.
- Guia practica de uso (profesor y alumno).
- Flujo de trabajo recomendado con Git.

## 0. Enunciado oficial (base de la practica)

### Objetivo del proyecto
Crear una aplicacion web educativa donde profesores puedan gestionar clases, alumnos y examenes tipo test, y los alumnos puedan realizar esos examenes dentro de un tiempo determinado, recibiendo la evaluacion automaticamente.

El desarrollo se basa en historias de usuario, simulando metodologia agil centrada en el usuario final.

### Roles del sistema
- Administrador (opcional): ver estadisticas generales, administrar profesores y supervisar el sistema.
- Profesor: crear clases, gestionar alumnos, disenar tests y asignarlos como examenes.
- Alumno: acceder a sus clases, realizar examenes asignados y consultar resultados.

### Historias de usuario

#### Profesor
- `[US01]` Crear clase.
- `[US02]` Registrar alumnos (o generar codigos de acceso).
- `[US03]` Crear test tipo examen (opcion multiple).
- `[US04]` Asignar test a clases o alumnos concretos.
- `[US05]` Definir tiempo de disponibilidad.
- `[US06]` Consultar resultados de alumnos.
- `[US07]` Editar o eliminar tests y clases.

#### Alumno
- `[US08]` Registrarse con codigo de clase.
- `[US09]` Acceder a examenes activos.
- `[US10]` Realizar test con limite de tiempo.
- `[US11]` Ver resultados.

#### Posibles extensiones interesantes
- `[US12]` Banco de preguntas reutilizable.
- `[US13]` Estadisticas automaticas.
- `[US14]` Feedback automatico.
- `[US15]` Notificaciones.
- `[US16]` Exportar resultados CSV o PDF.

### Aclaraciones del profesor
- Incluir conceptos de seguridad y complejidad suficiente.
- Aplicar metodologia SCRUM y uso de GitHub.
- Stack obligatorio: MySQL, Node, Express y EJS.

### Anexo evaluable
- Mantener actualizada la actividad "GIT sobre VSC" con lo aprendido durante las practicas.

## 1. Requisitos minimos
- Docker Desktop (Windows/Mac) o Docker Engine (Linux).
- Visual Studio Code.
- Git.

Opcional recomendado en VS Code:
- `ms-azuretools.vscode-docker`
- `ms-vscode-remote.remote-containers`

## 2. Arranque rapido del proyecto
Desde la carpeta del proyecto (`node-mysql-app`):

```powershell
docker compose down
docker compose up --build
```

Cuando veas en logs `Servidor iniciado en http://localhost:3000`, abre:
- `http://localhost:3000`

Para parar:

```powershell
docker compose down
```

## 3. Proceso por equipos (paso a paso)

### Equipo SCRUM + QA
1. Preparar backlog de historias.
2. Definir criterios de aceptacion por historia.
3. Planificar sprint semanal.
4. Revisar PRs y validar historias terminadas.
5. Cerrar sprint con demo y retro.

### Equipo BBDD + Node + Soft + DevOps
1. Mantener el esquema de base de datos y migraciones manuales del proyecto.
2. Mantener rutas/servicios backend.
3. Verificar que `docker compose up --build` funciona en limpio.
4. Corregir errores de entorno y dependencias.
5. Apoyar integraciones entre equipos.

### Equipo Profesor
1. Implementar y probar: clases, tests, preguntas, asignaciones.
2. Validar flujo de resultados y estadisticas del profesor.
3. Verificar exportaciones CSV/PDF.

### Equipo Examen + Alumno
1. Implementar y probar: union por codigo, examenes, envio.
2. Verificar temporizador y limite real de intento.
3. Verificar resultados y detalle de respuestas.

### Equipo Datos estadisticos + Seguridad
1. Verificar media, desviacion y preguntas mas falladas.
2. Revisar sesiones, validaciones, CSRF y control por rol.
3. Probar casos de error y accesos no autorizados.

## 4. Guia practica completa de uso

## 4.1 Crear cuentas iniciales
1. Ir a `http://localhost:3000/register`.
2. Crear cuenta `Profesor`.
3. Crear cuenta `Alumno` (con otro email).

Nota: los emails pueden ser inventados, pero deben tener formato valido.

## 4.2 Flujo profesor (de cero a examen asignado)
1. Iniciar sesion como profesor en `http://localhost:3000/login`.
2. En panel profesor, crear una clase.
3. Copiar el codigo de clase generado.
4. Crear un test (titulo, descripcion opcional, duracion en minutos).
5. Entrar al test y agregar preguntas manuales.
6. Opcional: guardar preguntas en banco reutilizable desde panel profesor.
7. Opcional: importar preguntas del banco al test desde editar test.
8. Ir a `Asignar examenes`.
9. Elegir test y destino:
   - Clase, o
   - Alumno individual.
10. Definir `Inicio` y `Fin` (fin mayor que inicio).
11. Confirmar asignacion.

## 4.3 Flujo alumno (realizar examen)
1. Iniciar sesion como alumno.
2. En `Unirse a clase`, pegar codigo de clase.
3. Revisar notificaciones (nuevo examen asignado).
4. En examenes, pulsar `Realizar`.
5. Responder preguntas y enviar.
6. Ir a `Mis resultados` y abrir `Ver detalle`.
7. Ver feedback de cada pregunta (manual o automatico).

## 4.4 Flujo profesor (revision y exportacion)
1. Entrar a `Resultados`.
2. Ver notas, aciertos y fecha por alumno.
3. Exportar:
   - `Exportar CSV`
   - `Exportar PDF`
4. Entrar a `Estadisticas` para revisar:
   - Intentos enviados.
   - Media global.
   - Desviacion estandar.
   - Preguntas mas falladas.

## 5. Checklist funcional final (entrega)
- Registro e inicio de sesion por rol: OK.
- Profesor crea clase: OK.
- Profesor registra alumno o usa codigo de clase: OK.
- Profesor crea test y preguntas: OK.
- Banco de preguntas reutilizable: OK.
- Profesor asigna por clase o alumno: OK.
- Ventana temporal de examen: OK.
- Limite estricto por duracion del intento: OK.
- Alumno realiza examen y ve resultados: OK.
- Feedback por pregunta (manual/automatico): OK.
- Notificaciones al alumno: OK.
- Estadisticas del profesor: OK.
- Exportacion CSV/PDF: OK.

## 6. Flujo Git recomendado (equipo con varias ramas)

### 6.1 Ramas base
- `main`: rama estable (entrega).
- `develop`: integracion diaria del equipo.

Crear `develop` una vez (si aun no existe):

```bash
git checkout main
git pull origin main
git checkout -b develop
git push -u origin develop
```

### 6.2 Ramas de trabajo
- `feature/usxx-descripcion`: nueva funcionalidad.
- `fix/usxx-descripcion`: correccion de bug.
- `release/vx.y.z`: preparacion de entrega.
- `hotfix/vx.y.z`: arreglo urgente sobre `main`.

Ramas secundarias por grupo (subidas a GitHub):
- `feature/equipo-scrum-qa-planificacion-calidad`
- `feature/equipo-bbdd-node-devops-infra-backend`
- `feature/equipo-profesor-us01-us07-gestion-docente`
- `feature/equipo-examen-alumno-us08-us11-flujo-evaluacion`
- `feature/equipo-datos-seguridad-us12-us16-analitica`

Distribucion de trabajo por rama:
- `feature/equipo-scrum-qa-planificacion-calidad`: planificacion de sprint, criterios de aceptacion, seguimiento de calidad y revision de PR.
- `feature/equipo-bbdd-node-devops-infra-backend`: modelo de datos, servicios backend, Docker/Compose y soporte de integracion tecnica.
- `feature/equipo-profesor-us01-us07-gestion-docente`: gestion de clases, alumnos, tests, asignaciones y resultados del profesor.
- `feature/equipo-examen-alumno-us08-us11-flujo-evaluacion`: union por codigo, realizacion de examen, limite de tiempo por intento y resultados del alumno.
- `feature/equipo-datos-seguridad-us12-us16-analitica`: banco de preguntas, estadisticas, feedback, notificaciones y exportacion CSV/PDF, junto con validaciones de seguridad.

### 6.3 Flujo normal para cada miembro
1. Actualizar `develop`:

```bash
git checkout develop
git pull origin develop
```

2. Crear rama de trabajo desde `develop`:

```bash
git checkout -b feature/us10-tiempo-intento
```

3. Guardar cambios:

```bash
git add .
git commit -m "feat: implementar US10 limite por intento"
```

4. Subir rama:

```bash
git push -u origin feature/us10-tiempo-intento
```

5. Abrir Pull Request de `feature/*` a `develop`.
6. Tras revision, fusionar PR.

### 6.4 Flujo de release (entrega)
1. Crear release desde `develop`:

```bash
git checkout develop
git pull origin develop
git checkout -b release/v1.0.0
git push -u origin release/v1.0.0
```

2. Ajustes finales y versionado en `release/*`.
3. PR de `release/*` a `main`.
4. Etiquetar version en `main`.
5. PR de `release/*` de vuelta a `develop` (para no perder cambios).

### 6.5 Flujo hotfix (urgente)
1. Crear hotfix desde `main`:

```bash
git checkout main
git pull origin main
git checkout -b hotfix/v1.0.1
```

2. Corregir, commit y push.
3. PR a `main` y PR a `develop`.

## 7. Problemas comunes

### Error `no configuration file provided`
Estas fuera de la carpeta del proyecto.
Solucion: entrar en `node-mysql-app` y repetir comando.

### Error de Docker pipe en Windows
Docker Desktop no esta iniciado.
Solucion: abrir Docker Desktop y esperar estado running.

### Examen fuera de ventana
La asignacion no esta activa para la hora actual.
Solucion: crear nueva asignacion con inicio anterior a ahora y fin posterior.

### No se instala dependencia nueva en contenedor
El servicio app ya esta configurado para ejecutar `npm install` al iniciar.
Si persiste:

```powershell
docker compose down
docker compose up --build
```

