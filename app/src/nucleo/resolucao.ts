/** Resolucao comentada de uma questao, escrita pelo projeto (conteudo/resolucoes.json). */
export type Resolvida = { materia: string; gabarito: string; cobra: string; caminho: string[]; alternativas: { letra: string; certa: boolean; porque: string }[]; guarde: string; base: string[] };
/** Questoes do acervo que tem resolucao: numero no acervo e marca. */
export type Resolvidas = [k: number, h: string][];
export const temResolucao = (lista: Resolvidas | null | undefined, h: string | null | undefined) => !!h && !!lista?.some(([, x]) => x === h);
