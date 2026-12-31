import { test } from "node:test";
import assert from "node:assert/strict";
import { limparAlternativa, limparEnunciado, limparQuestao, limparTexto, temIlegivel } from "../src/apoio/limparTexto.ts";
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

test("corta cabeçalho de banca colado sem espaço na alternativa", () => {
  assert.equal(limparAlternativa("(1) un- / (2) dis- / (3) un- /(4) unProcesso Seletivo EFOMM/ 2027 - Exame de Conhecimentos... secssecscerenscanassenesaseacasesanemessertananss"), "(1) un- / (2) dis- / (3) un- /(4) un");
  assert.equal(limparAlternativa("12 m/sExame de Conhecimentos....sessesssensenesseases"), "12 m/s");
  assert.equal(limparAlternativa("unir......secssecscerenscanassenes"), "unir");
  assert.equal(limparAlternativa("O Exame de Conhecimentos é a primeira etapa."), "O Exame de Conhecimentos é a primeira etapa.");
});

test("tira o cabeçalho do meio do enunciado sem perder o texto que continua", () => {
  assert.equal(limparEnunciado("So Alcort's Processo Seletivo EFOMM/ 2027 - Exame de Conhecimentos......scecescecasanenuneceocunancasasoseeisaserasers first employee"), "So Alcort's first employee");
  assert.equal(limparEnunciado("(E) 791\nProcesso Seletivo EFOMM/ 2027 - Exame de Conhecimentos... cce cer sen ine series serenas"), "(E) 791");
});

test("corta a tabela de constantes grudada no fim", () => {
  assert.equal(limparAlternativa("apenas III. QUÍMICA Constantes Constante de Avogadro (NA) = 6,02"), "apenas III.");
  assert.equal(limparAlternativa("28 kg do tipo II. • 31 • FÍSICA Constantes Físicas Temperatura"), "28 kg do tipo II.");
  assert.equal(limparEnunciado("E ( ) todas. QUÍMICA\nConstantes 6,02"), "E ( ) todas.");
  assert.equal(limparAlternativa("Na aula de Física, constantes são medidas."), "Na aula de Física, constantes são medidas.");
});

test("troca os parênteses e chaves mal decodificados e tira controles invisíveis", () => {
  assert.equal(limparTexto("\u123c𝑥\u123d"), "{𝑥}");
  assert.equal(limparTexto("S = \u1244x | 0 < x\u1245, f\u123a𝑥\u123b \u1240a\u1241 \u1242b\u1243"), "S = {x | 0 < x}, f(𝑥) (a) [b]");
  assert.equal(limparTexto("f\ufefflying\u200b car\u0007pet\nfim"), "flying carpet\nfim");
});

test("reconhece texto com símbolos que o PDF não entregou", () => {
  for (const s of ["\ufffd + \ufffd", "dó\uf023 menor", "𝐸 = \u0bdc"]) assert.equal(temIlegivel([s]), true, s);
  assert.equal(temIlegivel(["ação ≤ 2π → 𝑥", null]), false);
});
