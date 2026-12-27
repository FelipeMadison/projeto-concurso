import assert from "node:assert/strict"; import test from "node:test";
import { arrumarEnem } from "../src/nucleo/enem.ts";
const q = (enunciado: string, alternativas: string[], banca = "ENEM") => ({ banca, ce: false, enunciado, alternativas }), P = "Quantos litros cabem no tanque da casa?";
const CERTAS = ["10 litros.", "20 litros.", "30 litros.", "40 litros.", "50 litros."];
test("alternativas uma casa adiante voltam para a letra certa", () => {
  for (const [e, a] of [
    [`${P}\nA 10 litros.`, ["B 20 litros.", "C 30 litros.", "D 40 litros.", "E", "50 litros."]],
    [`${P}\nA 10 litros.`, ["B 20 litros.", "C 30 litros.", "D 40 litros.", "E 50 litros."]],
    [`${P}\nA`, ["10 litros. B 20 litros.", "C 30 litros.", "D", "40 litros.", "50 litros. E"]],
  ] as [string, string[]][]) { const r = arrumarEnem(q(e, a)); assert.equal(r.enunciado, P); assert.deepEqual(r.alternativas, CERTAS); }
});
test("questao em ordem e outras bancas ficam como estao", () => {
  const boa = q(P, CERTAS); assert.equal(arrumarEnem(boa), boa);
  const outra = q(`${P}\nA 10 litros.`, ["B 20 litros.", "C 30 litros.", "D 40 litros.", "E 50 litros."], "FGV"); assert.equal(arrumarEnem(outra), outra);
});
test("sem separacao segura, nenhum texto e ligado a uma letra", () => {
  const r = arrumarEnem(q(`${P}\nfat`, ["fat fat", "fat fat", "fat fat", "fat E"])); assert.deepEqual(r.alternativas, []); assert.match(r.enunciado, /fat fat\nfat E$/);
});
test("rodape da pagina sai da alternativa", () => {
  assert.deepEqual(arrumarEnem(q(P, [...CERTAS.slice(0, 4), "50 litros. 26 CIÊNCIAS HUMANAS E SUAS TECNOLOGIAS • 1º DIA • CADERNO 9 •"])).alternativas, CERTAS);
});
