// node --test mobile/logica.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEMO, exportar, lerCaderno, opcoes, placar, responder } from "./logica.js";

test("demo tem 3 questões com texto e gabarito", () => {
  const c = lerCaderno(DEMO);
  assert.equal(c.itens.length, 3);
  assert.equal(Object.values(c.questoes).filter((q) => q.gabarito && q.alternativas.length === 5).length, 3);
});

test("lê o formato do computador, só com referências, e não corrige sozinho", () => {
  const c = lerCaderno(JSON.stringify({ tipo: "caderno-fixo", id: "a", nome: "N", itens: [["sha", 1], ["sha", 1], ["sha", -2]] }));
  assert.deepEqual(c.itens, [["sha", 1]]);
  assert.equal(opcoes(c.questoes["sha 1"]).length, 5);
  assert.equal(responder(undefined, "B", "d").acerto, null);
});

test("recusa arquivo quebrado, de outro tipo ou vazio", () => {
  assert.throws(() => lerCaderno("{"), /incompleto/);
  assert.throws(() => lerCaderno("{}"), /não é um caderno/);
  assert.throws(() => lerCaderno(JSON.stringify({ tipo: "caderno-fixo", id: "a", nome: "N", itens: [] })), /não tem questões/);
});

test("placar e exportação levam só o que foi respondido", () => {
  const c = lerCaderno(DEMO), r = { "demo 1": responder(c.questoes["demo 1"], "D", "d1"), "demo 2": responder(c.questoes["demo 2"], "A", "d2") };
  assert.deepEqual(placar(c, r), { total: 3, feitas: 2, certas: 1, erradas: 1 });
  const x = JSON.parse(exportar(c, r, "agora"));
  assert.equal(x.tipo, "respostas-caderno");
  assert.deepEqual(x.respostas.map((i) => [i.numero, i.marcada, i.acerto]), [[1, "D", true], [2, "A", false]]);
});

test("cartões e lei seca: aceita o formato exportado e recusa o resto", async () => {
  const { lerCartoes, lerLei, lerSync, tipoDe } = await import("./logica.js");
  assert.equal(tipoDe(JSON.stringify({ tipo: "cartoes" })), "cartoes");
  assert.throws(() => lerCartoes(JSON.stringify({ tipo: "cartoes", cartoes: [] })));
  assert.throws(() => lerLei(JSON.stringify({ tipo: "lei-seca", sigla: "X", nome: "Y", artigos: [[1]] })));
  assert.equal(lerSync(""), null);
  assert.equal(lerSync("?sync=javascript:alert(1)&t=a"), null);
  assert.equal(lerSync("?sync=http://10.0.0.2:1"), null);
  assert.equal(lerSync("?sync=https://exemplo.com&t=a"), null);
});
