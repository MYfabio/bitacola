# Instrucciones de implantación de Bitàcola en el servidor del centro

Esta guía deja Bitàcola funcionando en un servidor propio del centro con Docker (PostgreSQL, la aplicación y Caddy para el HTTPS), sin comprar ningún dominio. La IA (agente A1) funciona con **Google Cloud Vertex AI** en una región de la UE, con una cuenta de servicio del proyecto del centro.

> En toda la guía, `bitacola.vuestro-centro.cat` es el subdominio que usaréis. Sustituidlo por el vuestro.

## 0. Antes de empezar

### Reparto de tareas

| Quién | Qué | Fase |
| --- | --- | --- |
| Administración de Google Workspace del centro | Proyecto de Google Cloud, Vertex AI, cuenta de servicio, cliente OAuth y app de confianza para menores | 1 |
| Responsable de la red | IP fija, registro DNS interno y certificado | 2 |
| Responsable del servidor | Instalación con Docker, tareas programadas y copias | 3, 4 y 5 |

Pueden ser la misma persona. La fase 1 necesita una cuenta de administrador del Workspace.

### Qué hace falta

- Un servidor Linux (Ubuntu o Debian) con **Docker Engine** y el complemento `docker compose`. Con 2 núcleos, 4 GB de RAM y 20 GB de disco basta para un centro.
- Acceso al repositorio público de GitHub (`https://github.com/MYfabio/bitacola`). No hace falta cuenta ni permiso para descargarlo.
- El subdominio decidido (por ejemplo, `bitacola.vuestro-centro.cat`).
- `openssl` en el servidor para generar los secretos.

### Qué hay en el repositorio

| Fichero | Para qué |
| --- | --- |
| `Dockerfile` | Imagen de la app. Al arrancar aplica las migraciones de la base de datos y después arranca la web. |
| `docker-compose.yml` | Los tres contenedores: `db`, `app` y `caddy`. |
| `desplegament/env.produccio.example` | Plantilla del fichero `.env` del servidor. |
| `desplegament/Caddyfile` | Proxy HTTPS. El tipo de certificado se elige con `CADDY_TLS`. |
| `desplegament/caddy/Dockerfile` | Caddy con Cloudflare, solo para `CADDY_TLS=cloudflare`. |
| `desplegament/crontab.example` | Recogida nocturna, borrado y copia de la base de datos. |
| `scripts/prova-vertex.mjs` | Comprueba que Vertex responde antes de abrir la app. |
| `scripts/tasca.mjs` | Lo usa el crontab para lanzar las tareas desde dentro del contenedor. |

## 1. Google Cloud y Google Workspace

Con una cuenta de administrador del centro, en el mismo proyecto de Google Cloud donde está (o estará) el cliente OAuth de Classroom.

### 1.1 Vertex AI

1. En [console.cloud.google.com](https://console.cloud.google.com), comprobad que el proyecto tiene una **cuenta de facturación** asociada. Vertex AI no funciona sin ella.
2. *APIs y servicios → Biblioteca*: activad **Vertex AI API** (`aiplatform.googleapis.com`; en la consola nueva aparece como **Agent Platform API**). Si aún no lo están, activad también **Google Classroom API** y **Google Drive API**.

### 1.2 Cuenta de servicio

1. *IAM y administración → Cuentas de servicio → Crear cuenta de servicio*:
   - Nombre: `bitacola-vertex-ia`
   - Rol: **Usuario de Vertex AI** (`roles/aiplatform.user`; en la consola nueva se llama **Usuario de Agent Platform**). Ningún otro.
2. Dentro de la cuenta: *Claves → Agregar clave → Crear clave nueva → JSON*. Se descarga un fichero `.json`.
3. Guardadlo como `vertex-sa.json`. No lo enviéis por correo ni por chat: se copia directamente al servidor (fase 3).

> Si Google no deja crear la clave, la organización tiene activada la política `iam.disableServiceAccountKeyCreation` (viene activada por defecto en las organizaciones nuevas). El administrador tiene que hacer una excepción para este proyecto.

### 1.3 Cliente OAuth (inicio de sesión y Classroom)

1. *Pantalla de consentimiento de OAuth*: tipo de usuario **Interno**. Así solo entran cuentas del centro y los permisos de Drive no necesitan la verificación de Google.
2. Permisos (además de `openid`, `email` y `profile`), todos de solo lectura:

   ```
   https://www.googleapis.com/auth/classroom.courses.readonly
   https://www.googleapis.com/auth/classroom.rosters.readonly
   https://www.googleapis.com/auth/classroom.profile.emails
   https://www.googleapis.com/auth/classroom.coursework.students.readonly
   https://www.googleapis.com/auth/drive.readonly
   ```
3. *Credenciales → ID de cliente de OAuth* (aplicación web):
   - Origen de JavaScript autorizado: `https://bitacola.vuestro-centro.cat`
   - URI de redireccionamiento autorizados (los dos):

     ```
     https://bitacola.vuestro-centro.cat/api/auth/google/callback
     https://bitacola.vuestro-centro.cat/api/google/callback
     ```
4. Apuntad el **ID de cliente** y el **secreto**: van al `.env` del servidor (fase 3).
5. En [admin.google.com](https://admin.google.com) → *Seguridad → Control de acceso y datos → Controles de API → Gestionar el acceso de aplicaciones de terceros*, marcad el ID de cliente de Bitàcola como **De confianza**. Sin esto, Google bloquea la app en las cuentas de menores de 18 años.

> Los nombres de los menús de Google cambian a menudo; si no coinciden exactamente, buscad el equivalente.

## 2. Red del centro

1. **IP fija.** Reservad una IP local para el servidor (por ejemplo, `192.168.1.250`).
2. **DNS interno.** En el DNS del centro (Windows Server, pfSense, router…), un registro `A`: `bitacola.vuestro-centro.cat → 192.168.1.250`.
3. **Puertos.** Desde la red del centro, el servidor tiene que recibir por los puertos 80 y 443. Hacia fuera, tiene que poder salir por HTTPS a `*.googleapis.com` y `accounts.google.com` (Vertex, OAuth, Classroom y Drive) y, para construir la imagen, a Docker Hub y al registro de npm.
4. **Certificado.** Elegid uno y ponedlo en `CADDY_TLS` (fase 3):

   | `CADDY_TLS` | Cómo funciona | Qué hay que hacer |
   | --- | --- | --- |
   | `cloudflare` (recomendado si el dominio está en Cloudflare) | Certificado real de Let's Encrypt por DNS-01: no hace falta que el servidor sea accesible desde internet | Token de Cloudflare con permiso *Zone → DNS → Edit* en `CLOUDFLARE_API_TOKEN`, y en `docker-compose.yml` cambiar `image: caddy:2-alpine` por `build: ./desplegament/caddy` |
   | `fitxers` | Certificado de la entidad certificadora del centro (o de `mkcert`) | `cert.pem` (con la cadena) y `key.pem` en la carpeta `certs/`, y la raíz instalada en los equipos |
   | `intern` | Autoridad propia de Caddy, sin nada más | Instalar la raíz de Caddy en los equipos (ver abajo) |

   Raíz de Caddy, para `intern`, una vez arrancado:

   ```bash
   docker compose cp caddy:/data/caddy/pki/authorities/local/root.crt ./caddy-raiz.crt
   ```

   Se distribuye por directiva de grupo (Windows) o desde la consola de administración de Google (*Dispositivos → Redes → Certificados*, para los Chromebooks).

> Consecuencia de hacerlo interno: Bitàcola solo se abre desde la red del centro. Desde casa, el alumnado no llegará sin VPN.

## 3. Instalación en el servidor

### 3.1 Descargar el código

```bash
sudo git clone https://github.com/MYfabio/bitacola.git /opt/bitacola
```

```bash
sudo chown -R $USER /opt/bitacola && cd /opt/bitacola
```

### 3.2 Fichero `.env`

```bash
cp desplegament/env.produccio.example .env && chmod 600 .env
```

Generad los secretos (cada uno, una sola vez) y pegadlos en el `.env`:

```bash
openssl rand -hex 24      # POSTGRES_PASSWORD
openssl rand -base64 48   # SESSION_SECRET
openssl rand -base64 32   # TOKEN_ENCRYPTION_KEY
openssl rand -base64 32   # CRON_SECRET
```

Rellenad también `DOMINI`, `SITE_URL`, `CADDY_TLS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `COORDINACIO_EMAILS` y `GOOGLE_CLOUD_PROJECT` (el identificador del proyecto, no el nombre).

> Guardad una copia de `TOKEN_ENCRYPTION_KEY` fuera del servidor (gestor de contraseñas del centro). Sin esta clave, las copias de las entregas y los tokens de Google no se pueden descifrar, tampoco desde una copia de seguridad.

### 3.3 Cuenta de servicio

El fichero tiene que poder leerlo el usuario del contenedor (uid 1000) y nadie más:

```bash
mkdir -p secrets && mv ~/vertex-sa.json secrets/vertex-sa.json
```

```bash
sudo chown 1000:1000 secrets/vertex-sa.json && sudo chmod 400 secrets/vertex-sa.json
```

### 3.4 Arrancar

La primera vez tarda unos minutos en construir la imagen:

```bash
docker compose up -d --build
```

```bash
docker compose logs -f app
```

Tiene que decir `migracions al dia` y que la web escucha en el puerto 3000 (`Ctrl+C` para salir de los registros). Si alguna variable no es válida, la app **no atiende ninguna petición** (responde error 500 y el contenedor queda `unhealthy`) y el registro dice qué variable falla, nunca su valor. Después de corregir el `.env`: `docker compose up -d`.

### 3.5 Comprobar Vertex

```bash
docker compose exec app node scripts/prova-vertex.mjs
```

Si responde 404, el modelo no está disponible en la región: probad `AI_MODEL_PETIT=gemini-3.8-flash` o `GOOGLE_CLOUD_LOCATION=eu` en el `.env` y `docker compose up -d`. **Nunca `global`**: no garantiza que los datos se procesen en la UE (la app no arranca con ese valor).

### 3.6 Dar de alta el centro

```bash
docker compose exec app node scripts/crea-centre.mjs --nom "Institut …" --domini vuestro-centro.cat --coordinacio nombre@vuestro-centro.cat
```

El dominio es el del Google Workspace: solo podrán entrar cuentas de ese dominio. Después, la coordinación entra con su cuenta, fija las fechas del TR y añade a los tutores.

### 3.7 Demo pública (opcional)

`DEMO_ENABLED=1` en el `.env`, `docker compose up -d` y:

```bash
docker compose exec -e ALLOW_DEMO_SEED=1 app node scripts/sembra.mjs demo
```

## 4. Tareas programadas y copias de seguridad

En el crontab del usuario que usa Docker (`crontab -e`), pegad el contenido de `desplegament/crontab.example`:

- 02:30 cada noche: recogida de Classroom y Drive (congela las entregas nuevas).
- 03:30 cada noche: borrado de los cursos que han superado el plazo.
- 04:00 cada noche: copia de la base de datos en `/opt/bitacola/backups`, guardando 30 días.

Comprobad antes que la hora del servidor es la de Madrid (`timedatectl`). Las tareas se lanzan desde dentro del contenedor (`scripts/tasca.mjs`): el crontab no contiene el `CRON_SECRET` ni depende del certificado. El registro queda en `/opt/bitacola/tasques.log`.

Las copias contienen datos de alumnado menor: la carpeta tiene que quedar solo para el administrador y, si se copian fuera del servidor, cifradas.

Restaurar una copia (borra lo que haya):

```bash
docker compose exec -T db pg_restore -U bitacola -d bitacola --clean --if-exists < backups/bitacola-AAAA-MM-DD.dump
```

## 5. Actualizar

```bash
cd /opt/bitacola && git pull && docker compose up -d --build
```

Las migraciones nuevas se aplican solas al arrancar.

## 6. Comprobación antes de abrirla al claustro

Desde un ordenador de aula:

1. **HTTPS.** `https://bitacola.vuestro-centro.cat` se abre sin avisos de seguridad.
2. **Dominio.** Una cuenta `@gmail.com` no puede entrar; una del centro, sí.
3. **Menores.** Un alumno de prueba menor de 18 años puede entrar y registrar una sesión.
4. **A1 con Vertex.** Al pegar un resumen con nombres reales, la propuesta llega ordenada y los nombres se ven tal como se escribieron (a la IA le llegan sustituidos por marcadores). En `/privacitat` dice que la IA es Gemini, de Google Cloud Vertex AI, en la región configurada.
5. **Classroom.** Un tutor conecta su cuenta, importa una tarea activa y «Actualitza ara» lee los documentos del alumnado.

## 7. Problemas frecuentes

| Síntoma | Causa probable | Solución |
| --- | --- | --- |
| Todas las páginas dan error 500 | Una variable del `.env` no es válida | `docker compose logs app` dice cuál; corregidla y `docker compose up -d` |
| El navegador avisa de que el certificado no es seguro | Con `intern` o `fitxers`, la raíz no está instalada en ese equipo | Instalad la raíz (fase 2) o pasad a `cloudflare` |
| Google dice `redirect_uri_mismatch` | Las URI del cliente OAuth no coinciden con `SITE_URL` | Revisad que estén las dos URI de la fase 1.3, con `https` y sin barra final |
| Un alumno ve «acceso bloqueado» al entrar | La app no está marcada como de confianza para menores | Fase 1.3, punto 5 |
| La IA da error y `prova-vertex` dice 403 y habla de *billing* | El proyecto no tiene cuenta de facturación vinculada (la API se puede activar sin ella, pero no responde) | Fase 1.1, punto 1 |
| La IA da error y `prova-vertex` dice 403 | Falta el rol de la cuenta de servicio o la API no está activada. En la consola el rol ahora se llama **Usuario de Agent Platform** (antes «Usuario de Vertex AI») | Fases 1.1 y 1.2 |
| La IA da error y `prova-vertex` dice 404 | El modelo no está en esa región o se ha retirado | Fase 3.5 |
| `prova-vertex` no encuentra el fichero de credenciales | Permisos de `secrets/vertex-sa.json` | Fase 3.3 (`chown 1000:1000` y `chmod 400`) |
| La recogida nocturna no hace nada | El crontab no se ejecuta o la hora del servidor no es la correcta | Mirad `/opt/bitacola/tasques.log` y `timedatectl` |

## 8. Diferencias con la guía anterior de Vertex

La guía *Adaptación a Vertex AI y despliegue en servidor interno* era un borrador. El código del repositorio ya lo hace así:

| La guía decía | El código hace |
| --- | --- |
| Modelo `gemini-2.5-flash` | Retirado el 20-10-2026. Por defecto `gemini-3.5-flash`, se cambia con `AI_MODEL_PETIT`; si Vertex responde 404, la app elige uno vigente y lo avisa en el registro. |
| Quitar Anthropic | Se mantiene como alternativa: `IA_PROVIDER=vertex`, `anthropic` o `demo`. En producción hay que elegirlo explícitamente. |
| Redirección `/api/auth/callback` | `/api/auth/google/callback` y `/api/google/callback` (las dos). |
| `ALLOWED_DOMAINS` | No existe: el dominio es de cada centro y se fija con `crea-centre.mjs`. |
| Claves en hexadecimal | `TOKEN_ENCRYPTION_KEY` tiene que ser de 32 bytes en **base64** (`openssl rand -base64 32`). |
| `npm run migrate` a mano | Las migraciones se aplican solas al arrancar el contenedor. |
| Borrado mensual con `curl` y el secreto en el crontab | Diario, desde dentro del contenedor, sin el secreto en el crontab. |
| Caddy estándar con DNS-01 | Hace falta la imagen con el módulo de Cloudflare (`desplegament/caddy`). |
| No decía nada de la conexión a PostgreSQL | Va sin SSL dentro de la red de Docker (contenedor `db`, regla en `db/ssl.mjs`). |

## 9. Pendiente antes de usarla con alumnado real

No es técnico: la página de privacidad es un borrador. Faltan los datos del responsable del tratamiento y la revisión jurídica (incluido el contrato de tratamiento de datos de Google Cloud).
