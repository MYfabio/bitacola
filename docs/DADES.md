# Dades que guarda Bitàcola (fase 1)

Cada dada personal té una finalitat i un termini. Aquesta taula s'ha de revisar amb la skill `privacitat-menors` abans del pilot.

| Dada | On | Per a què | Quant de temps |
| --- | --- | --- | --- |
| Nom i correu del centre | `usuaris` | Entrar amb el compte de Google del centre i saber de qui és cada treball | Mentre la persona és al centre |
| Identificador de Google (`sub`) | `usuaris.google_sub` | Reconèixer el compte encara que canviï el correu | Igual que l'usuari |
| Rols (alumne, docent, tutor, coordinació) | `usuaris.rols` | Decidir què pot veure cadascú | Igual que l'usuari |
| Tipus de treball i data de la tasca | `grups.tipus`, `grups.data_lliurament`, `treballs.tipus` | Fases, dates i qui ho veu (la coordinació només veu els TR) | Igual que el treball |
| Sessió oberta (només el hash) | `sessions` | Mantenir la sessió 12 hores | 12 hores; es neteja a cada recollida |
| Acceptació de la benvinguda | `acceptacions` | Constància que l'alumne sap què llegeix Bitàcola i qui ho veu | Igual que l'usuari |
| Registre d'ús de la IA (inclòs el resum enganxat) | `sessions_ia` | És el contingut del dossier de transparència | Termini del centre després de tancar el curs |
| Declaració final i signatura (nom + data) | `declaracions` | Dossier de transparència | Termini del centre |
| Nom, tipus, data i paraules dels fitxers de la tasca | `fitxers_treball`, `versions_document` | Panell del tutor (activitat i creixement) | Termini del centre |
| Còpia xifrada del text del TR i del dossier, amb empremta | `lliuraments` | Prova del que es va lliurar i quan | Termini del centre |
| Token de lectura de Google del tutor (xifrat) | `connexions_google` | Llegir Classroom i Drive en nom del tutor | Fins que desconnecta o caduca |
| Traça de cada crida d'IA (versió, model, tokens, hora, hash) | `analisis`, `quota_ia` | Traçabilitat i cupo. **Sense contingut** | Termini del centre |
| Qui consulta, exporta o signa (només identificadors) | `registre_accions` | Auditoria d'accessos sensibles | Termini del centre |
| Òrgans (departaments, equips docents…) i qui en forma part | `organs`, `membres_organ` | Saber qui convoca, redacta i veu cada acta | Mentre el centre els mantingui |
| Convocatòria: data, hora, lloc, ordre del dia i comentaris | `reunions` | Arxiu de reunions del centre | Arxiu institucional (no s'esborra amb el curs) |
| Recomptes d'assistència (mai noms) | `reunions.num_*` | Arxiu de reunions | Igual que la convocatòria |
| Resum de l'acta validat, **sense noms** (es comprova amb A0 abans de desar) | `reunions.resum` | Arxiu consultable d'acords | Igual que la convocatòria |
| Enllaç al document de l'acta al Drive | `reunions.drive_url` | Obrir l'acta completa | Igual que la convocatòria |
| Identificador de l'esdeveniment de Calendar i quan es va enviar la invitació | `reunions.calendar_event_id`, `reunions.invitacio_enviada_a` | Actualitzar o anul·lar la invitació | Igual que la convocatòria |
| Grups de tutoria i el seu alumnat (llista de Classroom) | `grups_tutoria`, `alumnes_tutoria` | Saber de quins alumnes és tutor cada docent | Termini del centre després de tancar el curs |
| Entrevistes de tutoria: data, canal, amb qui (alumne, pare, mare, empresa, altres), motius i acords marcats (codis tancats). **Cap text** | `entrevistes` | Context per al tutor (darrera entrevista, acords) i cobertura agregada per etapa | Termini del centre després de tancar el curs |
| Enllaç al document FML_02 de cada alumne | `documents_tutoria` | Obrir el document i afegir-hi les entrevistes noves | Mentre l'alumne és al centre |
| Token del compte de Drive de Bitàcola (xifrat) | `compte_drive_actes` | Desar les actes a les carpetes que el centre comparteix amb aquest compte i llegir la fulla d'usuaris | Fins que la coordinació el desconnecta |
| Identificador i nom de la fulla d'usuaris, i quan es va aplicar | `centres.full_usuaris_*` | Saber quina fulla llegir | Fins que es desenllaça |
| Equip docent del curs (grup, matèria, docent, tal com surt al quadrant) i quin grup del quadrant és cada grup de tutoria | `equips_docents`, `grups_tutoria.grup_quadrant`, `centres.quadrant_*` | Saber a qui demanar l'informe d'un alumne | Termini del centre després de tancar el curs |
| Noms del quadrant que la coordinació ha dit qui són | `alies_quadrant` | No haver-ho de tornar a dir cada curs | Fins que el docent deixa el centre |
| Peticions d'informe: alumne, tutor, data de l'entrevista i termini | `peticions_informe` | Preparar l'entrevista amb la família | Termini del centre després de tancar el curs |
| Respostes dels docents: opcions marcades (codis tancats) i una **nota curta opcional** | `respostes_informe` | Que el tutor ho vegi tot junt | La nota s'esborra en desar l'informe al Drive (o en anul·lar la petició); la resta, amb el termini del curs |

## Esborrat automàtic

Un curs «2026-2027» es considera tancat el 31 d'agost del 2027. Passats els mesos que fixa el centre (per defecte, 12), s'esborren de tots els treballs d'aquell curs: el registre de sessions, la declaració, les còpies dels lliuraments, els fitxers i versions llegits de Drive i la traça de les crides d'IA. Del treball només queda la fila mínima (alumne, tutor i curs) per a la valoració, que segueix la normativa d'avaluació. Mai s'aplica al centre de demostració. Queda constància al registre d'accions.

## Qui veu què

- L'alumne: els seus treballs (el TR i qualsevol altre que el docent hagi connectat).
- El tutor o docent: els treballs dels seus grups.
- La coordinació: només els treballs de recerca del centre. Els altres treballs d'aula (projectes, memòries, assajos) no surten a l'estat del curs, ni a l'Excel, ni es poden obrir per adreça (`lib/auth/permisos.ts`, amb tests).

## Actes de reunió

- L'acta completa (text, noms d'assistents, excusats i convidats, secretari) **no es desa a Bitàcola**: es genera el Word i va directament a la carpeta de l'òrgan al Drive del centre, amb el compte propi de Bitàcola. Qui la pot obrir ho decideixen els permisos de la carpeta.
- Mentre es redacta, el text només viu a la pestanya del navegador (`sessionStorage`) i s'esborra en publicar l'acta o en tancar la pestanya.
- Abans d'enviar el text a la IA (revisió i resum), A0 en treu els noms complets de les persones del centre que Bitàcola coneix, els correus, els telèfons i els DNI/NIE. Els noms de pila sols no es poden treure: la pantalla ho avisa.
- El resum que queda a l'arxiu no pot portar noms: el servidor el rebutja si n'hi troba.
- En convocar, si qui convoca ho marca, el compte de Bitàcola crea l'esdeveniment al seu calendari i hi convida els correus dels membres de l'òrgan (Google els envia la invitació). Els correus no es desen enlloc més: es llegeixen dels membres en aquell moment.
- Si l'acta diu la data de la propera reunió, queda al resum (només data i hora) per poder-la convocar amb un clic.
- Les actes són arxiu institucional del professorat: no entren a l'esborrat automàtic dels treballs de l'alumnat.
- Veuen les actes: els membres de cada òrgan (convocatòries i actes publicades), el cap (també les desades sense publicar) i la coordinació (totes). L'alumnat mai.

## Fulla d'usuaris

- La coordinació o l'admin enllacen una fulla de càlcul del Drive del centre amb el professorat (correu, nom, departament i rols) i, si volen, l'alumnat (correu, nom, grup). Bitàcola la llegeix amb el seu compte propi només quan algú prem «Revisa els canvis» o «Aplica els canvis»; no en guarda cap còpia.
- De cada persona, Bitàcola només desa el que ja desava: nom, correu i rols, i els membres dels departaments (òrgans de les actes). El càrrec, l'especialitat i el grup de la fulla no es desen.
- Res no s'aplica sense confirmació. Qui ja no surt al professorat deixa d'entrar (es desactiva), però no se n'esborra res; l'alumnat només s'afegeix.
- Queda registrat (només identificadors i el nombre de canvis) qui enllaça la fulla i qui l'aplica.
- L'admin gestiona usuaris i configuració però no veu els treballs; la direcció entra amb el rol de coordinació.

## Acció tutorial (FML_02)

- El que escriu el tutor (informació rellevant i acords lliures) **no es desa a Bitàcola**: va al document FML_02 de l'alumne, a la carpeta de tutoria del Drive del centre (una carpeta per alumne, que el segueix d'un curs a l'altre). Cada entrevista s'hi afegeix al final.
- Les entrevistes d'un alumne només les veu el tutor del seu grup de tutoria. La coordinació només en veu xifres per etapa, i només si l'etapa té almenys 3 grups (protecció del professorat). L'alumnat no hi entra.
- Si el tutor demana ajuda a la IA per redactar, A0 treu abans el nom de l'alumne, els noms complets del centre, correus i telèfons. Els noms dels familiars no els coneix: la pantalla demana escriure «el pare», «la mare» i no posar-hi dades de salut.
- Queda registrat (només identificadors) quan un tutor consulta el context d'un alumne i quan desa una entrevista.
- El camp «actitud familiar» de la proposta original **no s'ha implementat**: és una valoració de la família que no consta a la plantilla oficial. Cal decidir-ho amb el centre abans d'afegir-lo.

## Informes de l'equip docent (entrevistes amb la família)

- La coordinació o l'admin enllacen el quadrant del centre (quin docent fa cada matèria a cada grup). Bitàcola el llegeix amb el seu compte propi i en desa només el grup, la matèria i el docent; els noms abreujats que no reconeix els resol la coordinació una vegada.
- El tutor demana l'informe d'un alumne abans d'una entrevista. Cada docent respon amb opcions tancades (treball a classe, deures, notes i frases ja escrites) i, si vol, una nota curta (com a molt 400 caràcters). La pantalla demana no posar-hi dades de salut ni familiars.
- Els docents només veuen les peticions on se'ls demana a ells, i només les seves matèries. Les respostes només les veu el tutor del grup. La coordinació no veu cap informe individual. L'alumnat no hi entra.
- Els avisos per correu (si el compte de Bitàcola té el permís) no porten el nom de l'alumne: només el grup, les matèries i l'enllaç.
- Si el tutor ho marca (i el compte té el permís de Calendar), el termini surt a l'agenda dels docents com un recordatori de dia sencer del compte de Bitàcola, també sense el nom de l'alumne. Qui respon en surt; quan la petició es tanca, s'esborra de l'agenda de tothom. Bitàcola només en desa l'identificador (`peticions_informe.calendar_termini_id`).
- Si el tutor demana un resum a la IA, el material no porta el nom de l'alumne ni dels docents, i A0 treu igualment qualsevol nom, correu o telèfon de les notes. És una proposta: el tutor la revisa.
- En desar l'informe (un Word a la carpeta de tutoria de l'alumne, al Drive del centre), la petició es tanca i **les notes lliures s'esborren de Bitàcola**. També si s'anul·la. La resta (codis) s'esborra amb el termini del curs.
- Queda registrat (només identificadors) qui crea una petició, qui hi respon, qui la consulta i qui desa l'informe.

## El que no es guarda

- Contrasenyes (no n'hi ha de pròpies), adreces IP ni agent del navegador.
- L'access token de Google: se'n demana un de nou a cada ús i no es desa.
- Contingut dels treballs o dels resums als registres del servidor: només codis d'error i recomptes.
- Cap nom ni correu a les crides d'IA: s'anonimitza abans (correus, telèfons, DNI/NIE i noms complets de l'alumnat i el tutor del grup).

## Pendent abans del pilot

- **Programar l'esborrat automàtic.** La tasca ja existeix (`POST /api/ops/esborrat` amb `Authorization: Bearer CRON_SECRET`; `?prova=1` només compta). Falta cridar-la cada dia des d'una tasca programada quan es desplegui.
- **Baixa d'un alumne.** Encara no hi ha la funció d'anonimitzar-lo.
- **Dades del responsable** a la pàgina `/privacitat` i revisió jurídica (RGPD, LOPDGDD i Reglament europeu d'IA).
- **Segona capa de l'anonimitzador** (repàs amb el model petit): noms de pila sols i persones que no són a la llista de classe.
