# Bitàcola

Transparència en l'ús de la IA als treballs llargs de l'alumnat (ESO, batxillerat i FP), començant pel treball de recerca (TR). App de l'ecosistema [aulaia.cat](https://www.aulaia.cat), pensada per a `bitacola.aulaia.cat`.

L'alumnat registra com fa servir la IA mentre treballa; el docent ho segueix amb criteris comuns. **La IA proposa; el docent decideix i signa.**

## Tipus de treball

Cada grup és una tasca de Classroom, i en importar-la el docent tria el tipus (no es pot canviar després):

| | Treball de recerca (`tr`) | Altre treball (`altre`) |
| --- | --- | --- |
| Fases | Tria del tema, marc teòric, metodologia, treball de camp, anàlisi, redacció, conclusions | Planificació, cerca d'informació, elaboració, redacció, revisió, presentació |
| Dates | Les fixa la coordinació (inici i lliurament) | La data de lliurament de la tasca de Classroom |
| Qui el veu | L'alumne, el seu tutor i la coordinació | L'alumne i el seu docent; la coordinació, no |
| Quants | Un per alumne i curs (si canvia de grup de TR, el treball el segueix) | Un per alumne i tasca |

Un alumne pot tenir el TR i diversos treballs més; a «El meu treball» tria quin obre. La decisió és del 17-11-2026: el pilot es fa amb el TR, però el model ja admet qualsevol treball llarg.

## Principis que no canvien

1. Cap agent posa nota ni decideix si hi ha frau. A l'alumne només li arriba el que el docent ha validat.
2. No és un detector: mai es calcula ni es mostra cap «percentatge de text fet amb IA».
3. Res personal a la IA: s'anonimitza abans de qualsevol crida.
4. Declarar no penalitza: tots els textos són formatius.
5. Alumnat menor: dades mínimes i tot a la UE. La IA va per Google Cloud Vertex AI (regió de la UE, compte de servei del centre) o per l'API d'Anthropic; mai per l'API de consum de Gemini (AI Studio), les condicions de la qual no permeten apps per a menors de 18 anys.

## Què hi ha fet (fase 1: registre i lliurament)

| Rol | Pantalles |
| --- | --- |
| Alumne | Benvinguda, El meu treball (amb selector si en té més d'un), Registre d'ús de la IA (amb A1 i confirmació), Lliurament i declaració final |
| Tutor | Panell amb una taula per grup, fitxa de l'alumne, connexió amb Classroom i Drive (amb el tipus de treball), Excel per grups, informe en PDF i Word |
| Coordinació | Estat dels TR del curs, configuració del centre (dates del TR), tutors i rols, Excel per grups, òrgans i compte de Drive de les actes |
| Tutor (acció tutorial) | Grups de tutoria importats de Classroom, registre d'entrevistes FML_02 (amb IA opcional per redactar) que s'afegeixen al document de cada alumne al Drive |
| Coordinació (acció tutorial) | Cobertura per etapa (mai per tutor) i carpeta de tutoria del Drive |
| Professorat (docent, tutor, coordinació) | Actes de reunió: convocatòria, assistent en sis passos (ordre del dia, assistència, redacció, revisió amb IA, resum amb IA, desar al Drive) i arxiu |

També: entrada amb Google limitada al domini del centre, català i castellà, demo pública de només lectura i accés de desenvolupament.

**No hi és encara:** punts d'ordre del dia que la coordinació porta a diverses reunions (actes), històric plurianual de tutoria, assistent integrat (fase 2), revisió assistida A2-A7 amb corba, desglossament i punts per aclarir (fase 3, pensada per al TR), valoració signada, notificacions i dades agregades (fase 4).

**Desplegament:** preparat per a un servidor del centre amb Docker (Postgres, app i Caddy) i Vertex AI. Pas a pas (en castellà) a [docs/IMPLANTACION-SERVIDOR.md](docs/IMPLANTACION-SERVIDOR.md).

## Posada en marxa en local

Cal Node 22 o superior i PostgreSQL instal·lat (només se'n fan servir `initdb` i `pg_ctl`).

```bash
npm install
```

```bash
npm run db:dev:engega
```

Crea `.env.local` a partir de `.env.example` (amb `DATABASE_URL=postgresql://bitacola@127.0.0.1:54331/bitacola_dev`, i `DEMO_ENABLED=1`, `DEV_LOGIN=1`, `ALLOW_DEMO_SEED=1`, `IA_PROVIDER=demo` per treballar en local sense cap clau).

```bash
npm run db:migra
```

```bash
npm run sembra:demo
```

```bash
npm run sembra:proves
```

```bash
npm run dev
```

L'app queda a `http://localhost:3311`. A `/demo` hi ha la demo (només lectura). A `/entra`, amb `DEV_LOGIN=1`, es pot entrar com qualsevol persona del centre de proves, on sí que es pot escriure.

## Variables d'entorn

Només els noms; els valors reals viuen al `.env` del servidor o al teu `.env.local`, mai al repositori. Plantilles: `.env.example` (local) i `desplegament/env.produccio.example` (servidor).

| Variable | Per a què |
| --- | --- |
| `DATABASE_URL`, `TEST_DATABASE_URL` | Base de dades i base de dades dels tests |
| `SITE_URL` | URL pública sense barra final (redireccions d'OAuth) |
| `SESSION_SECRET` | Signatura de les galetes efímeres d'OAuth |
| `TOKEN_ENCRYPTION_KEY` | Xifratge dels tokens de Google i de les còpies dels lliuraments (32 bytes en base64) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Client OAuth intern del centre |
| `COORDINACIO_EMAILS` | Correus que entren directament com a coordinació (només puja de rol) |
| `ACTES_COMPTE_DRIVE` | Opcional: correu del compte propi de Bitàcola per a les actes (p. ex. `bitacola@domini`). Si hi és, només s'accepta aquest compte |
| `IA_PROVIDER` | `vertex`, `anthropic` o `demo`. En producció és obligatòria |
| `GOOGLE_CLOUD_PROJECT`, `GOOGLE_CLOUD_LOCATION`, `GOOGLE_APPLICATION_CREDENTIALS` | Vertex AI: projecte, regió de la UE (per defecte `europe-west1`; mai `global`) i fitxer del compte de servei |
| `GOOGLE_CREDENTIALS_JSON` | Vertex AI a Railway (sense disc): el **contingut** del JSON del compte de servei, tal qual o en base64, en lloc del fitxer. Si hi és, té preferència |
| `ANTHROPIC_API_KEY` | API d'Anthropic, si `IA_PROVIDER=anthropic` |
| `AI_MODEL_PETIT` | Model d'A1 (opcional): per defecte `gemini-3.5-flash` o `claude-haiku-5-5` |
| `AI_MAX_PETICIONS_USUARI_DIA`, `AI_MAX_TOKENS_CENTRE_DIA`, `AI_TIMEOUT_MS` | Cupo i límit de temps |
| `CRON_SECRET` | Autoritza la recollida programada |
| `DEMO_ENABLED`, `DEV_LOGIN`, `ALLOW_DEMO_SEED` | Demo i accés de desenvolupament. Absents = apagats |

En producció l'app **no arrenca** amb valors d'exemple, secrets curts, `SITE_URL` sense `https`, `DEV_LOGIN=1`, sense `IA_PROVIDER` o amb Vertex fora de la UE (`lib/env.ts`).

## Google: pas a pas per a l'administrador del centre

Bitàcola s'instal·la com a aplicació **interna** del Google Workspace de cada centre. Així els permisos de lectura de Classroom i Drive no necessiten la verificació externa de Google, i només hi poden entrar comptes del centre.

1. **Projecte.** A [console.cloud.google.com](https://console.cloud.google.com), amb un compte d'administrador del centre, crea un projecte dins de l'organització del centre (per exemple, `Bitacola`).
2. **API.** Activa-hi **Google Classroom API** i **Google Drive API**.
3. **Pantalla de consentiment.** Tipus d'usuari: **Intern**. Nom de l'app: `Bitàcola`. Domini autoritzat: `aulaia.cat`.
4. **Permisos (scopes).** A més de `openid`, `email` i `profile`:

   ```
   https://www.googleapis.com/auth/classroom.courses.readonly
   https://www.googleapis.com/auth/classroom.rosters.readonly
   https://www.googleapis.com/auth/classroom.profile.emails
   https://www.googleapis.com/auth/classroom.coursework.students.readonly
   https://www.googleapis.com/auth/drive.readonly
   ```

   Tots són de només lectura. `drive.readonly` és el mínim que funciona: cal exportar el text dels documents adjunts a la tasca, i `drive.file` només veu fitxers creats amb la mateixa app.
5. **Credencials.** Crea un **ID de client d'OAuth** de tipus **Aplicació web** amb:
   - Orígens de JavaScript autoritzats: `https://bitacola.aulaia.cat` (i `http://localhost:3311` per a proves en local).
   - URI de redirecció autoritzats:

     ```
     https://bitacola.aulaia.cat/api/auth/google/callback
     https://bitacola.aulaia.cat/api/google/callback
     http://localhost:3311/api/auth/google/callback
     http://localhost:3311/api/google/callback
     ```
6. **Clau.** Copia l'ID de client i el secret a `GOOGLE_CLIENT_ID` i `GOOGLE_CLIENT_SECRET` (Railway o `.env.local`). No els enviïs per correu ni per xat.
7. **Alumnat menor.** A la consola d'administració ([admin.google.com](https://admin.google.com)), a *Seguretat → Control d'accés i de dades → Controls d'API*, marca Bitàcola com a **aplicació de confiança** pel seu ID de client. Sense això, Google bloqueja les apps de tercers als comptes marcats com a menors de 18 anys.

> Els noms dels menús de Google canvien sovint; si no coincideixen exactament, busca l'equivalent.
>
> Al servidor del centre, substitueix `bitacola.aulaia.cat` pel subdomini del centre. Vertex AI (compte de servei) es configura al mateix projecte: [docs/IMPLANTACION-SERVIDOR.md](docs/IMPLANTACION-SERVIDOR.md).

### Actes: compte propi de Bitàcola al Drive

Les actes es desen al Drive del centre amb un compte propi de Bitàcola, no amb el de cap docent:

1. Crea un compte del Workspace per a Bitàcola (per exemple, `bitacola@domini-del-centre`).
2. Crea una unitat compartida «Actes» amb una carpeta per a cada departament o equip.
3. Comparteix aquestes carpetes amb el compte de Bitàcola amb el rol **Col·laborador** (pot crear i editar, no esborrar ni moure).
4. Activa **Google Calendar API** al projecte i afegeix a la pantalla de consentiment els permisos `https://www.googleapis.com/auth/drive` i `https://www.googleapis.com/auth/calendar.events`. Els demana només aquest compte: com que només té accés a les carpetes compartides, no veu res més; Calendar serveix per enviar les convocatòries des del seu calendari als membres de cada òrgan (si no s'accepta, Drive funciona igualment i no s'envien invitacions).
5. A Bitàcola, la coordinació va a «Òrgans i Drive», prem «Connecta el compte de Bitàcola» i entra **amb aquest compte**. El callback rebutja el compte de qui el connecta i els d'altres dominis.

No cal cap URI de redirecció nova: torna per `/api/google/callback`.

**Límit actual:** hi ha un sol client OAuth per instal·lació (variables d'entorn), suficient per al pilot amb un centre. Per obrir-la a més centres caldrà desar un client per centre.

## Donar d'alta un centre

```bash
npm run centre:crea -- --nom "Institut …" --domini institut.cat --coordinacio nom@institut.cat
```

Després, la coordinació entra amb el seu compte, fixa les dates del TR i afegeix els tutors. Cada tutor connecta Classroom, tria la tasca i en diu el tipus (TR o un altre treball); l'alumnat s'importa de la llista de classe.

### Com ha de ser la tasca a Classroom

1. Tasca del treball amb les plantilles: document del treball i, si cal, presentació, full de càlcul i document de registre.
2. «Cada alumne rep una còpia» a cada plantilla.
3. L'alumne hi afegeix el que genera fora (per exemple, l'exportació de les converses amb la IA).
4. Quan marca «Lliurat», Bitàcola en desa una còpia congelada (text xifrat, empremta SHA-256 i hora) a la lectura següent.

## Esborrat automàtic

`POST /api/ops/esborrat` amb `Authorization: Bearer <CRON_SECRET>` esborra els documents dels cursos on ja ha passat el termini: tancament del curs (31 d'agost del segon any) més els mesos que fixa el centre. Amb `?prova=1` només diu què s'esborraria. S'ha de cridar cada dia des d'una tasca programada (al servidor del centre, `desplegament/crontab.example`). La regla és a `lib/esborrat.ts` i el detall de què s'esborra, a [docs/DADES.md](docs/DADES.md).

## Recollida programada

`POST /api/ops/recollida` amb la capçalera `Authorization: Bearer <CRON_SECRET>` llegeix tots els grups i congela els lliuraments nous. S'ha de cridar cada nit des d'una tasca programada (al servidor del centre, `desplegament/crontab.example`). El tutor també pot prémer «Actualitza ara».

## IA

- Només A1 (normalitzador de sessions). Proveïdor segons `IA_PROVIDER` (`lib/ia/config.ts` i `lib/ia/proveidor.ts`):
  - `vertex`: Gemini per Google Cloud Vertex AI, amb compte de servei i en una regió de la UE. Per defecte `gemini-3.5-flash`; si Vertex respon 404 (model retirat o no disponible a la regió), en tria un Flash estable vigent i ho avisa al registre.
  - `anthropic`: `claude-haiku-5-5` per l'API d'Anthropic.
  - `demo`: no surt res del servidor. El centre de demostració sempre fa servir aquest.
  - Si el proveïdor triat no té la configuració, A1 falla i ho diu: mai una demo silenciosa.
- Un sol servei per a totes les crides (`lib/ia/servei.ts`): anonimitza, comprova el cupo, valida la sortida amb Zod, reintenta un cop i desa la traça sense contingut.
- Prompts versionats a `lib/ia/prompts/`. Les v1 són les de la guia tècnica (només TR); les v2 (`comu.v2.txt`, `a1.v2.txt`) les generalitzen i reben el tipus de treball i les seves fases. Canviar-ne un és crear un fitxer nou.
- L'esquema d'A1 depèn del tipus de treball: només accepta les fases d'aquell tipus.
- Si la IA falla es diu, i l'alumne pot omplir la sessió a mà.

## Proves

```bash
npm test
```

Fan servir la base de dades `bitacola_test` del Postgres local. Cobreixen l'aïllament entre centres, els permisos per rol (la coordinació no veu els altres treballs), els diversos treballs per alumne i les fases per tipus, la demo sense escriptura, l'anonimitzador, A1 (amb proveïdor simulat), la recollida i la congelació (amb un Google simulat), les exportacions i els dos idiomes.

```bash
npm run verifica
```

## Dades i privacitat

Vegeu [docs/DADES.md](docs/DADES.md): què es guarda, per a què, quant de temps i què falta abans del pilot.

## Estructura

```
app/            pàgines i rutes (públiques, /alumne, /tutor, /coordinacio, /api)
components/     interfície (Material Design 3 amb tokens propis)
config/         identitat de l'app
db/             migracions SQL numerades i regla d'SSL de Postgres
desplegament/   Caddyfile, plantilla del .env del servidor i crontab (amb Dockerfile i docker-compose.yml a l'arrel)
lib/auth        sessió, permisos i OAuth de Google
lib/db          repositoris (totes les consultes filtren per centre)
lib/serveis     el que pot fer cada rol, amb els permisos comprovats
lib/ia          anonimitzador, prompts, proveïdors i servei
lib/google      Classroom i Drive (només lectura) i recollida
lib/exporta     Excel, PDF i Word
missatges/      ca.json i es.json
scripts/        base de dades local, sembra, alta de centres, icones i marca
tests/          proves
```

## Llicència

Codi obert amb llicència [GNU AGPL v3](LICENSE) o posterior. Qualsevol centre el pot fer servir, adaptar i instal·lar al seu servidor de franc. Si algú n'ofereix una versió modificada per internet, ha de publicar també el codi dels seus canvis amb la mateixa llicència.

Per instal·lar-la en un centre: [docs/IMPLANTACION-SERVIDOR.md](docs/IMPLANTACION-SERVIDOR.md).
