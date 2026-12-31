import assert from "node:assert/strict";
import { test } from "node:test";
import { AREAS, AVISO, area, comparar } from "../src/apoio/notasCorte.ts";

test("faixas válidas, com áreas pedidas e identificadores únicos", () => {
  assert.deepEqual(AREAS.map((a) => a.id), ["tribunais", "fiscal", "policial", "controle", "administrativo", "ti"]);
  for (const a of AREAS) assert.ok(a.de > 0 && a.de < a.ate && a.ate <= 100, a.id);
  assert.match(AVISO, /não é o corte oficial/);
});

test("compara abaixo, nos limites, dentro e acima", () => {
  const a = { id: "x", nome: "X", de: 60, ate: 80 };
  assert.equal(comparar(59, a).situacao, "abaixo");
  assert.match(comparar(59, a).texto, /1 ponto percentual abaixo/);
  assert.equal(comparar(60, a).situacao, "dentro");
  assert.equal(comparar(80, a).situacao, "dentro");
  assert.match(comparar(85, a).texto, /5 pontos percentuais acima/);
});

test("nota negativa vira zero e área desconhecida não existe", () => {
  assert.match(comparar(-12, AREAS[0]).texto, /^Seus 0%/);
  assert.equal(area("nenhuma"), undefined);
});
