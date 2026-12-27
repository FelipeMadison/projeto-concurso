import test from "node:test"; import assert from "node:assert/strict";
import { planejar } from "../src/nucleo/hoje.ts";
import { agenda, levantar } from "../src/nucleo/revisao.ts";
import { resultados } from "../src/nucleo/estado.ts";
import type { Config, Evento, Geral, Lida } from "../src/nucleo/tipos.ts";

const em = (d: number) => new Date(2026, 0, d, 12).toISOString(), hoje = new Date(2026, 0, 20, 15), H = "2026-01-20";
const cfg = (n: number): Config => ({ nome: "P", primeira: 1, quantidade: n, alternativas: "ABCDE", descontoErro: 0, anuladaPontua: true });
const ev = (l: [string, any, number][], id: string) => l.map(([tipo, corpo, d], i) => ({ seq: i + 1, id: id + i, criadoEm: em(d), tipo, corpo })) as Evento[];
/** Prova concluida no dia 1: letras marcadas, certeza de cada uma, gabarito. */
function prova(id: string, r: string, conf: (number | null)[], g: string, mais: [string, any, number][] = [], iguais?: string[]): Lida {
  const l: [string, any, number][] = [...[...r].map((x, i) => ["resposta", { questao: i + 1, letra: x === "-" ? null : x, confianca: conf[i] ?? null, pagina: 1 }, 1] as [string, any, number]), ["gabarito", { itens: [...g].map((x, i) => ({ questao: i + 1, gabarito: x, anulada: false })) }, 1], ["conclusao", { limiteSeq: r.length, regra: 1 }, 1], ...mais];
  return { caderno: { id, sha: id, config: cfg(g.length), criadoEm: em(1), respondidas: 0, concluido: true, temPdf: true, pagina: 1, questao: 1 }, eventos: ev(l, id), iguais: iguais && new Map(iguais.map((k, i) => [i + 1, k])) };
}
const op = (...v: boolean[]) => v.map((inseguros, i) => ({ seq: i + 1, id: "g" + i, criadoEm: em(2 + i), tipo: "revisao_opcoes", corpo: { inseguros } })) as unknown as Geral[];
const titulo = (p: Lida[], g: Geral[] = []) => planejar(p, g, hoje).etapas.find((e) => e.tipo === "revisao")?.titulo;
const questoes = (p: Lida[], g: Geral[] = []) => levantar(p, g, H).hoje.map((x) => x.questao);
const tentativa = (letra: string, d: number): [string, any, number] => ["revisao", { questao: 1, letra, pagina: 1 }, d];

test("plano e tela contam uma vez a questao que esta em duas provas", () => {
  const iguais = ["x", "y", "z"], p = [prova("a", "---", [], "AAA", [], iguais), prova("b", "---", [], "AAA", [], iguais)];
  assert.equal(titulo(p), "Rever 3 questões"); assert.equal(levantar(p, [], H).hoje.length, 3);
});

test("inseguros: desligado por padrao; ligado inclui chute e duvida, sem certeza nem sem marca", () => {
  const p = [prova("a", "AAAAB", [1, 2, 3, null, 3], "AAAAA")], antes = resultados(p[0].caderno.config, p[0].eventos);
  assert.deepEqual(questoes(p), [5]); assert.deepEqual(questoes(p, op(false)), [5]); assert.deepEqual(questoes(p, op(true, false)), [5]);
  assert.deepEqual(questoes(p, op(true)), [1, 2, 5]); assert.equal(titulo(p, op(true)), "Rever 3 questões"); assert.equal(titulo(p), "Rever 1 questão");
  assert.deepEqual(agenda(p[0].caderno.config, p[0].eventos), agenda(p[0].caderno.config, p[0].eventos, false));
  assert.deepEqual(resultados(p[0].caderno.config, p[0].eventos), antes);
});

test("inseguros: mesmos prazos 2, 7 e 21 dias e sai apos tres acertos seguidos", () => {
  const com = (mais: [string, any, number][]) => { const p = prova("a", "A", [1], "A", mais); return agenda(p.caderno.config, p.eventos, true)[0].vence; };
  assert.equal(com([]), "2026-01-03"); assert.equal(com([tentativa("A", 3)]), "2026-01-10"); assert.equal(com([tentativa("A", 3), tentativa("A", 10)]), "2026-01-31");
  assert.equal(com([tentativa("A", 3), tentativa("A", 10), tentativa("A", 31)]), null); assert.equal(com([tentativa("A", 3), tentativa("B", 10)]), "2026-01-12");
});

test("inseguros: o motivo do plano so muda com a opcao ligada", () => {
  const p = [prova("a", "-", [], "A")], motivo = (g: Geral[]) => planejar(p, g, hoje).etapas[0].motivo;
  assert.equal(motivo([]), "Você errou ou deixou em branco, e o prazo para tentar de novo chegou."); assert.match(motivo(op(true)), /chute ou dúvida/);
});
