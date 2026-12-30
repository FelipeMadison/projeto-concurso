import { test } from "node:test";
import assert from "node:assert/strict";
import { limparAlternativa, limparEnunciado, limparQuestao, limparTexto } from "../src/apoio/limparTexto.ts";
import { ouVazio } from "../src/apoio/falhas.ts";

test("tira o prefixo residual de número da questão", () => {
  assert.equal(limparEnunciado("º Questão\nIn the text"), "In the text");
  assert.equal(limparEnunciado("° QUESTAO  Assinale"), "Assinale");
  assert.equal(limparEnunciado("A 1ª Questão do edital"), "A 1ª Questão do edital");
  assert.equal(limparEnunciado("ª Questões anteriores"), "ª Questões anteriores");
});

test("junta a palavra partida pelo PDF e preserva a negação lógica", () => {
  assert.equal(limparTexto("adminis¬\ntração e servi\u00addor"), "administração e servidor");
  assert.equal(limparTexto("Se ¬p, então (¬q ∧ ¬ r)"), "Se ¬p, então (¬q ∧ ¬ r)");
});

test("tira só a linha de separador", () => {
  assert.equal(limparTexto("antes\n#####\ndepois"), "antes\ndepois");
  assert.equal(limparTexto("A célula exibirá ##### na tela"), "A célula exibirá ##### na tela");
  assert.equal(limparTexto("#####"), "#####");
});

test("corta a página seguinte grudada na alternativa", () => {
  assert.equal(limparAlternativa("contingent. s/14 Processo Seletivo EFOMM/ 2027 bs Exame de Conhecimentos Text IV Read the text below"), "contingent.");
  assert.equal(limparAlternativa("foreseen. Text IV Read the text below and choose"), "foreseen.");
  const normal = "o processo seletivo simplificado dispensa concurso.";
  assert.equal(limparAlternativa(normal), normal);
});

test("limpa a questão inteira sem mexer nos outros campos", () => {
  const q = limparQuestao({ enunciado: "º Questão X", apoio: null, alternativas: ["a¬\nb"], banca: "Y" });
  assert.deepEqual(q, { enunciado: "X", apoio: null, alternativas: ["ab"], banca: "Y" });
});

test("uma leitura que falha não derruba as outras", async () => {
  const falhas: string[] = [];
  const r = await Promise.all([ouVazio("acervo", Promise.reject("corrompido"), null, falhas), ouVazio("provas", Promise.resolve([1]), [], falhas)]);
  assert.deepEqual(r, [null, [1]]);
  assert.deepEqual(falhas, ["acervo (corrompido)"]);
});
