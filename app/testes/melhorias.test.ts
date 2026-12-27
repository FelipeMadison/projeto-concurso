import assert from "node:assert/strict";
import { test } from "node:test";
import { panorama } from "../src/nucleo/evolucao.ts";
import { historico } from "../src/nucleo/lista.ts";
import { geral, tentativas } from "../src/nucleo/materias.ts";
import { CE, dividir, filtrar, lerFiltros, ME, ordenar, porCampo, SEM_FILTRO, situar, tabela, type Base } from "../src/nucleo/tabela.ts";
import type { Evento, Lida } from "../src/nucleo/tipos.ts";

let s = 0; const ev = (tipo: string, corpo: unknown, criadoEm = `2026-05-${String(++s).padStart(2, "0")}T12:00:00.000Z`) => ({ seq: ++s, id: `e${s}`, criadoEm, tipo, corpo }) as Evento;
// P1: 3 questoes de A a E (a terceira e certo ou errado); P2: 2 de certo ou errado, a primeira igual a questao 1 da P1
const acervo = { colecoes: ["Concursos"], materias: ["Penal", "Civil"], bancas: ["B1", "B2"], orgaos: [], provas: [["P1", "Prova 1", 0, -1, 2020, 0, 3, "ABCDE", 1], ["P2", "Prova 2", 1, -1, 2024, 0, 2, "CE", 1]], p: [0, 0, 0, 1], n: [1, 2, 3, 2], m: [0, 0, 1, 1], x: [3] } as unknown as Base["acervo"];
const cfg = { nome: "x", primeira: 1, quantidade: 3, alternativas: "ABCDE" as const, descontoErro: 0, anuladaPontua: true };
const resolvida = (id: string, q: number, letra: string, certa: string, confianca: number | null, extra: Evento[] = [], n = 3): Lida => ({
  caderno: { id, sha: id, config: { ...cfg, quantidade: n }, criadoEm: "x", respondidas: 1, concluido: false, temPdf: true, pagina: 1, questao: 1 },
  eventos: [ev("modo", { modo: "aprendizagem", minutos: null, vista: false }), ev("resposta", { questao: q, letra, confianca, pagina: 1 }), ev("chave", { total: n, itens: [{ questao: q, gabarito: certa, anulada: false }] }), ev("conferida", { questoes: [q] }), ...extra],
});
const base = (ks: [string, [number, number][]][]): Base => ({ acervo, proprias: [], ks: new Map(ks) });

test("formato separa certo ou errado, mesmo dentro de prova de multipla escolha", () => {
  const t = tabela(base([]), new Map()), q = situar(t, []), so = (formato: string[]) => filtrar(t, q, { ...SEM_FILTRO, formato }).linhas;
  assert.deepEqual([so([ME]), so([CE])], [[0, 1], [2, 3]]);
});
test("ordem por ano e embaralhada sem perder nem repetir", () => {
  const t = tabela(base([]), new Map()), l = [0, 1, 2, 3]; assert.deepEqual(ordenar(t, l, { ordem: "recentes", semente: 1 }), [3, 0, 1, 2]); assert.deepEqual(ordenar(t, l, { ordem: "antigas", semente: 1 }), l); assert.equal(ordenar(t, l, { ordem: "", semente: 1 }), l);
  const a = ordenar(t, l, { ordem: "acaso", semente: 7 }); assert.deepEqual(ordenar(t, l, { ordem: "acaso", semente: 7 }), a); assert.deepEqual([...a].sort(), l); assert.notDeepEqual([1, 2, 3, 4, 5, 6].map((semente) => ordenar(t, l, { ordem: "acaso", semente })).every((x) => String(x) === String(a)), true);
});
test("situacoes novas: chute, certeza errada, teimosa, anotada e escondida", () => {
  const rev = (questao: number, letra: string) => ev("revisao", { questao, letra, pagina: 1 }), ks: [number, number][] = [[1, 1], [2, 2], [3, 3]], t = tabela(base([["P1", ks]]), new Map());
  const so = (p: Lida, estado: string, x = {}) => filtrar(t, situar(t, [p]), { ...SEM_FILTRO, estado: estado as never }, x).linhas;
  assert.deepEqual(so(resolvida("P1", 1, "A", "A", 1), "chute"), [0]); assert.deepEqual(so(resolvida("P1", 1, "A", "A", 3), "chute"), []); assert.deepEqual(so(resolvida("P1", 1, "B", "A", 3), "convicta"), [0]); assert.deepEqual(so(resolvida("P1", 1, "B", "A", 2), "convicta"), []);
  assert.deepEqual(so(resolvida("P1", 1, "B", "A", null), "teimosas"), []); assert.deepEqual(so(resolvida("P1", 1, "B", "A", null, [rev(1, "C")]), "teimosas"), [0]);
  assert.deepEqual(so(resolvida("P1", 2, "A", "A", null, [ev("relato", { questao: 2, causa: null, texto: "rever", certa: "A" })]), "anotadas"), [1]);
  const p = resolvida("P1", 1, "A", "A", null), escondidas = new Set([1]); assert.deepEqual(so(p, "", { escondidas }), [0, 2, 3]); assert.deepEqual(so(p, "escondidas", { escondidas }), [1]);
});
test("historico junta as copias da questao e marca so uma primeira vez", () => {
  s = 0;
  const a = { ...resolvida("P1", 1, "B", "A", null, [ev("revisao", { questao: 1, letra: "A", pagina: 1 }, "2026-05-30T12:00:00.000Z")]), iguais: new Map([[1, "k1"]]) }, b = { ...resolvida("P2", 1, "A", "A", null), iguais: new Map([[1, "k1"]]) }, l = historico(b, 1, [a, b]);
  assert.deepEqual(l.map((x) => [x.certa, x.primeira]), [[false, true], [true, false], [true, false]]); assert.deepEqual([...l].sort((x, y) => x.quando.localeCompare(y.quando)), l);
});
test("panorama e materias contam as mesmas tentativas", () => {
  const p = resolvida("P1", 1, "B", "A", null, [ev("revisao", { questao: 1, letra: "A", pagina: 1 }, "2026-06-10T12:00:00.000Z")]); for (const e of p.eventos) if (e.tipo !== "revisao") e.criadoEm = "2026-06-01T12:00:00.000Z";
  const l = tentativas([{ sha: "P1", config: p.caderno.config, eventos: p.eventos }]), x = panorama(l, new Date("2026-06-10T15:00:00")), g = geral([{ sha: "P1", config: p.caderno.config, eventos: p.eventos }])[0];
  assert.deepEqual([x.novas, x.certas, x.repetidas, x.repetidasCertas, x.hoje, x.dias], [1, 0, 1, 1, 1, 2]); assert.deepEqual([g.total, g.certas, g.repetidas, g.repetidasCertas], [1, 0, 1, 1]);
  assert.deepEqual([x.semanas.length, x.semanas.at(-1)!.de, x.semanas.at(-1)!.repetidas, x.semanas.at(-2)!.novas], [12, "2026-06-08", 1, 1]);
});
test("divisao por materia, grupos e filtros guardados", () => {
  assert.deepEqual(dividir(10, [2, 100, 100]), [2, 4, 4]); assert.deepEqual(dividir(9, [1, 1]), [1, 1]); assert.deepEqual(dividir(1, [5, 5]), [1, 0]);
  const t = tabela(base([["P1", [[1, 1]]]]), new Map()), q = situar(t, [resolvida("P1", 1, "A", "A", null)]); assert.deepEqual(porCampo(t, q, "banca"), [{ nome: "B1", certas: 1, total: 1, repetidasCertas: 0, repetidas: 0 }]);
  const f = lerFiltros({ estado: "chute", ordem: "acaso", semente: 5, formato: [CE] }); assert.deepEqual([f.estado, f.ordem, f.semente, f.formato], ["chute", "acaso", 5, [CE]]); assert.deepEqual(lerFiltros({ estado: "nada", ordem: 3, semente: "x" }), SEM_FILTRO);
});
test("prova ja vista antes: a mesma questao depois nao e primeira vez em nenhuma tela", () => {
  const vista = (p: Lida, de: string, sim: boolean, k: string): Lida => ({ ...p, iguais: new Map([[1, k]]), eventos: p.eventos.map((e) => ({ ...e, criadoEm: de, corpo: e.tipo === "modo" ? { ...e.corpo, vista: sim } : e.corpo }) as Evento) });
  for (const [d1, d2, total] of [["2026-01-01", "2026-01-02", 0], ["2026-01-02", "2026-01-01", 1]] as const) {
    const a = vista(resolvida("P1", 1, "A", "A", null), d1 + "T12:00:00.000Z", true, "k1"), b = vista(resolvida("sim", 1, "A", "A", null), d2 + "T12:00:00.000Z", false, "k1"), t = tabela(base([["P1", [[1, 1]]], ["sim", [[1, 1]]]]), new Map()), l = [b, a];
    const o = situar(t, l).onde.get(0)!, g = geral(l.map((p) => ({ sha: p.caderno.sha, config: p.caderno.config, eventos: p.eventos, iguais: p.iguais })))[0];
    assert.deepEqual([o.total1, o.totalR, g.total, g.repetidas, historico(a, 1, l).filter((x) => x.primeira).length], [total, 2 - total, total, 2 - total, total]);
  }
});
test("prova propria: materia corrigida pela pessoa e formato de cada questao valem no filtro", () => {
  const ind = (q: number, ce: boolean) => ({ c: "a", q, m: "Errada", a: null, b: null, o: null, p: null, ano: null, ce, h: null, k: null }), t = tabela({ acervo: null, proprias: [ind(1, false), ind(2, true)], ks: new Map() }, new Map(), new Set(), new Map([["a", [{ nome: "Logica", de: 1, ate: 1 }]]])), q = situar(t, []);
  assert.deepEqual([filtrar(t, q, { ...SEM_FILTRO, materia: ["Logica"] }).linhas, filtrar(t, q, { ...SEM_FILTRO, materia: ["Errada"] }).linhas, filtrar(t, q, { ...SEM_FILTRO, formato: [CE] }).linhas], [[0], [1], [1]]);
});
