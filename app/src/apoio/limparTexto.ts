import type { Texto } from "../nucleo/tipos.ts";

/* Defesa na leitura, para PDF importado pela pessoa e acervo antigo: tira residuos de extracao sem tocar no que e conteudo. */

// hifen de quebra de linha do PDF. O "¬" so sai colado depois de uma letra: solto, e a negacao da logica
const HIFEN = /(?<=\p{L})(?:\u00ad|¬)[ \t]*(?:\r?\n[ \t]*)?(?=\p{Ll})|\u00ad/gu;
// so a linha inteira de "#": no meio da frase pode ser assunto (o "####" da planilha)
const SEPARADOR = /^[ \t]*#{4,}[ \t]*(?:\r?\n|$)/gm;
const PREFIXO = /^\s*[°ºª]\s*Quest[aã]o(?![\p{L}])\s*/iu;
// parenteses, colchetes e chaves da fonte de formulas, que o PDF devolve como letras etiopes
const GLIFOS: Record<string, string> = { "\u123a": "(", "\u123b": ")", "\u123c": "{", "\u123d": "}", "\u1240": "(", "\u1241": ")", "\u1242": "[", "\u1243": "]", "\u1244": "{", "\u1245": "}" };
// controles e marcas sem largura; o "\n" e o "\t" ficam, e os operadores invisiveis de formula tambem
const INVISIVEL = /(?![\n\t\r])\p{Cc}|[\u200b\u200c\u200e\u200f\u202a-\u202e\u2060\ufeff]/gu;
// cabecalho de pagina da banca, colado ou nao. As sequencias de letras depois dele sao o OCR dos pontilhados
const CABECALHO = /[ \t]*(?:PS-EFOMM\/\s*\d{4}\s*)?Processo Seletivo\s+[A-Z]{3,}\s*\/(?:\s*\d{4}(?:\s*\S{1,3})??\s*Exame de Conhecimentos[ .]*(?:(?<=[.…][ .]*)(?:[aceimnorstux]{8,}(?:[ \t]+[aceimnorstux]{2,}\b)*|[aceimnorstux]{2,}(?:[ \t]+[aceimnorstux]{2,}\b){3,}))?)?/g;
// o que, a partir daqui, ja nao e da alternativa: pagina seguinte, texto seguinte, pontilhado lido como letras
const SOBRA = /(?:\s+\S{0,3}\/\d{1,3})?\s*(?:Processo Seletivo\s+[A-Z]{3,}\s*\/|Exame de Conhecimentos\s*[.…]{3})|\s+Text\s+[IVX]+\s+Read the (?:text|passage)\b|\s*[.…]{4,}\s*[aceimnorstux]{12,}\s*$/;
// tabela de constantes impressa no pe da prova
const CONSTANTES = /\s*(?:•\s*\d{1,3}\s*•\s*)?(?:QUÍMICA|FÍSICA|MATEMÁTICA)\s*Constantes\b/;
// simbolo que o PDF nao entregou: "\ufffd", area privada de fonte ou letra de alfabeto que nenhuma prova usa
const ILEGIVEL = /[\ufffd\ue000-\uf8ff\u0b00-\u0dff\u1200-\u137f]/;
export const temIlegivel = (l: (string | null | undefined)[]) => l.some((s) => !!s && ILEGIVEL.test(s));

const cortar = (s: string, onde: RegExp) => { const i = s.search(onde); return i > 0 ? s.slice(0, i).trimEnd() : s; };

export function limparTexto(s: string): string {
  const r = s.replace(INVISIVEL, "").replace(/[\u1200-\u137f]/g, (c) => GLIFOS[c] ?? c).replace(HIFEN, "").replace(SEPARADOR, "").trim();
  return r || s.trim(); // uma alternativa que e so "#####" continua sendo ela
}
export const limparEnunciado = (s: string) => cortar(limparTexto(s.replace(PREFIXO, "").replace(CABECALHO, "")), CONSTANTES);
export const limparAlternativa = (s: string) => cortar(cortar(limparTexto(s), SOBRA), CONSTANTES);
export const limparQuestao = <T extends Pick<Texto, "enunciado" | "apoio" | "alternativas">>(t: T): T =>
  ({ ...t, enunciado: limparEnunciado(t.enunciado), apoio: t.apoio && limparEnunciado(t.apoio), alternativas: t.alternativas.map(limparAlternativa) });
