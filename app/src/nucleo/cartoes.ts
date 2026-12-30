import { vencimento, type Nota, type Passo } from "./fsrs.ts";
import { dia } from "./revisao.ts";

export type Cartao = { id: string; frente: string; verso: string };
export type CartaoDe = Cartao & { materia: string; topico: string };
export type RespostaCartao = { id: string; materia: string; lembrou: boolean };
export type Marcado = { materia: string; seguidos: number; vence: string };
/** Dias ate a proxima vez depois de 1, 2, 3... acertos seguidos. Errar volta no dia seguinte. */
export const ESPERAS = [1, 3, 7, 21, 60];
export const POR_SESSAO = 20;
/** Progresso trazido do Anki: vale ate a primeira resposta aqui e entra no historico do FSRS. */
export type Importado = { materia: string; vence: string; passos: [dia: string, nota: Nota][] };
export type Importados = Record<string, Importado>;
export function lerImportados(texto: string | null): Importados {
  try {
    const x = JSON.parse(texto ?? "{}");
    return x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x as Importados).filter(([, v]) => typeof v?.materia === "string" && typeof v.vence === "string" && Array.isArray(v.passos))) : {};
  } catch { return {}; }
}
/** Historico de um cartao, do mais antigo ao mais novo: o que veio do Anki e o que foi respondido aqui. */
export function passosDe(id: string, gerais: readonly { id?: string; seq: number; criadoEm: string; tipo: string; corpo: unknown }[], notas?: Record<string, Nota>, importados?: Importados): Passo[] {
  return [...(importados?.[id]?.passos ?? []).map(([d, n]) => ({ certa: n > 1, quando: d + "T12:00", nota: n })),
    ...gerais.filter((g) => g.tipo === "cartao" && (g.corpo as RespostaCartao).id === id).sort((a, b) => a.seq - b.seq).map((g) => ({ certa: (g.corpo as RespostaCartao).lembrou, quando: g.criadoEm, nota: notas?.[g.id ?? ""] }))];
}

/** O que cada cartao ja viu. Conta da ultima resposta: atraso nao penaliza.
 *  Com `retencao`, a data vem do FSRS sobre o historico inteiro do cartao. */
export function agenda(gerais: readonly { id?: string; seq: number; criadoEm: string; tipo: string; corpo: unknown }[], retencao?: number, notas?: Record<string, Nota>, importados: Importados = {}): Map<string, Marcado> {
  const m = new Map<string, Marcado>(), passos = new Map<string, Passo[]>();
  for (const [id, x] of Object.entries(importados)) {
    let seguidos = 0; for (const [, n] of x.passos) seguidos = n > 1 ? seguidos + 1 : 0;
    m.set(id, { materia: x.materia, seguidos, vence: x.vence });
    if (retencao) passos.set(id, x.passos.map(([d, n]) => ({ certa: n > 1, quando: d + "T12:00", nota: n })));
  }
  const respondidos = new Set<string>();
  for (const g of gerais.filter((x) => x.tipo === "cartao").sort((a, b) => a.seq - b.seq)) {
    const c = g.corpo as RespostaCartao, seguidos = c.lembrou ? (m.get(c.id)?.seguidos ?? 0) + 1 : 0;
    m.set(c.id, { materia: c.materia, seguidos, vence: dia(g.criadoEm, seguidos ? ESPERAS[Math.min(seguidos, ESPERAS.length) - 1] : 1) }); respondidos.add(c.id);
    if (retencao) { let l = passos.get(c.id); if (!l) passos.set(c.id, (l = [])); l.push({ certa: c.lembrou, quando: g.criadoEm, nota: notas?.[g.id ?? ""] }); }
  }
  // sem resposta daqui, o prazo que veio do Anki continua valendo
  for (const [id, l] of passos) if (respondidos.has(id)) m.get(id)!.vence = vencimento(l, retencao!)!;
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
