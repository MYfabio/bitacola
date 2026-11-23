import "server-only";
import { refrescarAccessToken, teScopeCalendar } from "@/lib/auth/google";
import { marcaCompteDrive, scopesCompteDrive, tokenCompteDrive } from "@/lib/db/actes";
import type { Db } from "@/lib/db/tipus";
import { desxifrar } from "@/lib/xifrat";
import { ErrorGoogle, type Fetch } from "./api";
import { actualitzaEsdeveniment, cancelaEsdeveniment, creaEsdeveniment, type Esdeveniment } from "./calendar";
import {
  assegurarSubcarpeta, baixaFitxer, baixaFullCalcul, desaDocx, llegeixCarpeta, metadadesFitxer,
  type FitxerDesat, type InfoCarpeta, type InfoFitxer,
} from "./drive";

/**
 * Accés al Drive amb el compte propi de Bitàcola del centre (actes i
 * documents de tutoria). L'access token es
 * demana a cada ús i no es desa mai; si Google ha retirat el permís, el compte
 * queda marcat com a caducat i la coordinació l'ha de tornar a connectar.
 */
async function accessToken(db: Db, centreId: number): Promise<string> {
  const xifrat = await tokenCompteDrive(db, centreId);
  if (!xifrat) throw new ErrorGoogle("invalid_grant");
  try {
    const { access_token } = await refrescarAccessToken(desxifrar(xifrat));
    await marcaCompteDrive(db, centreId, "us");
    return access_token;
  } catch (e) {
    if (e instanceof Error && e.message === "GOOGLE_INVALID_GRANT") {
      await marcaCompteDrive(db, centreId, "caducat");
      throw new ErrorGoogle("invalid_grant");
    }
    throw e;
  }
}

export interface ClientDriveActes {
  carpeta(id: string): Promise<InfoCarpeta>;
  subcarpeta(pareId: string, nom: string): Promise<string>;
  desa(o: { carpetaId: string; nom: string; contingut: Uint8Array; fitxerId?: string | null }): Promise<FitxerDesat>;
  baixa(fitxerId: string): Promise<Uint8Array>;
}

/** Client del Drive del compte de Bitàcola. Els tests en passen un de simulat als serveis. */
export async function clientDriveActes(db: Db, centreId: number, f: Fetch = fetch): Promise<ClientDriveActes> {
  const token = await accessToken(db, centreId);
  return {
    carpeta: (id) => llegeixCarpeta(f, token, id),
    subcarpeta: (pareId, nom) => assegurarSubcarpeta(f, token, pareId, nom),
    desa: (o) => desaDocx(f, token, o),
    baixa: (id) => baixaFitxer(f, token, id),
  };
}

/** Lectura de la fulla d'usuaris del centre, amb el mateix compte de Bitàcola. */
export interface ClientFull {
  metadades(id: string): Promise<InfoFitxer>;
  baixa(id: string, mime: string): Promise<Uint8Array>;
}

export async function clientFullUsuaris(db: Db, centreId: number, f: Fetch = fetch): Promise<ClientFull> {
  const token = await accessToken(db, centreId);
  return {
    metadades: (id) => metadadesFitxer(f, token, id),
    baixa: (id, mime) => baixaFullCalcul(f, token, id, mime),
  };
}

export interface ClientCalendar {
  crea(e: Esdeveniment): Promise<{ id: string; url: string | null }>;
  actualitza(id: string, canvis: Partial<Esdeveniment>, avisa: boolean): Promise<void>;
  cancela(id: string): Promise<void>;
}

/**
 * Calendar del compte de Bitàcola, o null si el compte no està connectat o no
 * té encara el permís de Calendar (es va connectar abans que n'hi hagués).
 */
export async function clientCalendarActes(db: Db, centreId: number, f: Fetch = fetch): Promise<ClientCalendar | null> {
  if (!teScopeCalendar(await scopesCompteDrive(db, centreId))) return null;
  const token = await accessToken(db, centreId);
  return {
    crea: (e) => creaEsdeveniment(f, token, e),
    actualitza: (id, canvis, avisa) => actualitzaEsdeveniment(f, token, id, canvis, avisa),
    cancela: (id) => cancelaEsdeveniment(f, token, id),
  };
}
