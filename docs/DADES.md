# Dades que guarda Bitàcola (fase 1)

Cada dada personal té una finalitat i un termini. Aquesta taula s'ha de revisar amb la skill `privacitat-menors` abans del pilot.

| Dada | On | Per a què | Quant de temps |
| --- | --- | --- | --- |
| Nom i correu del centre | `usuaris` | Entrar amb el compte de Google del centre i saber de qui és cada treball | Mentre la persona és al centre |
| Identificador de Google (`sub`) | `usuaris.google_sub` | Reconèixer el compte encara que canviï el correu | Igual que l'usuari |
| Rols (alumne, tutor, coordinació) | `usuaris.rols` | Decidir què pot veure cadascú | Igual que l'usuari |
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

## Esborrat automàtic

Un curs «2026-2027» es considera tancat el 31 d'agost del 2027. Passats els mesos que fixa el centre (per defecte, 12), s'esborren de tots els treballs d'aquell curs: el registre de sessions, la declaració, les còpies dels lliuraments, els fitxers i versions llegits de Drive i la traça de les crides d'IA. Del treball només queda la fila mínima (alumne, tutor i curs) per a la valoració, que segueix la normativa d'avaluació. Mai s'aplica al centre de demostració. Queda constància al registre d'accions.

## Qui veu què

- L'alumne: els seus treballs (el TR i qualsevol altre que el docent hagi connectat).
- El tutor o docent: els treballs dels seus grups.
- La coordinació: només els treballs de recerca del centre. Els altres treballs d'aula (projectes, memòries, assajos) no surten a l'estat del curs, ni a l'Excel, ni es poden obrir per adreça (`lib/auth/permisos.ts`, amb tests).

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
