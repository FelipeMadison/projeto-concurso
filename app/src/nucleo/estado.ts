import type { Config, Evento, Item, Modo, Resposta } from "./tipos.ts";
export type Situacao = "acerto" | "erro" | "branco" | "anulada";
export type Resultado = { versao: number; criadoEm: string; itens: { questao: number; situacao: Situacao; marcada: string | null; gabarito: string | null; pagina: number | null; confianca: number | null }[]; nota: number; maximo: number; contagem: Record<Situacao, number> };

/** Ultima resposta de cada questao, na ordem em que foi gravada. */
export function respostas(eventos: Evento[], limite = Infinity) {
  const r = new Map<number, Resposta>();
  for (const e of [...eventos].sort((a, b) => a.seq - b.seq)) if (e.tipo === "resposta" && e.seq <= limite) r.set(e.corpo.questao, e.corpo);
  return r;
}
export function tempos(eventos: Evento[]) {
  const t = new Map<number, number>();
  for (const e of eventos) if (e.tipo === "tempo") t.set(e.corpo.questao, (t.get(e.corpo.questao) ?? 0) + e.corpo.ms);
  return t;
}
export function corrigir(c: Config, itens: Item[], r: Map<number, Resposta>) {
  if (itens.length !== c.quantidade) throw new Error("O gabarito não tem a quantidade de questões da prova.");
  const contagem = { acerto: 0, erro: 0, branco: 0, anulada: 0 };
  const lista = itens.map((it, i) => {
    if (it.questao !== c.primeira + i) throw new Error("O gabarito está fora de ordem.");
    if (it.anulada !== (it.gabarito === null)) throw new Error(`Questão ${it.questao} sem gabarito definido.`);
    const x = r.get(it.questao), marcada = x?.letra ?? null;
    const situacao: Situacao = it.anulada ? "anulada" : marcada === null ? "branco" : marcada === it.gabarito ? "acerto" : "erro";
    contagem[situacao]++;
    return { questao: it.questao, situacao, marcada, gabarito: it.gabarito, pagina: x?.pagina ?? null, confianca: x?.confianca ?? null };
  });
  const extra = c.anuladaPontua ? contagem.anulada : 0;
  return { itens: lista, contagem, nota: contagem.acerto + extra - contagem.erro * c.descontoErro, maximo: c.quantidade - contagem.anulada + extra };
}
/** Um resultado por versao de gabarito, sempre com as respostas congeladas na conclusao. */
export function resultados(c: Config, eventos: Evento[]): Resultado[] {
  const fim = eventos.find((e) => e.tipo === "conclusao"); if (!fim) return [];
  const r = respostas(eventos, fim.corpo.limiteSeq);
  return eventos.filter((e) => e.tipo === "gabarito").map((e, i) => ({ versao: i + 1, criadoEm: e.criadoEm, ...corrigir(c, e.corpo.itens, r) }));
}

const ultimo = <T extends Evento["tipo"]>(eventos: Evento[], tipo: T) => eventos.reduce<Extract<Evento, { tipo: T }> | null>((u, e) => (e.tipo === tipo && (!u || e.seq > u.seq) ? (e as Extract<Evento, { tipo: T }>) : u), null);
/** Sem escolha gravada, a prova funciona como simulado: nada aparece antes de concluir. */
export const modoDe = (eventos: Evento[]): Modo => ultimo(eventos, "modo")?.corpo ?? { modo: "simulado", minutos: null, vista: false };
export const temChave = (eventos: Evento[]) => eventos.some((e) => e.tipo === "chave");
/** Questoes ja conferidas antes de concluir, com o que o gabarito diz delas. */
export function conferidas(eventos: Evento[]) {
  const itens = new Map(ultimo(eventos, "chave")?.corpo.itens.map((i) => [i.questao, i])), m = new Map<number, Item>();
  for (const e of eventos) if (e.tipo === "conferida") for (const q of e.corpo.questoes) { const i = itens.get(q); if (i) m.set(q, i); }
  return m;
}
/** Questoes conferidas antes de concluir, com a resposta dada e a data. */
export type Conferida = { questao: number; situacao: Situacao; marcada: string | null; gabarito: string | null; pagina: number | null; confianca: number | null; seq: number; criadoEm: string };
export function jaVistas(eventos: Evento[]): Map<number, Conferida> {
  const itens = conferidas(eventos), dadas = respostas(eventos), m = new Map<number, Conferida>();
  for (const e of eventos) if (e.tipo === "conferida") for (const q of e.corpo.questoes) {
    const it = itens.get(q), r = dadas.get(q), marcada = r?.letra ?? null; if (!it) continue;
    m.set(q, { questao: q, situacao: it.anulada ? "anulada" : !marcada ? "branco" : marcada === it.gabarito ? "acerto" : "erro", marcada, gabarito: it.gabarito, pagina: r?.pagina ?? null, confianca: r?.confianca ?? null, seq: e.seq, criadoEm: e.criadoEm });
  }
  return m;
}
/** Primeira questao de cada bloco de treinamento. */
export const TAMANHO_BLOCO = 10;
export const bloco = (c: Config, questao: number) => { const de = questao - ((questao - c.primeira) % TAMANHO_BLOCO); return Array.from({ length: Math.min(TAMANHO_BLOCO, c.primeira + c.quantidade - de) }, (_, i) => de + i); };
