import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import ca from "../missatges/ca.json";
import es from "../missatges/es.json";

const diccionaris: Record<string, Record<string, string>> = { ca, es };

describe("idiomes", () => {
  it("català i castellà tenen exactament les mateixes claus", () => {
    expect(Object.keys(es).sort()).toEqual(Object.keys(ca).sort());
  });

  it("cap text queda buit i els paràmetres coincideixen", () => {
    for (const clau of Object.keys(ca)) {
      const params = (t: string) => (t.match(/\{\w+\}/g) ?? []).sort().join();
      expect(diccionaris.ca![clau], clau).not.toBe("");
      expect(diccionaris.es![clau], clau).not.toBe("");
      expect(params(diccionaris.es![clau]!), clau).toBe(params(diccionaris.ca![clau]!));
    }
  });

  it("porta els textos clau de l'encàrrec", () => {
    expect(ca["alumne.benvinguda.titol"]).toBe("Bitàcola fa visible com treballes amb la IA");
    expect(es["alumne.benvinguda.titol"]).toBe("Bitàcola hace visible cómo trabajas con la IA");
    expect(ca["alumne.benvinguda.declarar"]).toBe("Declarar l'ús de la IA no penalitza. El que compta és que ho expliquis.");
    expect(es["alumne.benvinguda.declarar"]).toBe("Declarar el uso de la IA no penaliza. Lo que cuenta es que lo expliques.");
    expect(ca["alumne.registre.nova"]).toBe("Nova sessió amb la IA");
    expect(es["alumne.registre.nova"]).toBe("Nueva sesión con la IA");
    expect(ca["alumne.registre.revisa"]).toBe("Revisa el resum abans de desar-lo: el signes tu.");
    expect(es["alumne.registre.revisa"]).toBe("Revisa el resumen antes de guardarlo: lo firmas tú.");
    expect(ca["alumne.lliurament.congelat"]).toBe("Hem desat una còpia del teu lliurament el {data}.");
    expect(es["alumne.lliurament.congelat"]).toBe("Hemos guardado una copia de tu entrega el {data}.");
  });
});

/**
 * Bitàcola no és un detector i no acusa. Aquestes expressions no poden
 * aparèixer a cap text de la interfície, de l'Excel ni de l'informe.
 */
const PROHIBIT = [
  /%\s*(fet|hecho|generat|generado|escrit|escrito)\s+(amb|con|per|por)\s+(la\s+)?IA/i,
  /probabilitat d'IA|probabilidad de IA/i,
  /\b(ha|han) copiat\b|\b(ha|han) copiado\b/i,
  /\bfrau\b|\bfraude\b|\bplagi\b|\bplagio\b/i,
  /\btramp(a|es|as)\b|\bsospit(a|ós|osa)\b|\bsospech(a|oso|osa)\b/i,
];

describe("to formatiu", () => {
  it("cap text d'interfície no calcula «% fet amb IA» ni acusa", () => {
    for (const [idioma, textos] of Object.entries(diccionaris)) {
      for (const [clau, text] of Object.entries(textos)) {
        for (const re of PROHIBIT) expect(text, `${idioma}:${clau}`).not.toMatch(re);
      }
    }
  });

  it("els components no porten textos escrits a mà en català o castellà", () => {
    const fitxers: string[] = [];
    const recorre = (dir: string) => {
      for (const nom of readdirSync(dir)) {
        const cami = path.join(dir, nom);
        if (statSync(cami).isDirectory()) recorre(cami);
        else if (/\.tsx$/.test(nom)) fitxers.push(cami);
      }
    };
    recorre("app");
    recorre("components");
    // Text visible entre etiquetes amb una paraula de tres lletres o més (els noms propis de marca s'accepten).
    const textJsx = />\s*([A-ZÀ-Ú][a-zà-ú]{2,}[^<>{}]*)\s*</g;
    const permesos = /^(Bitàcola|Castellano|Català)$/;
    const trobats: string[] = [];
    for (const f of fitxers) {
      const codi = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
      for (const m of codi.matchAll(textJsx)) if (!permesos.test(m[1]!.trim())) trobats.push(`${f}: ${m[1]!.trim()}`);
    }
    expect(trobats).toEqual([]);
  });
});
