import { vencimento, type Passo } from "./fsrs.ts";
import { dia } from "./revisao.ts";

export type Cartao = { id: string; frente: string; verso: string };
export type CartaoDe = Cartao & { materia: string; topico: string };
export type RespostaCartao = { id: string; materia: string; lembrou: boolean };
export type Marcado = { materia: string; seguidos: number; vence: string };
/** Dias ate a proxima vez depois de 1, 2, 3... acertos seguidos. Errar volta no dia seguinte. */
export const ESPERAS = [1, 3, 7, 21, 60];
export const POR_SESSAO = 20;

/** O que cada cartao ja viu. Conta da ultima resposta: atraso nao penaliza.
 *  Com `retencao`, a data vem do FSRS sobre o historico inteiro do cartao. */
export function agenda(gerais: readonly { seq: number; criadoEm: string; tipo: string; corpo: unknown }[], retencao?: number): Map<string, Marcado> {
  const m = new Map<string, Marcado>(), passos = new Map<string, Passo[]>();
  for (const g of gerais.filter((x) => x.tipo === "cartao").sort((a, b) => a.seq - b.seq)) {
    const c = g.corpo as RespostaCartao, seguidos = c.lembrou ? (m.get(c.id)?.seguidos ?? 0) + 1 : 0;
    m.set(c.id, { materia: c.materia, seguidos, vence: dia(g.criadoEm, seguidos ? ESPERAS[Math.min(seguidos, ESPERAS.length) - 1] : 1) });
    if (retencao) { let l = passos.get(c.id); if (!l) passos.set(c.id, (l = [])); l.push({ certa: c.lembrou, quando: g.criadoEm }); }
  }
  for (const [id, l] of passos) m.get(id)!.vence = vencimento(l, retencao!)!;
  return m;
}
/** Materias com algum cartao vencido: so essas fichas precisam ser abertas. */
export const materiasVencidas = (a: Map<string, Marcado>, hoje: string) => [...new Set([...a.values()].filter((x) => x.vence <= hoje).map((x) => x.materia))].sort();

/** Cartoes de uma ficha, ou so de um assunto. */
export const cartoesDe = (f: { materia: string; topicos: { nome: string; cartoes?: Cartao[] }[] }, topico?: string): CartaoDe[] =>
  f.topicos.filter((t) => !topico || t.nome === topico).flatMap((t) => (t.cartoes ?? []).filter((c) => c.id && c.frente && c.verso).map((c) => ({ ...c, materia: f.materia, topico: t.nome })));

/** Vencidos primeiro, do mais antigo; com `novos`, completa com os nunca vistos. O que nao esta nos cartoes dados (saiu do conteudo) fica de fora. */
export function sessao(cartoes: CartaoDe[], a: Map<string, Marcado>, hoje: string, novos: boolean, max = POR_SESSAO): CartaoDe[] {
  const vencidos = cartoes.filter((c) => (a.get(c.id)?.vence ?? "9") <= hoje).sort((x, y) => a.get(x.id)!.vence.localeCompare(a.get(y.id)!.vence));
  return [...vencidos, ...(novos ? cartoes.filter((c) => !a.has(c.id)) : [])].slice(0, max);
}
