import { test } from "node:test";
import assert from "node:assert/strict";
import { nomeDeGabarito, parear } from "../src/apoio/pareamento.ts";
import { citacoes, leiAlterada } from "../src/apoio/leiAlterada.ts";
import { criar, exportar, importar, lerCadernos, mover, remover } from "../src/nucleo/cadernosFixos.ts";
import { prioridades, termoDoTopico } from "../src/nucleo/prioridade.ts";
import { duracao, medias } from "../src/nucleo/tempoMedio.ts";
import type { EditalDados } from "../src/nucleo/edital.ts";
import { planejar } from "../src/nucleo/hoje.ts";
import type { Geral } from "../src/nucleo/tipos.ts";

test("pareia prova e gabarito pelo nome, sem adivinhar na duvida", () => {
  assert.ok(nomeDeGabarito("Gabarito_TRT")); assert.ok(nomeDeGabarito("trt-gab")); assert.ok(!nomeDeGabarito("prova_TRT"));
  assert.deepEqual([...parear(["prova_A", "prova_B"], ["gabarito_B", "Gabarito definitivo A"])], [[0, 1], [1, 0]]);
  assert.deepEqual([...parear(["qualquer nome"], ["gabarito"])], [[0, 0]]);
  assert.equal(parear(["prova_A", "caderno_A"], ["gabarito_A"]).size, 0);
  assert.equal(parear(["prova_A", "prova_B"], ["gabarito_C"]).size, 0);
});

test("acha artigo e norma citados", () => {
  assert.deepEqual(citacoes("Segundo o art. 37 da Constituição Federal e os arts. 5º e 6º da CF/88."), [{ sigla: "CF", artigo: "37" }, { sigla: "CF", artigo: "5" }, { sigla: "CF", artigo: "6" }]);
  assert.deepEqual(citacoes("O artigo 1.015 do CPC e o art. 117, XV, da Lei nº 8.112/1990."), [{ sigla: "CPC", artigo: "1015" }, { sigla: "8112", artigo: "117" }]);
  assert.deepEqual(citacoes("O art. 5 é claro. A Constituição também."), []);
  assert.deepEqual(citacoes("art. 9 do Código Penal Militar"), []);
});

test("avisa so quando a prova e anterior a reforma", () => {
  assert.equal(leiAlterada("Conforme a Lei nº 8.666/1993, a licitação", 2019).length, 1);
  assert.equal(leiAlterada("Conforme a Lei nº 8.666/1993, a licitação", 2022).length, 0);
  assert.equal(leiAlterada("Sobre o ICMS", 2020).length, 1);
  assert.equal(leiAlterada("Nos termos do art. 40 da CF", 2015)[0].includes("EC 103"), true);
  assert.equal(leiAlterada("Nos termos do art. 5º da CF", 2015).length, 0);
  assert.equal(leiAlterada("Segundo a CLT", 2016).length, 1);
  assert.equal(leiAlterada("Segundo a CLT", null).length, 0);
});

test("caderno fixo: sem repetidos, reordena, remove e volta do arquivo", () => {
  const c = criar("1", " Meu ", [["a", 1], ["a", 2], ["a", 1]]);
  assert.deepEqual(c, { id: "1", nome: "Meu", itens: [["a", 1], ["a", 2]] });
  assert.deepEqual(mover(c, 0, 1).itens, [["a", 2], ["a", 1]]); assert.equal(mover(c, 0, -1), c);
  assert.deepEqual(remover(c, 0).itens, [["a", 2]]);
  assert.deepEqual(importar(exportar(c), "novo"), { ...c, id: "novo" });
  assert.throws(() => importar("{", "x")); assert.throws(() => importar('{"itens":[]}', "x"));
  assert.deepEqual(lerCadernos(JSON.stringify([c, { id: 2 }])), [c]); assert.deepEqual(lerCadernos("lixo"), []); assert.deepEqual(lerCadernos(null), []);
});

test("prioridade pondera peso, erro e proximidade da prova", () => {
  const e = (prova: string | null, x: Partial<EditalDados> = {}): EditalDados => ({ id: "e", nome: "E", banca: "", prova, arquivado: false, materias: [{ nome: "Português", peso: 1, topicos: [] }, { nome: "Direito", peso: 3, topicos: [] }], ...x });
  const agora = new Date("2026-12-30T12:00"), acertos = [{ nome: "portugues", certas: 2, total: 10 }, { nome: "Direito", certas: 5, total: 10 }];
  assert.equal(prioridades([e(null)], acertos, agora)[0].nome, "Direito");
  assert.ok(prioridades([e("2027-01-10")], acertos, agora)[0].pontos > prioridades([e(null)], acertos, agora)[0].pontos);
  assert.deepEqual(prioridades([e("2026-01-01")], acertos, agora), []);
  assert.deepEqual(prioridades([e(null, { arquivado: true })], acertos, agora), []);
  assert.deepEqual(prioridades([], acertos, agora), []);
  assert.equal(termoDoTopico("Atos administrativos: conceito e atributos."), "Atos administrativos");
});

test("tempo medio geral e por materia", () => {
  const { geral, materias } = medias([{ materia: "A", ms: 1000 }, { materia: "A", ms: 3000 }, { materia: "B", ms: 9000 }, { materia: "B", ms: 0 }]);
  assert.equal(geral?.questoes, 3); assert.equal(Math.round(geral!.media), 4333);
  assert.deepEqual(materias.map((m) => [m.nome, m.media]), [["B", 9000], ["A", 2000]]);
  assert.equal(medias([]).geral, null); assert.equal(duracao(125000), "2 min 05 s"); assert.equal(duracao(4000), "4 s");
});

test("plano de hoje usa a materia mais urgente do edital; sem edital, nada muda", () => {
  const lista = { minhas: new Set<string>(), materias: new Set(["direito", "portugues"]), questoes: true };
  const edital: Geral = { seq: 1, id: "g", tipo: "edital", criadoEm: "2026-12-01T12:00:00Z", corpo: { id: "e", nome: "E", banca: "", prova: "2027-02-01", arquivado: false, materias: [{ nome: "Português", peso: 1, topicos: [] }, { nome: "Direito", peso: 3, topicos: [] }] } } as Geral;
  const agora = new Date("2026-12-30T12:00");
  const com = planejar([], [edital], agora, lista).etapas.find((x) => x.tipo === "lista")!;
  assert.equal(com.materia, "Direito"); assert.match(com.motivo, /Pelo seu edital: peso 3/);
  assert.equal(planejar([], [], agora, lista).etapas[0].materia, undefined);
});
