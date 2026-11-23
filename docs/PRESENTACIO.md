# Bitàcola: presentació per a altres centres

*Dos textos per enganxar. Canvia el que hi ha entre claudàtors.*

- **Versió curta:** per al fòrum Nus (comunitat.edigital.cat), amb el mateix to que el fil de les aplicacions d'aulaia.cat.
- **Versió llarga:** per a qui demani el detall, o per a la portada del GitHub.

---

# Versió curta (fòrum Nus)

**Títol:** Bitàcola: l'ús de la IA als treballs, les actes i la tutoria amb el Google del centre (codi obert)

**Etiquetes:** ia, intel·ligència-artificial

Hola a tothom,

Fa unes setmanes us vaig compartir les aplicacions d'aulaia.cat. Avui us n'ensenyo una de diferent: aquesta no cal demanar-la, perquè el codi és obert i cada centre se la pot instal·lar al seu servidor.

Es diu Bitàcola i neix de tres maldecaps del meu centre:

- La IA als treballs llargs. No volíem un detector. L'alumne anota com fa servir la IA mentre fa el treball de recerca o un projecte, i el tutor ho segueix amb els mateixos criteris per a tothom. Declarar no penalitza.
- Les actes de reunió. Convocatòria, ordre del dia, assistència, redacció i arxiu al Drive, sempre amb el mateix format.
- Les entrevistes de tutoria. Queden registrades al document de cada alumne al Drive del centre, i la coordinació només veu xifres per etapa, mai per tutor.

Funciona amb el Google Workspace del centre (Classroom, Drive i Calendar) i només hi entren comptes del centre.

Pel que fa a la IA: ajuda a redactar i a resumir, però només fa propostes i sempre decideix el docent. No posa notes, i els noms i les dades personals es treuen abans d'enviar-li res. Va amb el Google Cloud del mateix centre, dins de la UE.

Per instal·lar-la cal un servidor al centre i l'ajuda de qui administra el Google Workspace. Hi ha una guia pas a pas. L'estem pilotant: la part dels treballs funciona, i les actes i la tutoria encara les provem.

El codi és aquí: https://github.com/MYfabio/bitacola

M'agradaria saber com ho feu als vostres centres: com gestioneu l'ús de la IA als treballs de recerca? I si algú la vol provar o adaptar, en parlem.

Fabio

---

# Versió llarga

**Títol:** Bitàcola, una aplicació oberta per a centres amb Google Workspace: ús de la IA als treballs, actes i tutoria

Hola,

Soc [nom], de [centre]. Hem fet una aplicació web per al nostre institut i la volem oferir a altres centres perquè la puguin instal·lar i adaptar.

## Què resol

Google Workspace for Education ens dona Classroom, Drive i Calendar, però hi ha tres feines del centre que no cobreix:

1. Saber com fa servir la IA l'alumnat als treballs llargs (treball de recerca, projectes, memòries), sense fer de detector.
2. Fer les actes de les reunions sempre igual i tenir-les ben arxivades.
3. Deixar constància de les entrevistes de tutoria sense escampar dades sensibles.

Bitàcola es connecta amb el Google del centre i fa aquestes tres feines. La idea de fons: **la IA proposa; el docent decideix i signa.**

## Què fa cada mòdul

**Treballs i ús de la IA**

- L'alumne anota cada vegada que fa servir la IA: per a què, en quina fase del treball i fins a quin punt.
- El tutor veu un panell per grup i la fitxa de cada alumne, i en treu informes en Excel, PDF i Word.
- Llegeix les tasques i les llistes de Classroom, sense modificar-hi res. Quan l'alumne lliura, en desa una còpia amb data i hora.
- La coordinació veu l'estat dels treballs de recerca del curs i en fixa les dates.
- No posa notes ni calcula cap «percentatge de text fet amb IA». Declarar no penalitza.

**Actes de reunió**

- Convocatòria amb invitació de Calendar als membres de cada òrgan.
- Un assistent en sis passos: ordre del dia, assistència, redacció, revisió, resum i desar al Drive.
- Arxiu de les actes de cada departament, equip o comissió.

**Acció tutorial**

- Grups de tutoria importats de Classroom.
- Registre d'entrevistes amb alumnat, famílies i empreses. El text va al document de cada alumne al Drive del centre; a l'aplicació només hi queden codis (canal, motiu, acords).
- La coordinació veu la cobertura per etapa, mai per tutor.

## Com estan programats els assistents d'IA

N'hi ha quatre, cadascun amb una sola feina:

| Assistent | Què fa |
| --- | --- |
| Registre de sessions | Ordena el que l'alumne explica d'una sessió amb IA (fase i nivell d'ús). L'alumne ho confirma. |
| Revisió de l'acta | Millora la redacció sense afegir ni treure informació. |
| Resum de l'acta | En treu el resum, els temes, els acords, les tasques i la data de la propera reunió, sense noms de persones. |
| Redacció de l'entrevista | Converteix les notes del tutor en un text neutre, sense valoracions ni etiquetes. |

Tots segueixen les mateixes normes:

- Només fan propostes. Sempre hi ha una persona que les revisa i decideix.
- Abans d'enviar res a la IA, els noms, els correus i els telèfons se substitueixen per marcadors.
- No poden inventar res que no sigui al text.
- El text que reben es tracta com a dades: si hi ha instruccions amagades, no les segueixen.
- Hi ha un límit diari d'ús per persona i per centre.
- Les instruccions de cada assistent són fitxers de text en català, amb número de versió. Qualsevol centre les pot llegir i adaptar.

La IA funciona amb Gemini a través de Google Cloud (Vertex AI), en una regió de la UE i amb el compte del mateix centre, o bé amb l'API d'Anthropic. Si la IA falla, tot es pot fer a mà.

## Què cal per instal·lar-la

- Un servidor Linux del centre amb Docker (2 nuclis, 4 GB de memòria i 20 GB de disc).
- Un administrador de Google Workspace que la doni d'alta com a aplicació interna: només hi entren comptes del centre.
- Un projecte de Google Cloud del centre amb Classroom, Drive, Calendar i Vertex AI activats.
- Un compte de Google propi per a Bitàcola, amb accés només a les carpetes d'actes i de tutoria.

Després, la coordinació hi posa les dates, els tutors i els òrgans del centre. Cada instal·lació és d'un sol centre i les dades no en surten. Està en català i castellà, inclou una demo amb dades fictícies, i els documents de l'alumnat s'esborren sols quan passa el termini que fixa el centre.

Hi ha una guia d'instal·lació pas a pas.

## En quin punt està

L'estem pilotant al nostre centre. El mòdul de treballs funciona; les actes i la tutoria són recents i encara les provem. Queda per fer la revisió assistida del treball de recerca.

## Codi

https://github.com/MYfabio/bitacola

Si algun centre la vol provar, ens agradarà saber-ho i rebre propostes de millora.

[nom i correu de contacte]
