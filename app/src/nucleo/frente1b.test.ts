import test from "node:test";
import assert from "node:assert/strict";
import { chavesArtigos, citacao, comNota, notaDe, partes } from "./lei.ts";
import { aplicarModelo, corrigirSimulado, modelo, salvarModelo } from "./simulado.ts";

test("lei: chave pelo numero, registro antigo preservado e grifo na posicao", () => {
  assert.deepEqual(chavesArtigos("CF", ["Art. 5º Todos", "Art. 37-A. X", "Art. 5º Outro", "Preambulo"]), ["CF|art:5", "CF|art:37-A", "CF|art:5#2", "CF|Preambulo"]);
  assert.deepEqual(citacao("CF", "Art. 5º Todos"), { chave: "Art. 5º", busca: '"art 5º" CF' });
  assert.equal(citacao("CF", "Preambulo"), null);
  const velho = { "CF|x": { grifos: [], nota: "n" } };
  assert.equal(notaDe(velho, "CF|art:1", "CF|x")?.nota, "n");
  assert.deepEqual(Object.keys(comNota(velho, "CF|art:1", { grifos: [], nota: "m" }, "CF|x")), ["CF|art:1"]);
  assert.deepEqual(partes("ab ab", [{ t: "ab", c: "verde", i: 3 }]), [{ t: "ab " }, { t: "ab", c: "verde" }]);
});

test("simulado: modelo salvo acompanha a numeracao e o bloco tem pontuacao propria", () => {
  const r = modelo("unico", 2), l = salvarModelo([], " Meu ", aplicarModelo(r, 11), 11);
  assert.deepEqual([l[0].nome, l[0].blocos[0].de, aplicarModelo(l[0], 51).blocos[0].de], ["Meu", 1, 51]);
  const res = corrigirSimulado({ ...r, blocos: [{ ...r.blocos[0], certo: 2, erro: 1 }] }, [{ questao: 1, situacao: "acerto" }, { questao: 2, situacao: "erro" }]);
  assert.deepEqual([res.geral.pontos, res.geral.maximo], [1, 4]);
});
