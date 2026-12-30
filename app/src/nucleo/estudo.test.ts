import assert from "node:assert/strict";
import { test } from "node:test";
import { CICLO_VAZIO, decorrido, horas, lerCiclo, pular, proximas, registrar, sequencia, tempo, type Ciclo, type Registro } from "./ciclo.ts";
import { agenda } from "./cartoes.ts";
import { errosDe, LIMITE_ERROS } from "./cadernoErros.ts";
import { estadoLocal, type Armazem, type EstadoLocal } from "./estadoLocal.ts";
import type { Geral } from "./tipos.ts";
import { vencimento } from "./fsrs.ts";
import { chaveArtigo, comNota, lerNotas, partes, SUMULA } from "./lei.ts";
import { comCartao, daQuestao, importados, lerMeus, normalizar, novoId, paraSessao, rascunho, SEM_MATERIA } from "./meusCartoes.ts";
import { MAX_PAGINAS, paginasDe } from "./paginas.ts";
import { lerRevisoes, paraAgenda, REVISOES_PADRAO } from "./preferencias.ts";
import { dia } from "./revisao.ts";
import { corrigirSimulado, modelo, problema, type Corrigivel } from "./simulado.ts";
import { limitar, MAX_PIXELS } from "./tela.ts";

const em = (d: number, h = 12) => new Date(2026, 4, d, h).toISOString();

test("fsrs: determinismo, intervalos crescentes e erro encurta", () => {
  assert.equal(vencimento([], 0.9), null);
  const passos = [{ certa: true, quando: em(1) }];
  const a = vencimento(passos, 0.9)!;
  assert.equal(vencimento(passos, 0.9), a);
  assert.ok(a > dia(em(1)));
  const dois = [...passos, { certa: true, quando: a + "T12:00" }];
  const b = vencimento(dois, 0.9)!;
  const dias = (x: string, y: string) => (Date.parse(y) - Date.parse(x)) / 864e5;
  assert.ok(dias(a, b) > dias(dia(em(1)), a));
  assert.ok(vencimento([...dois, { certa: false, quando: b + "T12:00" }], 0.9)! < vencimento([...dois, { certa: true, quando: b + "T12:00" }], 0.9)!);
  // relogio atrasado nao volta no tempo
  assert.ok(vencimento([{ certa: true, quando: em(10) }, { certa: true, quando: em(1) }], 0.9)! > dia(em(10)));
});

test("fsrs: historico antigo dos cartoes e reaproveitado sem ser alterado", () => {
  const l = [{ seq: 1, criadoEm: em(1), tipo: "cartao", corpo: { id: "c1", materia: "Penal", lembrou: true } }, { seq: 2, criadoEm: em(2), tipo: "cartao", corpo: { id: "c1", materia: "Penal", lembrou: true } }];
  const copia = structuredClone(l), fixo = agenda(l).get("c1")!, novo = agenda(l, 0.9).get("c1")!;
  assert.equal(fixo.vence, dia(em(2), 3));
  assert.equal(novo.seguidos, 2);
  assert.equal(novo.vence, vencimento([{ certa: true, quando: em(1) }, { certa: true, quando: em(2) }], 0.9));
  assert.deepEqual(l, copia);
});

test("preferencias: padrao, valores fora da faixa e metodo fixo", () => {
  assert.deepEqual(lerRevisoes(null), REVISOES_PADRAO);
  assert.deepEqual(lerRevisoes("{quebrado"), REVISOES_PADRAO);
  assert.deepEqual(lerRevisoes('{"metodo":"x","retencao":2,"teto":1}'), REVISOES_PADRAO);
  assert.deepEqual(paraAgenda({ metodo: "fixo", retencao: 0.9, teto: 30, aposentarTresAcertos: false }), { teto: 30 });
  assert.deepEqual(paraAgenda(REVISOES_PADRAO), { retencao: 0.9, teto: 60 });
});

test("cartoes proprios: validacao, edicao sem duplicar e rascunho do erro", () => {
  assert.match(novoId(), /^c[0-9a-f]{10}$/);
  assert.equal(normalizar({ frente: " ", verso: "v" }), null);
  const c = normalizar({ frente: "f", verso: "v", caderno: "p", questao: 3 })!;
  assert.equal(c.materia, SEM_MATERIA);
  const l = comCartao(comCartao([], c), { ...c, id: novoId(), verso: "v2" });
  assert.equal(l.length, 1);
  assert.equal(daQuestao(l, "p", 3)!.verso, "v2");
  assert.equal(paraSessao({ ...c, nota: "n" }).verso, "v\n\nn");
  assert.deepEqual(lerMeus("nada"), []);
  assert.equal(lerMeus(JSON.stringify(l)).length, 1);
  assert.deepEqual(rascunho({ enunciado: "Qual?", alternativas: ["um", "dois"], gabarito: "B" }, 1), { frente: "Qual?", verso: "B) dois" });
  assert.deepEqual(rascunho({ gabarito: "C", ce: true }, 7), { frente: "Questão 7", verso: "Gabarito: Certo" });
  assert.deepEqual(rascunho({}, 2), { frente: "Questão 2", verso: "" });
});

test("cartoes importados nao se repetem", () => {
  const um = importados([], [{ frente: "f", verso: "v", baralho: "Default" }, { frente: "f", verso: "v", baralho: "X" }]);
  assert.equal(um.novos, 1);
  assert.equal(um.lista[0].materia, SEM_MATERIA);
  assert.equal(importados(um.lista, [{ frente: "f", verso: "v", baralho: "X" }]).novos, 0);
});

test("ciclo: rodizio por peso, bloco, pausa e horas", () => {
  const itens = [{ materia: "A", peso: 2 }, { materia: "B", peso: 1 }];
  assert.deepEqual(sequencia(itens), ["A", "B", "A"]);
  const base: Ciclo = { ...CICLO_VAZIO, itens, bloco: 50 };
  const r = (materia: string, minutos: number): Registro => ({ id: String(Math.random()), quando: em(3), materia, minutos, tipo: "teoria", origem: "manual" });
  const a = registrar(base, r("A", 30));
  assert.deepEqual([a.posicao, a.feito], [0, 30]);
  const b = registrar(a, r("A", 20));
  assert.deepEqual([b.posicao, b.feito, proximas(b, 1)[0]], [1, 0, "B"]);
  assert.equal(registrar(b, r("A", 90)).posicao, 1);
  assert.equal(registrar(b, r("B", 0)), b);
  const longo = registrar(base, r("A", 120));
  assert.deepEqual([longo.posicao, longo.feito], [2, 20]);
  assert.equal(pular(b).posicao, 2);
  assert.deepEqual(horas(b.registros), { total: 50, porMateria: [["A", 50]] });
  assert.equal(horas(b.registros, "2026-05-04").total, 0);
  assert.equal(decorrido({ materia: "A", inicio: 10, acumulado: 5, modo: "cronometro", duracao: 0, tipo: "teoria" }, 20), 15);
  assert.equal(tempo(125), "2 h 05");
  assert.equal(lerCiclo("{ruim"), CICLO_VAZIO);
  assert.equal(lerCiclo('{"itens":[{"materia":"A","peso":99}]}').itens[0].peso, 10);
});

test("simulado: peso, desconto, minimo por bloco, anulada e blocos repetidos", () => {
  const regra = { nome: "r", certo: 1, erro: 1, anulada: "ponto" as const, minimoGeral: 50, blocos: [{ nome: "Basicos", de: 1, ate: 2, peso: 1, minimo: 50 }, { nome: "Especificos", de: 3, ate: 4, peso: 3, minimo: 50 }] };
  const itens: Corrigivel[] = [{ questao: 1, situacao: "erro" }, { questao: 2, situacao: "branco" }, { questao: 3, situacao: "acerto" }, { questao: 4, situacao: "anulada" }, { questao: 5, situacao: "acerto" }];
  const x = corrigirSimulado(regra, itens);
  assert.deepEqual([x.geral.pontos, x.geral.maximo, x.fora], [5, 8, 1]);
  assert.equal(x.blocos[0].percentual, 0);
  assert.equal(x.aprovado, false);
  assert.equal(x.motivos.length, 1);
  assert.equal(problema(regra), null);
  assert.match(problema({ ...regra, blocos: [regra.blocos[0], { ...regra.blocos[1], de: 2 }] })!, /repetem/);
  for (const t of ["basicos", "certoErrado", "unico"] as const) for (const n of [1, 2, 60]) assert.equal(problema(modelo(t, n)), null);
});

test("lei seca: chave, grifos e limpeza", () => {
  assert.equal(chaveArtigo("CF", "  Art. 1º   A  "), "CF|Art. 1º A");
  assert.deepEqual(partes("abc def", [{ t: "def", c: "verde" }, { t: "zzz", c: "azul" }]), [{ t: "abc " }, { t: "def", c: "verde" }]);
  const n = comNota({}, "k", { grifos: [], nota: "x" });
  assert.deepEqual(Object.keys(n), ["k"]);
  assert.deepEqual(comNota(n, "k", { grifos: [], nota: " " }), {});
  assert.deepEqual(lerNotas("[1]"), {});
  assert.ok(SUMULA.test("SV") && SUMULA.test("STJ") && !SUMULA.test("CF"));
});

test("caderno de erros: so erros com gabarito, mais recentes primeiro", () => {
  const caderno = { id: "p", config: { alternativas: "ABCDE" } } as never;
  const l = errosDe([{ caderno, eventos: [{ tipo: "resposta", criadoEm: em(1), corpo: { questao: 1 } }, { tipo: "resposta", criadoEm: em(2), corpo: { questao: 2 } }] as never,
    itens: [{ questao: 1, situacao: "erro", marcada: "A", gabarito: "B" }, { questao: 2, situacao: "erro", marcada: "C", gabarito: "D" }, { questao: 3, situacao: "branco", marcada: null, gabarito: "A" }] }]);
  assert.deepEqual(l.map((e) => e.questao), [2, 1]);
  assert.ok(LIMITE_ERROS > 0);
});

test("pdf: area maxima do desenho, limite de paginas e cancelamento", async () => {
  assert.equal(limitar(2, 100, 100), 2);
  const e = limitar(10, 1000, 1000);
  assert.ok(e * e * 1e6 <= MAX_PIXELS + 1);
  await assert.rejects(paginasDe({ numPages: MAX_PAGINAS + 1, getPage: async () => ({}) }, {}), { name: "LimitePdf" });
  const c = new AbortController(); c.abort();
  await assert.rejects(paginasDe({ numPages: 1, getPage: async () => ({}) }, {}, undefined, c.signal), { name: "AbortError" });
});

const memoria = (inicio: Record<string, string> = {}) => { const m = new Map(Object.entries(inicio)); const a: Armazem = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; return { m, a }; };
const evento = (seq: number, chave: string, valor: unknown): Geral => ({ seq, id: `e${seq}`, criadoEm: em(seq), tipo: "estado_local", corpo: { chave, valor } });

test("estado_local: computador novo recebe o ultimo registro de cada chave", async () => {
  const { m, a } = memoria(), enviados: EstadoLocal[] = [];
  await estadoLocal(() => a, async (c) => { enviados.push(c); }).hidratar([evento(2, "ciclo", { n: 2 }), evento(1, "ciclo", { n: 1 }), evento(3, "cartoes-meus", [1]), evento(4, "outra", 1)]);
  assert.equal(m.get("ciclo"), '{"n":2}'); assert.equal(m.get("cartoes-meus"), "[1]"); assert.ok(!m.has("outra"));
  assert.deepEqual(enviados, []);
});

test("estado_local: o que so existe aqui vai para o banco, e recusa nao perde o valor", async () => {
  const { m, a } = memoria({ revisoes: '{"teto":9}' }); let recusa = true; const enviados: EstadoLocal[] = [];
  const e = estadoLocal(() => a, async (c) => { if (recusa) throw new Error("Registro inválido."); enviados.push(c); });
  await e.hidratar([]); assert.equal(enviados.length, 0); assert.ok(m.has("pendente:revisoes"));
  // o registro antigo do banco nao passa por cima do que ainda nao foi gravado
  recusa = false; await e.hidratar([evento(1, "revisoes", { teto: 1 })]);
  assert.equal(m.get("revisoes"), '{"teto":9}'); assert.deepEqual(enviados, [{ chave: "revisoes", valor: { teto: 9 } }]); assert.ok(!m.has("pendente:revisoes"));
});

test("estado_local: gravacoes seguidas mandam o valor mais novo; chave fora da lista nao vai", async () => {
  const { m, a } = memoria(), enviados: unknown[] = [];
  const e = estadoLocal(() => a, async (c) => { enviados.push(c.valor); });
  m.set("ciclo", "1"); const p = e.registrar("ciclo"); m.set("ciclo", "2"); const q = e.registrar("ciclo"); await Promise.all([p, q, e.registrar("outra")]);
  assert.deepEqual(enviados, [2]); assert.ok(!m.has("pendente:ciclo"));
});

test("estado_local: tema e letra vao e voltam como texto puro", async () => {
  const { m, a } = memoria({ tema: "escuro" }), enviados: EstadoLocal[] = [];
  const e = estadoLocal(() => a, async (c) => { enviados.push(c); });
  await e.hidratar([evento(1, "letra", "maior")]);
  assert.equal(m.get("letra"), "maior"); assert.deepEqual(enviados, [{ chave: "tema", valor: "escuro" }]);
});
