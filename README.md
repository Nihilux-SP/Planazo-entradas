# Planazo · Spring Boot

Marketplace responsive para descubrir y reservar entradas de conciertos, teatro y cine. La API REST y la interfaz web se sirven desde el mismo puerto de **Spring Boot 3.5.16 / Java 25**, pero el código está separado en dos carpetas.

## Estructura del proyecto

```text
backend/                 API Spring Boot, H2, JWT y pruebas
  pom.xml                Compila el backend, copia frontend/ al JAR y ejecuta ambas suites
  src/main/java/         Controladores, modelos y configuración
  src/main/resources/    application.properties
  src/test/java/         Pruebas de integración de la API
frontend/                Interfaz web (index.html, app.js, styles.css)
  tests/                 Pruebas de interfaz con Vitest + jsdom
.github/workflows/ci.yml Integración continua de backend, frontend y dependencias
.github/dependabot.yml    Actualizaciones automáticas de Maven, npm y Actions
docs/                    Despliegue y estudio de costes en euros
Dockerfile               Construye backend + frontend en una sola imagen
render.yaml              Blueprint de Render
INICIAR.bat/.ps1         Configuración local y arranque
```

Durante el build, `maven-resources-plugin` copia `frontend/` a `BOOT-INF/classes/static` del JAR. Así se mantiene backend y frontend separados en el repositorio sin necesidad de dos servicios ni de un proxy inverso.

## Arranque local

```powershell
mvn -f backend/pom.xml spring-boot:run
```

Abre <http://localhost:8080>. También puedes empaquetar y ejecutar el JAR:

```powershell
mvn -f backend/pom.xml clean package -DskipTests -DskipFrontendTests=true
java -jar backend/target/entradas-app-0.0.1-SNAPSHOT.jar
```

El script `INICIAR.bat` / `INICIAR.ps1` crea un `.env.local` (no versionado) con el `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` y un `JWT_SECRET` aleatorio, los carga en el entorno y arranca el backend.

## Pruebas automáticas y CI

El backend tiene pruebas de integración con `MockMvc` en `backend/src/test/java` y el frontend una suite con **Vitest + jsdom** en `frontend/tests`. La suite del frontend carga el `index.html` y el `app.js` reales y comprueba catálogo, filtros, favoritos, reservas, login, escapado de HTML y que los IDs usados por el JavaScript existan en el DOM.

`frontend-maven-plugin` integra ambas suites en el ciclo de Maven, así que un solo comando ejecuta backend y frontend:

```powershell
mvn -f backend/pom.xml verify
```

Otros comandos útiles:

```powershell
# Solo backend, sin descargar Node ni ejecutar el frontend
mvn -f backend/pom.xml -DskipFrontendTests=true test

# Frontend en modo watch (desarrollo)
cd frontend
npm install
npm run test:watch
```

El workflow [`.github/workflows/ci.yml`](.github/workflows/ci.yml) se ejecuta en cada push y en cada pull request. Lanza tres jobs en paralelo: backend (`verify`), frontend (`test` con Vitest y `npm audit`) y dependencias (OSV-Scanner). Configura Java 25, cachea Maven y Node, y publica los informes como artefactos (`backend/target/surefire-reports`, `frontend/test-results` y el SARIF de OSV).

## Análisis de dependencias

El proyecto analiza las dependencias del backend y del frontend en cada push:

- **OSV-Scanner** revisa `backend/pom.xml` (incluidas las dependencias transitivas resueltas) y `frontend/package-lock.json`. El job `Dependencias` falla si encuentra una vulnerabilidad no excluida.
- **`npm audit --audit-level=high`** se ejecuta en el job `Frontend` y falla ante vulnerabilidades altas o críticas.
- **Dependabot** ([`.github/dependabot.yml`](.github/dependabot.yml)) revisa cada semana Maven (`backend/pom.xml`), npm (`frontend/package.json`) y las propias GitHub Actions, y abre pull requests con las actualizaciones. Sus alertas aparecen en la pestaña **Security** del repositorio.

Las exclusiones justificadas viven en [`backend/osv-scanner.toml`](backend/osv-scanner.toml). Cada exclusión incluye un motivo y una fecha de caducidad para que se revise periódicamente; por ejemplo, se excluyen avisos de Spring Framework que solo afectan a Server-Sent Events o a vistas XSLT, funciones que Planazo no usa.

Para ejecutar el análisis en local:

```powershell
# Vulnerabilidades de npm
cd frontend
npm ci
npm run audit

# OSV-Scanner (binario en https://github.com/google/osv-scanner/releases)
osv-scanner scan source -r .
```

Además, el backend usa Spring Boot 3.5.16 con parches explícitos de Tomcat (10.1.62), Jackson (2.21.9) y Log4j (2.25.6) para incorporar las correcciones de seguridad más recientes de esas ramas.

## Funcionalidades

- Catálogo de 12 eventos con búsqueda, filtros por tipo/ciudad, ordenación por fecha, precio o título y filtro de destacados.
- Registro e inicio de sesión con email y contraseña, con sesión automática y renovación del access token mediante refresh token rotatorio.
- Inicio de sesión con GitHub y Google (OAuth 2.0, parámetro `state`, sin secretos en el navegador). Google requiere configurar sus credenciales en el entorno.
- Favoritos y reservas por usuario, con cancelación de reservas.
- Panel de administración para crear, editar y eliminar eventos y para cambiar roles (`ADMIN`, `GESTOR`, `CLIENTE`).
- Diseño responsive, tema claro/oscuro, toasts, estados de carga/vacío/error y navegación accesible.

## Credenciales de demostración

Estas cuentas se crean automáticamente al iniciar la aplicación si no existen:

| Rol | Email | Contraseña |
|---|---|---|
| `ADMIN` | `admin@planazo.local` | `AdminPlanazo2026!` |
| `GESTOR` | `gestor@planazo.local` | `GestorPlanazo2026!` |
| `CLIENTE` | `cliente@planazo.local` | `ClientePlanazo2026!` |

Cámbialas o elimínalas antes de usar la aplicación en producción.

## API REST

Base: `/api`. Las rutas protegidas requieren `Authorization: Bearer <token>`.

| Método | Ruta | Descripción | Acceso |
|---|---|---|---|
| `GET` | `/health` | Estado del servicio | público |
| `GET` | `/stats` | Contadores de eventos, ciudades, reservas y usuarios | público |
| `GET` | `/events?search=&type=&city=&sort=date\|price-asc\|price-desc\|title` | Catálogo filtrado y ordenado | público |
| `GET` | `/events/featured` | Eventos destacados | público |
| `GET` | `/events/{id}` | Detalle de un evento | público |
| `POST` | `/events` | Crear evento | `ADMIN`, `GESTOR` |
| `PUT` | `/events/{id}` | Editar evento | `ADMIN`, `GESTOR` |
| `DELETE` | `/events/{id}` | Eliminar evento | `ADMIN`, `GESTOR` |
| `POST` | `/auth/register` | Registro (devuelve tokens) | público |
| `POST` | `/auth/login` | Login con email y contraseña | público |
| `POST` | `/auth/refresh` | Rota el refresh token | público |
| `GET` | `/auth/me` | Usuario actual | autenticado |
| `POST` | `/auth/logout` | Revoca tokens | autenticado |
| `GET` | `/auth/oauth/{provider}` | Inicia OAuth (`github`, `google`) | público |
| `GET` | `/auth/oauth/{provider}/callback` | Callback OAuth | público |
| `GET` | `/auth/users` | Listado de usuarios | `ADMIN` |
| `PATCH` | `/auth/users/{id}/role?role=ADMIN\|GESTOR\|CLIENTE` | Cambiar rol | `ADMIN` |
| `POST` | `/bookings` | Crear reserva | autenticado |
| `GET` | `/bookings/me` | Reservas del usuario | autenticado |
| `DELETE` | `/bookings/{id}` | Cancelar reserva | autenticado |
| `GET` | `/favorites` | IDs de favoritos del usuario | autenticado |
| `POST` | `/favorites/{eventId}` | Añadir favorito | autenticado |
| `DELETE` | `/favorites/{eventId}` | Quitar favorito | autenticado |

El access JWT caduca a los 15 minutos y el refresh token a los 7 días. El refresh se guarda solo como SHA-256, se rota en cada uso y se revoca al cerrar sesión. Las contraseñas usan BCrypt con coste 12. La clave JWT se lee de `JWT_SECRET` (Base64, mínimo 32 bytes) y en producción debe ser propia.

## Configuración

Variables de entorno admitidas (valores por defecto para desarrollo local):

| Variable | Uso |
|---|---|
| `JWT_SECRET` | Firma de los JWT |
| `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET` | OAuth de GitHub |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | OAuth de Google |
| `OAUTH_REDIRECT_URI` | Plantilla de callback, `{provider}` se sustituye por `github` o `google` |
| `FRONTEND_URI` | URL a la que vuelve el flujo OAuth |
| `RENDER_EXTERNAL_URL` | La inyecta Render; sirve para derivar las dos URLs anteriores |
| `SPRING_DATASOURCE_URL` | Cadena JDBC de H2 (en Render apunta a `/app/data/planazo`) |

## Despliegue y costes

**URL publicada:** <https://planazo-o7us.onrender.com>

El repo incluye `render.yaml` y un `Dockerfile` multi-etapa que compila `backend/pom.xml`, incorpora `frontend/` al JAR y lo ejecuta con Java 25. Instrucciones en [docs/despliegue-render.md](docs/despliegue-render.md). El presupuesto en euros (conversiones y coste de PostgreSQL gestionado real) está en [docs/estudio-costes.md](docs/estudio-costes.md): la configuración actual cuesta **0 €/mes** y una base PostgreSQL persistente real desde **5,75 €/mes**.

> El plan gratuito de Render usa sistema de archivos efímero: la base de datos H2 se reinicia en cada deploy o reactivación. Las cuentas demo y los 12 eventos se vuelven a sembrar automáticamente, pero los usuarios, favoritos y reservas creados por los visitantes se pierden. Para conservarlos, monta un disco persistente en `/app/data` (0,23 €/mes) o migra a Render Postgres.
