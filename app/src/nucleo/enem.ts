import type { Texto } from "./tipos.ts";

/* Parte das provas do Enem entrou no acervo com as alternativas uma casa adiante: a A ficou no fim do enunciado e a letra
   da vizinha no comeco de cada pedaco. O acervo da pessoa nao muda; o conserto e feito na leitura. */
const RODAPE = /\s*(?:Transcreva a sua Reda[cç][aã]o|\d* ?(?:CI[EÊ]NCIAS|LINGUAGENS|MATEM[AÁ]TICA)[A-ZÇÃÊÁÉÍÓÚ, ]* E SUAS TECNOLOGIAS|[–•|-]*\s*\d.\s?DIA\s*[•|]|\*[A-Z0-9]{8,}\*|enem ?20\d\d)[\s\S]*$/;
const junta = (s: string) => s.split(/\s+/).filter(Boolean).join(" "), limpa = (s: string) => junta(s.replace(RODAPE, ""));

function deslocada(enunciado: string, al: string[]): boolean {
  if (al.length === 4) return true; // no Enem sao sempre cinco
  return al.filter((x, k) => new RegExp(`^${"BCDEF"[k]}(\\s|$)`).test(x)).length >= 2 || (/\nA(?:\s[^\n]*)?$/.test(enunciado) && al.some((x) => /(?<!\S)[B-E]$|^[B-E]\s/.test(x)));
}
/** Onde comeca a alternativa: no inicio da linha, depois de pontuacao ou entre espacos. Duas possiveis: nao adivinha. */
function acha(l: string, s: string): { de: number; ate: number } | null {
  for (const p of [`(?:^|\\n)${l}\\s+`, `(?<=[.;:?!”"])\\s+${l}\\s+`, `(?<=\\s)${l}\\s+`]) {
    const k = [...s.matchAll(new RegExp(p, "g"))];
    if (k.length === 1) return { de: k[0].index, ate: k[0].index + k[0][0].length };
    if (k.length > 1) return null;
  }
  return null;
}
function conserta(enunciado: string, al: string[]): [string, string[]] | null {
  const a = [...enunciado.matchAll(/(?:^|\n)A(?:\s+(?=\S)|\s*$)/g)].at(-1); if (!a) return null;
  const base = enunciado.slice(0, a.index).trimEnd(), partes: string[] = []; let resto = `${enunciado.slice(a.index + a[0].length)}\n${al.join("\n")}\n`;
  for (const l of "BCDE") {
    let m = acha(l, resto); if (m && l === "E" && !resto.slice(m.ate).trim()) m = null;
    if (!m) { // a letra E foi parar no fim, ou sumiu: o ultimo pedaco guardado e a alternativa E
      const u = al.at(-1)!, i = resto.lastIndexOf(`\n${u}`); if (l !== "E" || i < 1) return null;
      partes.push(resto.slice(0, i)); resto = u; break;
    }
    partes.push(resto.slice(0, m.de)); resto = resto.slice(m.ate);
  }
  const p = [...partes, limpa(resto).replace(/\s+E\s*$/, "")].map(limpa), t = p.map((x) => x.length).sort((x, y) => x - y);
  if (p.length !== 5 || p.some((x) => !x || (x.length > 1 && /(?<!\S)[B-E]$/.test(x))) || new Set(p).size !== 5 || base.length < 16 || t[4] > 4 * (t[3] + 15)) return null;
  return [base, p];
}
/** Questao do Enem pronta para a tela. Sem separacao segura, o texto fica inteiro no enunciado e as opcoes mostram so as letras. */
export function arrumarEnem<T extends Pick<Texto, "banca" | "ce" | "enunciado" | "alternativas">>(t: T): T {
  const al = t.alternativas; if (t.banca !== "ENEM" || t.ce || (al.length !== 4 && al.length !== 5)) return t;
  if (!deslocada(t.enunciado, al)) return al.some((x) => RODAPE.test(x) && limpa(x)) ? { ...t, alternativas: al.map((x) => limpa(x) || x) } : t;
  const r = conserta(t.enunciado, al);
  return r ? { ...t, enunciado: r[0], alternativas: r[1] } : { ...t, enunciado: `${t.enunciado}\n${al.join("\n")}`, alternativas: [] };
}
