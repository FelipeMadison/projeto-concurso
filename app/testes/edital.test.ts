import test from "node:test"; import assert from "node:assert/strict";
import { lerRascunho, limparEdital, problemaPeso, chaveMarca, cobertura, diasAte, lerEditais, proximos, quebrar, reconciliar, validar, type EditalDados, type Etapa, type MateriaEdital } from "../src/nucleo/edital.ts";

const mat = (nome: string, ids: string[], peso: number | null = null): MateriaEdital => ({ nome, peso, topicos: ids.map((id) => ({ id, nome: `Tópico ${id}` })) });
const ed = (id: string, materias: MateriaEdital[]): EditalDados => ({ id, nome: id, banca: "", prova: null, arquivado: false, materias });
let seq = 0;
const ev = (e: EditalDados) => ({ seq: ++seq, tipo: "edital", corpo: e });
const marca = (edital: string, topico: string, etapa: Etapa = "teoria", feito = true) => ({ seq: ++seq, tipo: "edital_marca", corpo: { edital, topico, etapa, feito } });

test("dois editais têm progresso independente", () => {
  const { editais, marcas } = lerEditais([ev(ed("a", [mat("X", ["t"])])), ev(ed("b", [mat("X", ["t"])])), marca("a", "t")]);
  assert.equal(editais.length, 2);
  assert.equal(cobertura(editais[0], marcas).geral.teoria, 1);
  assert.equal(cobertura(editais[1], marcas).geral.teoria, 0);
});

test("a última marca vale, pela ordem de seq", () => {
  const eventos = [ev(ed("a", [mat("X", ["t"])])), marca("a", "t"), marca("a", "t", "teoria", false), marca("a", "t", "revisao")];
  const { marcas } = lerEditais([...eventos].reverse());
  assert.ok(!marcas.has(chaveMarca("a", "t", "teoria")));
  assert.ok(marcas.has(chaveMarca("a", "t", "revisao")));
});

test("editar preserva as marcas dos tópicos mantidos", () => {
  const antes = ed("a", [mat("X", ["1", "2"])]);
  let n = 0;
  const topicos = reconciliar(["tópico 2.", "Outro", "Outro", ""], antes.materias[0].topicos, () => `n${++n}`);
  assert.deepEqual(topicos.map((t) => t.id), ["2", "n1"]);
  const { editais, marcas } = lerEditais([ev(antes), marca("a", "2"), ev({ ...antes, nome: "novo", materias: [{ nome: "X", peso: 2, topicos }] })]);
  assert.equal(editais.length, 1);
  assert.equal(editais[0].nome, "novo");
  assert.deepEqual(cobertura(editais[0], marcas).geral, { total: 2, teoria: 1, questoes: 0, revisao: 0 });
});

test("cobertura pondera só quando todas as matérias têm peso", () => {
  const com = ed("a", [mat("X", ["1"], 3), mat("Y", ["2", "3", "4"], 1)]), { marcas } = lerEditais([marca("a", "1")]);
  assert.equal(cobertura(com, marcas).ponderada, true);
  assert.equal(cobertura(com, marcas).fracao.teoria, 0.75);
  const sem = { ...com, materias: [com.materias[0], { ...com.materias[1], peso: null }] };
  assert.equal(cobertura(sem, marcas).ponderada, false);
  assert.equal(cobertura(sem, marcas).fracao.teoria, 0.25);
  assert.equal(cobertura(ed("v", []), marcas).fracao.teoria, 0);
});

test("próximos tópicos: peso e menor cobertura, com motivo", () => {
  const e = ed("a", [mat("Leve", ["1", "2"], 1), mat("Pesada", ["3", "4"], 4), mat("Feita", ["5"], 9)]);
  const r = proximos(e, lerEditais([marca("a", "5"), marca("a", "3")]).marcas);
  assert.deepEqual(r.map((p) => p.topico.id), ["4", "1", "2"]);
  assert.equal(r[0].motivo, "peso 4 e 50% da matéria com teoria");
  assert.deepEqual(proximos(e, lerEditais(["1", "2", "3", "4", "5"].map((t) => marca("a", t))).marcas), []);
});

test("quebra um conteúdo programático com leis e subitens", () => {
  const texto = `1. Ato administrativo: conceito, requisitos e atributos. 1.1 Anulação e revogação. 1.2 Convalidação.
2) Agentes públicos; Lei nº 8.112/1990 e suas alterações. 3 Improbidade administrativa: Lei n° 8.429/1992.
4. Direitos e garantias fundamentais (art. 5º da Constituição; arts. 6 a 11). 5. Licitações: Lei nº 14.133/2021
- Processo administrativo (Lei nº 9.784/1999), conforme o art. 37. Controle da administração
10 Noções de informática. 10.1 Sistema operacional Windows 11.`;
  assert.deepEqual(quebrar(texto), [
    "Ato administrativo: conceito, requisitos e atributos", "Anulação e revogação", "Convalidação",
    "Agentes públicos", "Lei nº 8.112/1990 e suas alterações", "Improbidade administrativa: Lei n° 8.429/1992",
    "Direitos e garantias fundamentais (art. 5º da Constituição; arts. 6 a 11)", "Licitações: Lei nº 14.133/2021",
    "Processo administrativo (Lei nº 9.784/1999), conforme o art. 37. Controle da administração",
    "Noções de informática", "Sistema operacional Windows 11",
  ]);
  assert.deepEqual(quebrar("Lei nº 8.112/1990"), ["Lei nº 8.112/1990"]);
  assert.deepEqual(quebrar("art. 5º"), ["art. 5º"]);
  assert.deepEqual(quebrar("1) Crase 2) Regência\n\n; "), ["Crase", "Regência"]);
});

test("limites do corpo gravado", () => {
  const ok = ed("a", [mat("X", ["1"])]);
  assert.deepEqual(validar(ok), []);
  assert.deepEqual(validar({ ...ok, nome: "n".repeat(120), banca: "b".repeat(80), prova: "2028-02-29" }), []);
  const ruim = (e: Partial<EditalDados>) => assert.notDeepEqual(validar({ ...ok, ...e }), [], JSON.stringify(e).slice(0, 80));
  ruim({ nome: "" }); ruim({ nome: "n".repeat(121) }); ruim({ banca: "b".repeat(81) }); ruim({ prova: "2027-02-30" }); ruim({ prova: "amanhã" });
  ruim({ materias: [] }); ruim({ materias: Array.from({ length: 41 }, (_, i) => mat(`M${i}`, ["1"])) });
  ruim({ materias: [mat("X", [])] }); ruim({ materias: [mat("X", Array.from({ length: 201 }, (_, i) => `${i}`))] });
  ruim({ materias: [mat("X", ["1"], 0)] }); ruim({ materias: [mat("X", ["1"], NaN)] }); ruim({ materias: [mat("X", ["1"]), mat("x", ["2"])] });
  ruim({ materias: [{ nome: "X", peso: null, topicos: [{ id: "1", nome: "t".repeat(301) }] }] });
});

test("dias até a prova contam pelo calendário", () => {
  const agora = new Date(2026, 11, 27, 23, 50);
  assert.equal(diasAte("2026-12-28", agora), 1);
  assert.equal(diasAte("2026-12-27", agora), 0);
  assert.equal(diasAte("2027-01-26", agora), 30);
  assert.equal(diasAte("2026-12-01", agora), -26);
});

test("peso acima do que o banco aceita é recusado na tela", () => {
  assert.match(validar(ed("a", [mat("X", ["t"], 1001)])).join(), /X: o peso pode ser de no máximo 1000/);
  assert.deepEqual(validar(ed("a", [mat("X", ["t"], 1000)])), []);
  assert.equal(problemaPeso(""), ""); assert.equal(problemaPeso("2,5"), "");
  assert.match(problemaPeso("1000,5"), /1000/); assert.match(problemaPeso("abc"), /maior que zero/);
});
test("tabulação e controles saem do nome, banca, matéria e tópico antes de gravar", () => {
  const e = limparEdital({ ...ed("a", [{ nome: "Di\treito\u0002", peso: null, topicos: [{ id: "1", nome: "Atos\tadministrativos" }, { id: "2", nome: "\u0002" }] }]), nome: "TRT\t2\u0002", banca: "\u0002FCC\t" });
  assert.deepEqual([e.nome, e.banca, e.materias[0].nome, e.materias[0].topicos], ["TRT 2", "FCC", "Di reito", [{ id: "1", nome: "Atos administrativos" }]]);
});
test("rascunho do formulário volta inteiro e o estragado é ignorado", () => {
  const r = { id: "a", nome: "n", banca: "", prova: "", colaNome: "", cola: "c", lista: [{ chave: "k", nome: "X", peso: "2", antigos: [], lista: null, texto: "t" }] };
  assert.deepEqual(lerRascunho(JSON.stringify(r)), r);
  for (const x of [null, "{", "null", "[]", JSON.stringify({ ...r, lista: [{}] }), JSON.stringify({ ...r, nome: 1 })]) assert.equal(lerRascunho(x), null);
});
