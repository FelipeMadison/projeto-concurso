/** Cartoes criados por quem estuda (ou importados do Anki), guardados neste computador. */
import type { CartaoAnki, EstadoAnki } from "./anki.ts";
import { type Importados, passosDe } from "./cartoes.ts";
import type { Nota } from "./fsrs.ts";
import { dia } from "./revisao.ts";
export type MeuCartao = { id: string; materia: string; topico: string; frente: string; verso: string; nota: string; caderno?: string; questao?: number };
export const SEM_MATERIA = "Sem matéria", MAX_MEUS = 20000;

/** O mesmo formato de id das fichas ("c" + 10 hex): o backend so aceita esse. */
export function novoId(semente = crypto.getRandomValues(new Uint8Array(5))): string {
  return "c" + [...semente].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const texto = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export function normalizar(c: Partial<MeuCartao>): MeuCartao | null {
  const frente = texto(c.frente, 4000), verso = texto(c.verso, 4000);
  if (!frente || !verso) return null;
  return { id: c.id && /^c[0-9a-f]{10}$/.test(c.id) ? c.id : novoId(), materia: texto(c.materia, 120) || SEM_MATERIA, topico: texto(c.topico, 120), frente, verso, nota: texto(c.nota, 4000),
    ...(typeof c.caderno === "string" && typeof c.questao === "number" && { caderno: c.caderno, questao: c.questao }) };
}
export function lerMeus(guardado: string | null): MeuCartao[] {
  try { const l = JSON.parse(guardado ?? "[]"); return Array.isArray(l) ? l.map((x) => normalizar(x ?? {})).filter((x): x is MeuCartao => !!x) : []; }
  catch { return []; }
}
export const daQuestao = (l: MeuCartao[], caderno: string, questao: number) => l.find((c) => c.caderno === caderno && c.questao === questao);
/** Grava por id (ou pela mesma questao): editar nao duplica. */
export function comCartao(l: MeuCartao[], c: MeuCartao): MeuCartao[] {
  const i = l.findIndex((x) => x.id === c.id || (c.caderno !== undefined && x.caderno === c.caderno && x.questao === c.questao));
  return i < 0 ? [...l, c] : l.map((x, j) => (j === i ? { ...c, id: x.id } : x));
}
/** Para a sessao: a anotacao pessoal aparece junto da resposta. */
export const paraSessao = (c: MeuCartao) => ({ id: c.id, frente: c.frente, verso: c.nota ? `${c.verso}\n\n${c.nota}` : c.verso, materia: c.materia, topico: c.topico });

type DaQuestao = { enunciado?: string; alternativas?: string[]; gabarito?: string | null; ce?: boolean };
const curto = (s: string, max: number) => { const x = s.replace(/\s+/g, " ").trim(); return x.length <= max ? x : x.slice(0, max).replace(/\s\S*$/, "") + "…"; };
/** Rascunho do cartao de uma questao errada: enunciado curto na frente, gabarito (com o texto da alternativa) no verso. */
export function rascunho(q: DaQuestao, numero: number): { frente: string; verso: string } {
  const g = q.gabarito ?? "", i = g.length === 1 ? "ABCDE".indexOf(g) : -1, alt = q.ce || i < 0 ? undefined : q.alternativas?.[i], nome = g === "C" && !alt ? "Certo" : g === "E" && !alt ? "Errado" : g;
  return { frente: q.enunciado ? curto(q.enunciado, 280) : `Questão ${numero}`, verso: alt ? `${g}) ${curto(alt, 400)}` : nome ? `Gabarito: ${nome}` : "" };
}

/** Junta os importados sem repetir frente e verso ja existentes. */
export function importados(l: MeuCartao[], novos: CartaoAnki[]): { lista: MeuCartao[]; novos: number; progresso: Importados } {
  const chave = (f: string, v: string) => `${f}\n${v}`, ja = new Set(l.flatMap((c) => [chave(c.frente, c.verso), chave(c.frente, paraSessao(c).verso)])), lista = [...l], progresso: Importados = {};
  for (const n of novos) {
    const c = normalizar({ frente: n.frente, verso: n.verso, materia: n.baralho === "Default" ? "" : n.baralho, topico: n.tags?.find((x) => x.includes("::"))?.split("::").at(-1) });
    if (c && !ja.has(chave(c.frente, c.verso))) { ja.add(chave(c.frente, c.verso)); lista.push(c); const e = n.estado; if (e) progresso[c.id] = { materia: c.materia, vence: e.due, passos: (e.revisoes.length ? e.revisoes.map((r): [string, 1 | 2 | 3 | 4] => [r.quando.slice(0, 10), r.nota]) : [[dia(e.due + "T12:00", -e.ivl), 3] as [string, 3]]) }; }
  }
  return { lista, novos: lista.length - l.length, progresso };
}
/** Estado de revisao de um cartao para o Anki; sem nenhuma resposta, nao ha estado. */
export function estadoDe(id: string, gerais: Parameters<typeof passosDe>[1], vence: string | undefined, notas?: Record<string, Nota>, progresso?: Importados): EstadoAnki | undefined {
  const passos = passosDe(id, gerais, notas, progresso);
  if (!passos.length || !vence) return undefined;
  const dias = (a: string, b: string) => Math.max(1, Math.round((Date.parse(b) - Date.parse(a)) / 86400000));
  const revisoes = passos.map((p, i) => ({ quando: new Date(p.quando).toISOString(), nota: (p.certa ? p.nota ?? 3 : 1) as Nota, ivl: dias(dia(p.quando), i + 1 < passos.length ? dia(passos[i + 1].quando) : vence) }));
  return { ivl: revisoes[revisoes.length - 1].ivl, due: vence, reps: passos.length, lapses: revisoes.filter((r) => r.nota === 1).length, revisoes };
}
