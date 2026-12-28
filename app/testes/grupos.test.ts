import assert from "node:assert/strict"; import test from "node:test";
import { gruposDe, inteiro, mudarGrupo } from "../src/nucleo/materias.ts";

test("grupo de matérias no filtro", () => {
  const [g] = gruposDe(["Direito Civil", "Banco de Dados", "REDES DE COMPUTADORES", "Informática"]);
  assert.equal(g.nome, "Tecnologia da Informação"); assert.deepEqual(g.itens, ["Banco de Dados", "REDES DE COMPUTADORES", "Informática"]);
  assert.deepEqual(gruposDe(["Direito Civil", "Informática"]), []);
  const tudo = mudarGrupo(["Direito Civil", "informatica"], g, true);
  assert.deepEqual(tudo, ["Direito Civil", ...g.itens]); assert.ok(inteiro(tudo, g)); assert.ok(!inteiro(["Informática"], g));
  assert.deepEqual(mudarGrupo(tudo, g, false), ["Direito Civil"]);
});
