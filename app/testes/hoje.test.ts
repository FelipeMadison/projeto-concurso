import test from "node:test"; import assert from "node:assert/strict";
import { bloco, conferidas, modoDe } from "../src/nucleo/estado.ts"; import { hipotese, relatos, semRelato } from "../src/nucleo/diagnostico.ts"; import { resultados } from "../src/nucleo/estado.ts"; import { constancia, guardar, planejar } from "../src/nucleo/hoje.ts"; import { geral } from "../src/nucleo/materias.ts"; import { dia } from "../src/nucleo/revisao.ts";
import type { Config, Evento, Geral, Lida } from "../src/nucleo/tipos.ts";
const em = (d: number, h = 12) => new Date(2026, 0, d, h).toISOString(), cfg = (n: number, nome = "P"): Config => ({ nome, primeira: 1, quantidade: n, alternativas: "ABCDE", descontoErro: 0, anuladaPontua: true });
const itens = (g: string) => ({ itens: [...g].map((x, i) => ({ questao: i + 1, gabarito: x === "X" ? null : x, anulada: x === "X" })) });
const lida = (id: string, n: number, l: [string, any, number][], x: Partial<Lida["caderno"]> = {}): Lida => ({ caderno: { id, sha: id, config: cfg(n, id), criadoEm: em(1), respondidas: 0, concluido: l.some((e) => e[0] === "conclusao"), temPdf: true, pagina: 1, questao: 1, ...x }, eventos: l.map(([tipo, corpo, d], i) => ({ seq: i + 1, id: id + i, criadoEm: em(d), tipo, corpo })) as Evento[] });
const resp = (r: string, d: number): [string, any, number][] => [...r].map((x, i) => ["resposta", { questao: i + 1, letra: x === "-" ? null : x, confianca: null, pagina: 1 }, d]);
const feita = (id: string, r: string, g: string, d: number, mais: [string, any, number][] = []) => lida(id, g.length, [...resp(r, d), ["gabarito", itens(g), d], ["conclusao", { limiteSeq: r.length, regra: 1 }, d], ...mais]);
const ge = (l: [string, any, number][]) => l.map(([tipo, corpo, d], i) => ({ seq: i + 1, id: "g" + i, criadoEm: em(d), tipo, corpo })) as Geral[], rot = (dias: number[], minutos = 45) => ({ objetivo: "base", nome: "", dias, minutos }), hoje = (d: number) => new Date(2026, 0, d, 15);
const ids = (p: ReturnType<typeof planejar>) => p.etapas.map((e) => e.id), soma = (p: ReturnType<typeof planejar>) => p.etapas.reduce((n, e) => n + e.minutos, 0);

test("modalidade: padrao e simulado; conferidas so com o que foi liberado; blocos de dez", () => {
  assert.equal(modoDe([]).modo, "simulado"); const p = lida("a", 12, [["modo", { modo: "treinamento", minutos: null, vista: true }, 1], ["chave", { total: 12, itens: [{ questao: 1, gabarito: "A", anulada: false }] }, 1], ["conferida", { questoes: [1, 2] }, 1]]);
  assert.equal(modoDe(p.eventos).modo, "treinamento"); assert.deepEqual([...conferidas(p.eventos).keys()], [1]); assert.deepEqual(bloco(cfg(12), 12), [11, 12]); assert.equal(bloco({ ...cfg(25), primeira: 41 }, 50).length, 10); assert.equal(bloco({ ...cfg(25), primeira: 41 }, 50)[0], 41);
});
test("prova ja vista conta so como repetida", () => { const v = feita("a", "AAAAAAAA", "AAAAAAAA", 1, []); v.eventos.unshift({ seq: 0, id: "m", criadoEm: em(1), tipo: "modo", corpo: { modo: "simulado", minutos: null, vista: true } }); const [m] = geral([{ sha: "a", config: v.caderno.config, eventos: v.eventos }]); assert.deepEqual([m.total, m.repetidas, m.margem], [0, 8, null]); });
test("diagnostico: hipotese nunca culpa; relato vale so para a mesma letra certa", () => {
  const i = (situacao: any, confianca: any) => ({ questao: 1, situacao, confianca, marcada: "A", gabarito: "B", pagina: 1 }); assert.equal(hipotese(i("acerto", 1)), null); assert.equal(hipotese(i("erro", null)), null); for (const x of [1, 2, 3]) assert.match(hipotese(i("erro", x))!, /^Possível/);
  const rel = (causa: any, certa = "B") => ["relato", { questao: 1, causa, texto: null, certa }, 2] as [string, any, number], p = feita("a", "AC", "BC", 1, [rel("esqueci")]), r = resultados(p.caderno.config, p.eventos)[0]; assert.equal(relatos(p.eventos, r).get(1)?.causa, "esqueci"); assert.equal(semRelato(p.eventos, r), 0);
  const q = feita("a", "AC", "BC", 1, [rel("esqueci"), rel(null)]); assert.equal(semRelato(q.eventos, r), 1); const s = feita("a", "AC", "BC", 1, [rel("tempo", "D")]); assert.equal(semRelato(s.eventos, r), 1);
});
test("hoje: sem provas, sugere adicionar; com prova aberta, continuar da primeira sem resposta", () => {
  assert.deepEqual(ids(planejar([], [], hoje(5))), ["adicionar"]); const p = planejar([lida("a", 5, resp("AB", 1))], [], hoje(5)); assert.equal(p.etapas[0].titulo, "Continuar a"); assert.equal(p.etapas[0].questao, 3); assert.equal(p.minutos, 45); assert.equal(soma(p), 45);
  assert.deepEqual(ids(planejar([lida("a", 5, resp("AB", 1), { temPdf: false })], [], hoje(5))), ["adicionar"]);
});
test("hoje: revisao vencida vem primeiro, sem passar do tempo nem mostrar divida", () => {
  const p = feita("a", "-".repeat(30), "A".repeat(30), 1), x = planejar([p, lida("b", 5, resp("A", 1))], ge([["rotina", rot([1], 10), 1]]), hoje(20)); assert.deepEqual(ids(x), ["revisao"]); assert.equal(x.etapas[0].titulo, "Rever 10 questões"); assert.ok(soma(x) <= 10);
  for (const m of [10, 15, 25, 45, 60, 120]) { const y = planejar([p, lida("b", 5, resp("A", 1))], ge([["rotina", rot([1], m), 1]]), hoje(20)); assert.ok(Math.abs(soma(y) - m) <= 5, `${m}: ${soma(y)}`); assert.equal(ids(y)[0], "revisao"); }
});
test("hoje: materia fraca so com oito questoes; treina onde ha questao aberta dela", () => {
  const mat = (nome: string, a: number, b: number): [string, any, number] => ["materias", { faixas: [{ nome, de: a, ate: b }] }, 1], p = feita("a", "BBBBBBBB", "AAAAAAAA", 1, [mat("Lei", 1, 8)]), b = lida("b", 10, [...resp("A", 1), mat("LEI", 5, 6)]);
  const x = planejar([p, b], ge([["rotina", rot([1]), 1]]), hoje(2)); assert.deepEqual(ids(x), ["erros:a", "teoria:lei", "prova:b"]); assert.equal(x.etapas[2].questao, 5); assert.match(x.etapas[2].titulo, /Treinar Lei/); assert.ok(x.etapas.every((e) => e.motivo));
  const curta = feita("a", "BBBBBBB", "AAAAAAA", 1, [mat("Lei", 1, 7)]); assert.ok(!ids(planejar([curta, b], [], hoje(2))).some((i) => i.startsWith("teoria")));
});
test("hoje: simulado e opcional, pode adiar e recusar", () => {
  const p = [feita("a", "A", "A", 1), lida("b", 5, [])]; assert.ok(!ids(planejar(p, [], hoje(10))).includes("simulado:b")); assert.ok(!ids(planejar(p, [], hoje(10))).includes("prova:b"), "simulado fechado nunca vira treino"); assert.ok(ids(planejar(p, [], hoje(15))).includes("simulado:b")); assert.match(planejar(p, [], hoje(15)).etapas.at(-1)!.motivo, /opcional/);
  const g = ge([["avaliacao", { caderno: "b", acao: "adiar", ate: "2026-01-18" }, 15]]); assert.deepEqual(ids(planejar(p, g, hoje(17))), ["adicionar"]); // recusado nao volta como treino
  const treino = lida("b", 5, [["modo", { modo: "treinamento", minutos: null, vista: false }, 1]]); assert.deepEqual(ids(planejar([p[0], treino], g, hoje(17))), ["prova:b"]);
  const rev = [feita("a", "-", "A", 1), p[1]], parte = planejar(rev, ge([["feita", { dia: "2026-01-15", etapa: "revisao", feita: true, titulo: "Rever", minutos: 5 }, 15]]), hoje(15)); assert.ok(ids(parte).includes("simulado:b")); // concluir uma etapa nao tira o simulado
  assert.ok(ids(planejar(p, g, hoje(18))).includes("simulado:b")); assert.ok(!ids(planejar(p, ge([["rotina", rot([1], 25), 1]]), hoje(15))).includes("simulado:b"));
});
test("hoje: ajustes valem so no dia; feita permanece e nao passa para outra etapa", () => {
  const p = [feita("a", "-B", "AB", 1), lida("b", 5, resp("A", 1))], base = planejar(p, [], hoje(5)); assert.deepEqual(ids(base), ["revisao", "erros:a", "prova:b"]);
  const [r, e, q] = base.etapas, g = ge([["plano", guardar(base, [{ ...q, minutos: 20 }, r], [e]), 5]]), x = planejar(p, g, hoje(5)); assert.deepEqual(ids(x), ["prova:b", "revisao"]); assert.equal(x.etapas[0].minutos, 20); assert.deepEqual(x.puladas.map((y) => y.id), ["erros:a"]); assert.deepEqual(ids(planejar(p, g, hoje(6))), ids(base));
  const f = ge([["feita", { dia: "2026-01-05", etapa: "prova:b", feita: true, titulo: "Continuar b", minutos: 45 }, 5]]), y = planejar(p, f, hoje(5)); assert.deepEqual(y.etapas.map((z) => [z.id, z.feita]), [["prova:b", true]]); const mais = planejar(p, [...f, ...ge([["plano", { dia: "2026-01-05", minutos: 60, etapas: [], puladas: [] }, 5]])], hoje(5)); assert.ok(mais.etapas.length > 1 && mais.etapas[0].feita && !mais.etapas.slice(1).some((z) => z.id === "prova:b"));
});
test("constancia: folga e hoje sem estudo nao contam; rotina nova vale dali em diante", () => {
  assert.equal(constancia([], [], hoje(5)), null); const todos = [0, 1, 2, 3, 4, 5, 6], p = lida("b", 5, [...resp("A", 5), ...resp("B", 7)]); assert.deepEqual(constancia([p], ge([["rotina", rot(todos), 4]]), hoje(8)), { cumpridos: 2, planejados: 4 });
  const marca = (feita: boolean): [string, any, number] => ["feita", { dia: "2026-01-06", etapa: "revisao", feita, titulo: "x", minutos: 5 }, 6]; assert.equal(constancia([p], ge([["rotina", rot(todos), 4], marca(true)]), hoje(8))!.cumpridos, 3); assert.equal(constancia([p], ge([["rotina", rot(todos), 4], marca(true), marca(false)]), hoje(8))!.cumpridos, 2);
  const seg = [new Date(2026, 0, 5).getDay()]; assert.deepEqual(constancia([p], ge([["rotina", rot(seg), 4]]), hoje(8)), { cumpridos: 1, planejados: 1 }); assert.deepEqual(constancia([p], ge([["rotina", rot(todos), 4], ["rotina", rot(seg), 6]]), hoje(8)), { cumpridos: 1, planejados: 2 }); assert.equal(constancia([p], ge([["rotina", rot([]), 4]]), hoje(8)), null); assert.equal(dia(hoje(5)), "2026-01-05");
});
