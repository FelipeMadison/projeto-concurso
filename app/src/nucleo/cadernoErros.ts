import type { Caderno, Evento } from "./tipos.ts";

export const LIMITE_ERROS = 100;
type Item = { questao: number; situacao: string; marcada: string | null; gabarito: string | null };
export type Erro = { caderno: Caderno; questao: number; marcada: string | null; gabarito: string; ce: boolean; quando: string };

/** Erros de todas as provas, os mais recentes primeiro. Branco e anulada nao entram. */
export function errosDe(provas: { caderno: Caderno; itens: Item[]; eventos: Evento[] }[]): Erro[] {
  return provas.flatMap(({ caderno, itens, eventos }) => {
    const quando = new Map<number, string>();
    for (const e of eventos) if (e.tipo === "resposta" || e.tipo === "revisao") quando.set(e.corpo.questao, e.criadoEm);
    return itens.filter((i) => i.situacao === "erro" && i.gabarito).map((i) => ({ caderno, questao: i.questao, marcada: i.marcada, gabarito: i.gabarito!, ce: caderno.config.alternativas === "CE", quando: quando.get(i.questao) ?? caderno.criadoEm }));
  }).sort((a, b) => b.quando.localeCompare(a.quando));
}
