# Estudio comparativo de coste de explotación

**Aplicación:** Planazo (backend Spring Boot en `backend/`, interfaz web en `frontend/` servida como recursos estáticos por el propio backend, autenticación JWT con refresh, OAuth de GitHub/Google, roles, favoritos y reservas).

**Fecha de consulta de precios:** 19 de noviembre de 2026.
**Conversión a euros:** 1 USD = **0,91216 EUR** (tipo de cambio del 24 de noviembre de 2026 obtenido de frankfurter.app a partir de los datos del BCE). Todos los importes de este documento están en **€/mes** y redondeados a 2 decimales; entre paréntesis se conserva el importe publicado por el proveedor en USD para poder contrastarlo con su factura.
**Regiones europeas** cuando existen: Render Frankfurt, AWS eu-central-1, Azure West Europe, GCP europe-west1.

## 1. Hipótesis de la comparativa

Para que las cifras sean comparables se estima una **explotación académica/demo**:

- 1 servicio web (API + frontend estático) y 1 base de datos.
- Tráfico bajo: < 10.000 peticiones/mes y < 5 GB de transferencia saliente.
- HTTPS gestionado, un único dominio, sin SLA contractual.
- Se excluyen créditos promocionales de alta categoría y se indican aparte los periodos de prueba.
- Los importes son **orientativos**; antes de contratar hay que usar las calculadoras oficiales.

> Nota importante para esta app: el código usa H2 en modo archivo por defecto (`./data/planazo`). En Render/GCP/AWS/Azure el sistema de archivos efímero pierde la base de datos al reiniciar. Para una explotación real hay que migrar a PostgreSQL gestionado o montar un disco persistente en `/app/data`; ambos casos se reflejan en la tabla y en el presupuesto detallado de la sección 6.

## 2. Tabla comparativa

| Proveedor | Arquitectura mínima recomendada | Coste mensual aprox. (demo) | Coste mensual aprox. (producción ligera) | Complejidad operativa |
|---|---|---:|---:|---|
| **Render** | Web Service Hobby (Docker, 512 MB) + H2 efímero. Blueprint `render.yaml`. | **0 €** | **6,61 €** (6,39 € por 0,5 CPU/512 MB + 0,23 € por 1 GB SSD). Render Postgres real desde 5,47 €/mes (sección 6). | **Muy baja**: deploy desde Git, TLS y CDN incluidos. |
| **AWS** | Elastic Beanstalk Standard, 1 × t3.micro (8 GB EBS + IP pública). Opcional ALB + RDS. | **≈ 10,95 €** (10,95 $; el Free Tier de 6 meses lo cubre con créditos). ≈ 26,45 € con ALB según ejemplo oficial. | **≈ 22,80-41,05 €** añadiendo RDS db.t3.micro (≈ 10,95-13,68 €) y ALB (≈ 14,59-16,42 €). | **Media-alta**: VPC, ALB, RDS, IAM, CloudWatch. |
| **MS Azure** | App Service F1 (gratis, 60 CPU-min/día, 1 GB, sin SLA) o B1 Linux (1 vCPU/1,75 GB). PostgreSQL Flexible Server B1ms. | **0 €** con F1 (solo desarrollo) / **≈ 11,99 €** con B1 Linux. | **≈ 23,72-27,36 €** (B1 Linux ≈ 11,99 € + PostgreSQL B1ms ≈ 11,86-14,59 €). El plan B1ms es burstable y no factura cuando está parado. | **Media**: integración con GitHub Actions y Azure AD; bien documentado. |
| **Google Cloud** | Cloud Run (facturación por petición, 1 vCPU/512 MiB) + H2 en contenedor. O Cloud SQL PostgreSQL. | **0-2,74 €**: 2 M peticiones, 180.000 vCPU-s y 360.000 GiB-s gratis/mes. | **≈ 7,30-16,42 €** con Cloud SQL PostgreSQL compartido (≈ 7,30-13,68 €); el ejemplo oficial de 10 M peticiones con 1 vCPU/512 MiB es ≈ 12,49 €. | **Media**: escalado a cero y sin servidores, pero hay que configurar Cloud SQL/Artifact Registry. |

## 3. Desglose por proveedor

### Render
El plan *Hobby* cuesta 0 €/mes más compute. El Web Service **Free** tiene 512 MB de RAM y 5 GB de banda incluidos; se suspende tras 15 minutos de inactividad y tarda en reactivarse. El siguiente escalón (0,5 CPU, 512 MB, plan `0.5c-512mb`) cuesta **6,39 €/mes** (7 $). Los discos SSD persistentes cuestan **0,23 €/GB/mes** (0,25 $) y Render Postgres tiene un plan gratuito de 0 €/mes (caduca a los 30 días), un plan mínimo de pago de **5,47 €/mes** (6 $) y un plan de 1 GB de RAM de **17,33 €/mes** (19 $); el almacenamiento de Postgres se factura aparte a **0,27 €/GB/mes** (0,30 $).

**Ventajas para esta entrega:** un solo `render.yaml` crea el servicio, el Dockerfile compila el backend desde `backend/pom.xml`, copia `frontend/` dentro del JAR y lo ejecuta con Java 25, y la URL pública sale lista con TLS. Es la opción más barata y rápida para el despliegue solicitado.

**Riesgo:** sin disco ni Postgres, usuarios y reservas se reinician con cada deploy. Mitigación: disco persistente de 1 GB (0,23 €/mes) o una base de datos Render Postgres real (sección 6).

### AWS
Elastic Beanstalk no cobra plataforma; se paga lo que aprovisiona. La propia documentación de AWS estima **≈ 10,95 €/mes** (12 $) para un entorno Standard de una sola instancia t3.micro con IP pública y 8 GB gp3, y **≈ 26,45 €/mes** (29 $) si se añade un Application Load Balancer. RDS db.t3.micro añade aproximadamente 10,95-13,68 €/mes (12-15 $) más almacenamiento. Los nuevos accounts tienen 6 meses de Free Tier con créditos que cubren el escenario mínimo.

**Ventaja:** control total y ecosistema maduro. **Inconveniente:** el coste real crece rápido por IP pública, ALB, NAT y RDS; requiere más configuración de seguridad (security groups, IAM).

### Microsoft Azure
App Service ofrece un plan **F1 gratuito** (60 CPU-minutos/día, 1 GB, sin SLA, no recomendado para producción) y el plan **B1 Linux** a 0,018 $/hora ≈ **11,99 €/mes** según Azure Retail Prices API (West Europe). Azure Database for PostgreSQL Flexible Server en SKU burstable **B1ms** (1 vCPU, 2 GiB) ronda los **11,86-14,59 €/mes** (13-16 $) en la misma región; el SKU se puede parar cuando no se usa.

**Ventaja:** buena integración con GitHub Actions y Entra ID. **Inconveniente:** las tarifas exactas varían mucho por región y los SKUs "burstable" pueden tener créditos de CPU limitados.

### Google Cloud
Cloud Run con facturación por petición incluye cada mes 2 M peticiones, 180.000 vCPU-segundos y 360.000 GiB-segundos gratis; fuera de ahí, 1 vCPU cuesta 0,0000219 €/s (0,000024 $/s) activo y 1 GiB 0,00000228 €/GiB-s (0,0000025 $/GiB-s) en europe-west1, Tarifa 1. El ejemplo oficial con 10 M peticiones, 1 vCPU y 512 MiB cuesta **12,49 €/mes** (13,69 $). Cloud SQL PostgreSQL compartido añade aproximadamente **7,30-13,68 €/mes** (8-15 $), mientras que mantener H2 dentro del contenedor sale gratis pero no persiste.

**Ventaja:** escalado a cero: si no hay tráfico, compute ≈ 0. **Inconveniente:** cold starts y coste fijo de Cloud SQL si se quiere persistencia.

## 4. Coste de explotación (no solo infraestructura)

| Proveedor | Tiempo de despliegue | Curva de aprendizaje | Observabilidad incluida | Persistencia sin coste extra |
|---|---|---|---|---|
| Render | Minutos (Blueprint) | Baja | Métricas y logs 7 días (Hobby) | No (disco o Postgres de pago) |
| AWS | Horas | Alta | CloudWatch (parcialmente gratuito) | Sí, EBS local |
| Azure | Horas | Media-alta | Application Insights (cuota gratuita) | Sí, almacenamiento App Service |
| GCP | Minutos-horas | Media | Cloud Logging/Monitoring (cuota gratuita) | No (Cloud Run efímero) |

## 5. Recomendación

Para **esta entrega académica**, Render es la mejor opción: coste **0 €/mes** con el plan Hobby, despliegue desde el repositorio de la aplicación (`Nihilux-SP/Planazo-entradas`) y HTTPS sin configuración. El blueprint `render.yaml` queda en el repositorio para reproducirlo.

Si el proyecto continuara y el tráfico creciera, la siguiente opción más eficiente económicamente sería **Cloud Run** (paga por petición y escala a cero), seguida de Render con plan de 6,39 € más disco o Postgres. AWS y Azure resultan recomendables solo cuando se necesiten servicios enterprise (VPC avanzada, cumplimiento específico, integración con directorio corporativo), ya que su coste mínimo es superior y exige más trabajo de operación.

## 6. Presupuesto de la entrega y de PostgreSQL gestionado real

### 6.1 Presupuesto actual de la entrega

| Concepto | Cantidad | Coste mensual | Coste anual |
|---|---|---:|---:|
| Web Service Hobby en Render (Docker, 512 MB) | 1 servicio | **0 €** | **0 €** |
| HTTPS, dominio `onrender.com` y despliegue desde Git | Incluido | 0 € | 0 € |
| Disco persistente de 1 GB (opcional) | 1 disco | 0,23 € | 2,74 € |
| **Total desplegado actualmente (H2 efímero)** | | **0 €/mes** | **0 €/año** |

### 6.2 Presupuesto de una base de datos PostgreSQL real (Render Postgres)

Precios oficiales de Render Postgres convertidos a euros con 1 USD = 0,91216 EUR:

| Plan / concepto | Recursos | Tarifa oficial | Coste mensual | Coste anual |
|---|---|---|---:|---:|
| `free` | 0,1 CPU / 256 MB / 1 GB, 100 conexiones | 0 $ | 0 € | 0 € |
| `0.1c-256mb` | 0,1 CPU / 256 MB, 100 conexiones | 6 $ | **5,47 €** | 65,68 € |
| `0.5c-1g` | 0,5 CPU / 1 GB, 100 conexiones | 19 $ | **17,33 €** | 207,97 € |
| `1c-2g` | 1 CPU / 2 GB, 100 conexiones | 40 $ | **36,49 €** | 437,84 € |
| Almacenamiento | 1 GB (se suma al plan de compute) | 0,30 $/GB | **0,27 €/GB** | 3,28 €/GB |

> El plan `free` **caduca a los 30 días**, no permite backups y solo admite una instancia por workspace; por eso no se considera una base de datos real para una entrega permanente. Los planes de pago incluyen *point-in-time recovery*, exportaciones lógicas y conexión privada desde el Web Service de la misma región (Frankfurt).

**Escenarios con PostgreSQL real:**

| Escenario | detalle | Coste mensual | Coste anual |
|---|---|---:|---:|
| A. Persistencia mínima real | Postgres `0.1c-256mb` (5,47 €) + 1 GB (0,27 €) | **5,75 €/mes** | **68,96 €/año** |
| B. Igual que A + Web Service Free | Base de datos 5,75 € + web sin coste | **5,75 €/mes** | **68,96 €/año** |
| C. Producción ligera recomendada | Postgres `0.5c-1g` (17,33 €) + 5 GB (1,37 €) + Web Service 0,5 CPU (6,39 €) | **25,08 €/mes** | **301,01 €/año** |

**Conclusión:** mantener la entrega tal como está cuesta **0 €/mes**. Si se exige persistencia real de usuarios, favoritos y reservas, el coste mínimo con PostgreSQL gestionado es **5,75 €/mes (68,96 €/año)**; la configuración recomendada para producción ligera es **25,08 €/mes (301,01 €/año)**. Para activarla hay que añadir el driver JDBC de PostgreSQL al backend, crear la instancia en Frankfurt y sustituir `SPRING_DATASOURCE_URL` por la URL JDBC interna que Render facilita (el blueprint puede declarar el recurso `databases:`).

## 7. Fuentes

- Franco-Alemán / BCE vía frankfurter.app: `https://api.frankfurter.app/latest?from=USD&to=EUR` (tipo del 24-11-2026: 0,91216).
- Render — Pricing: https://render.com/pricing (consultado 19-11-2026).
- Render — Compute plans (Postgres): https://render.com/docs/compute-plans (consultado 19-11-2026).
- Render — Create and connect to Render Postgres: https://render.com/docs/postgresql-creating-connecting (consultado 19-11-2026).
- Render — Free instances y limitación de 30 días: https://render.com/docs/free (consultado 19-11-2026).
- Render — Persistent disks: https://render.com/docs/disks (consultado 19-11-2026).
- AWS — Elastic Beanstalk Pricing: https://aws.amazon.com/elasticbeanstalk/pricing/ (consultado 19-11-2026).
- Azure — App Service Linux pricing: https://azure.microsoft.com/en-us/pricing/details/app-service/linux/ y Azure Retail Prices API `https://prices.azure.com/api/retail/prices` (consultado 19-11-2026).
- Azure — PostgreSQL Flexible Server pricing: https://azure.microsoft.com/en-us/pricing/details/postgresql/flexible-server/ (consultado 19-11-2026).
- Google Cloud — Cloud Run pricing: https://cloud.google.com/run/pricing (consultado 19-11-2026).
