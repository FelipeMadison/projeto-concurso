/** Marca-texto do enunciado, atalhos do modo prova e filtro dos arquivos soltos na janela. */
const ARMADILHA = /^(EXCETO|INCORRET[AO]S?|ERRAD[AO]S?|NÃO|VEDAD[AO]S?|SALVO|APENAS|SOMENTE)$/iu;
export type Pedaco = { t: string; palavra?: number; armadilha: boolean; meu: boolean };

/** Palavras viram pedacos numerados (para marcar com um clique); o texto junto e identico ao original. */
export function pedacos(texto: string, auto: boolean, meus: ReadonlySet<number>): Pedaco[] {
  let n = 0;
  return (texto.match(/\p{L}+|[^\p{L}]+/gu) ?? []).map((t) => {
    if (!/\p{L}/u.test(t)) return { t, armadilha: false, meu: false };
    const palavra = n++;
    return { t, palavra, armadilha: auto && ARMADILHA.test(t), meu: meus.has(palavra) };
  });
}
export const ATALHOS = { f: "foco", r: "riscar", m: "revisar", arrowleft: "anterior", arrowright: "proxima" } as const;
export const atalhoProva = (tecla: string) => ATALHOS[tecla.toLowerCase() as keyof typeof ATALHOS] ?? null;
export const pdfsDe = (caminhos: string[]) => caminhos.filter((c) => /\.pdf$/i.test(c));
