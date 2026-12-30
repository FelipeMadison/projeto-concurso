import type { Texto } from "../nucleo/tipos.ts";

/* Defesa na leitura, para PDF importado pela pessoa e acervo antigo: tira residuos de extracao sem tocar no que e conteudo. */

// hifen de quebra de linha do PDF. O "¬" so sai colado depois de uma letra: solto, e a negacao da logica
const HIFEN = /(?<=\p{L})(?:\u00ad|¬)[ \t]*(?:\r?\n[ \t]*)?(?=\p{Ll})|\u00ad/gu;
// so a linha inteira de "#": no meio da frase pode ser assunto (o "####" da planilha)
const SEPARADOR = /^[ \t]*#{4,}[ \t]*(?:\r?\n|$)/gm;
const PREFIXO = /^\s*[°ºª]\s*Quest[aã]o(?![\p{L}])\s*/iu;
// cabecalho de pagina ou o texto seguinte da prova, grudado no fim de uma alternativa
const SOBRA = /\s+(?:\S{0,3}\/\d{1,3}\s+)?(?:Processo Seletivo\s+[A-Z]{3,}\s*\/|Text\s+[IVX]+\s+Read the (?:text|passage)\b)/;

export function limparTexto(s: string): string {
  const r = s.replace(HIFEN, "").replace(SEPARADOR, "").trim();
  return r || s.trim(); // uma alternativa que e so "#####" continua sendo ela
}
export const limparEnunciado = (s: string) => limparTexto(s.replace(PREFIXO, ""));
export function limparAlternativa(s: string): string {
  const r = limparTexto(s), i = r.search(SOBRA);
  return i > 0 ? r.slice(0, i).trimEnd() : r;
}
export const limparQuestao = <T extends Pick<Texto, "enunciado" | "apoio" | "alternativas">>(t: T): T =>
  ({ ...t, enunciado: limparEnunciado(t.enunciado), apoio: t.apoio && limparEnunciado(t.apoio), alternativas: t.alternativas.map(limparAlternativa) });
