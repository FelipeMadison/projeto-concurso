import assert from "node:assert/strict";
import { test } from "node:test";
import { agenda, cartoesDe, materiasVencidas, sessao, POR_SESSAO } from "../src/nucleo/cartoes.ts";
import { dia } from "../src/nucleo/revisao.ts";

let s = 0;
// horario local: a virada de dia e a do computador, em qualquer fuso
const em = (d: number, h = 12) => new Date(2026, 4, d, h).toISOString();
const r = (id: string, lembrou: boolean, criadoEm: string, materia = "Penal") => ({ seq: ++s, criadoEm, tipo: "cartao", corpo: { id, materia, lembrou } });
const ficha = { materia: "Penal", topicos: [{ nome: "A", cartoes: [{ id: "c1", frente: "f1", verso: "v1" }, { id: "c2", frente: "f2", verso: "v2" }] }, { nome: "B", cartoes: [{ id: "c3", frente: "f3", verso: "v3" }] }, { nome: "antigo" }] };

test("acertos seguidos esperam 1, 3, 7, 21 e 60 dias, contados da ultima resposta", () => {
  const l = []; const venceu: string[] = []; let d = 1;
  for (const espera of [1, 3, 7, 21, 60, 60]) { l.push(r("c1", true, em(d))); assert.equal(agenda(l).get("c1")!.vence, dia(em(d), espera)); venceu.push(agenda(l).get("c1")!.vence); d += espera + 10; }
  assert.equal(new Set(venceu).size, 6);
});
test("erro volta em 1 dia e recomeca a sequencia", () => {
  const l = [r("c1", true, em(1)), r("c1", true, em(2)), r("c1", false, em(5))];
  assert.deepEqual(agenda(l).get("c1"), { materia: "Penal", seguidos: 0, vence: "2026-05-06" });
  assert.equal(agenda([...l, r("c1", true, em(6))]).get("c1")!.vence, "2026-05-07");
  assert.equal(agenda([...l].reverse()).get("c1")!.seguidos, 0);
});
test("virada de dia no fuso local", () => {
  const a = agenda([r("c1", false, em(10, 23))]), todos = cartoesDe(ficha);
  assert.equal(a.get("c1")!.vence, "2026-05-11");
  assert.deepEqual(sessao(todos, a, dia(em(10, 23)), false), []);
  assert.deepEqual(sessao(todos, a, dia(em(11, 0)), false).map((c) => c.id), ["c1"]);
  assert.deepEqual(materiasVencidas(a, "2026-05-11"), ["Penal"]);
});
test("cartao que saiu do conteudo e ignorado; outros tipos de evento tambem", () => {
  const a = agenda([r("sumiu", false, em(1)), r("x", false, em(1), "Materia que saiu"), { seq: 99, criadoEm: em(1), tipo: "topico", corpo: {} }]);
  assert.equal(a.size, 2);
  assert.deepEqual(sessao(cartoesDe(ficha), a, "2026-06-01", false), []);
});
test("vencidos primeiro, novos so quando pedidos, ate 20", () => {
  const todos = cartoesDe(ficha), a = agenda([r("c3", false, em(1)), r("c2", true, em(1)), r("c2", true, em(2))]);
  assert.deepEqual(sessao(todos, a, "2026-05-03", true).map((c) => c.id), ["c3", "c1"]);
  assert.deepEqual(cartoesDe(ficha, "B").map((c) => [c.id, c.topico]), [["c3", "B"]]);
  const muitos = Array.from({ length: 30 }, (_, i) => ({ id: `n${i}`, frente: "f", verso: "v", materia: "Penal", topico: "A" }));
  assert.equal(sessao(muitos, new Map(), "2026-05-01", true).length, POR_SESSAO);
});
