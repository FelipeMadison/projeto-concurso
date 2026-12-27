import assert from "node:assert/strict"; import test from "node:test";
import { temResolucao } from "../src/nucleo/resolucao.ts";
import { filtrar, lerFiltros, SEM_FILTRO, semFiltro, situar, tabela, type Acervo } from "../src/nucleo/tabela.ts";

const acervo: Acervo = { colecoes: ["Concursos"], materias: ["Direito Penal"], bancas: ["FGV"], orgaos: ["TJ"], provas: [["P1", "TJ 2024", 0, 0, 2024, 0, 3, "ABCDE", 1]], p: [0, 0, 0], n: [1, 2, 3], m: [0, 0, 0] };

test("só tem resolução a questão cuja marca está na lista, e a falta da lista é aceita", () => {
  const lista: [number, string][] = [[2, "abc"]];
  assert.equal(temResolucao(lista, "abc"), true);
  for (const [l, h] of [[lista, "xyz"], [lista, null], [lista, undefined], [null, "abc"], [undefined, "abc"]] as const) assert.equal(temResolucao(l, h), false);
});

test("filtro de resolução comentada: filtra, conta como filtro, é lido de volta e é limpo", () => {
  const t = tabela({ acervo, proprias: [], ks: new Map() }, new Map()), q = situar(t, []), f = { ...SEM_FILTRO, resolucao: true };
  assert.deepEqual(filtrar(t, q, f, { comentadas: new Set([1]) }).linhas, [1]);
  assert.deepEqual(filtrar(t, q, f, {}).linhas, []); // sem o arquivo de resolucoes
  assert.deepEqual(filtrar(t, q, SEM_FILTRO, {}).linhas, [0, 1, 2]);
  assert.deepEqual([semFiltro(f), semFiltro(SEM_FILTRO)], [false, true]);
  assert.equal(lerFiltros(JSON.parse(JSON.stringify(f))).resolucao, true);
  for (const v of [null, {}, { resolucao: "sim" }]) assert.equal(lerFiltros(v).resolucao, false); // listas salvas antes continuam iguais
});
