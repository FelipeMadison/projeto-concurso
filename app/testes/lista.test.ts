import assert from "node:assert/strict"; import test from "node:test";
import { extrair, type Pagina } from "../src/nucleo/extrair.ts"; import { acharGabarito } from "../src/nucleo/gabarito.ts"; import { emOrdem, faixasDe, lerPacote, situacoes } from "../src/nucleo/lista.ts"; import { agenda } from "../src/nucleo/revisao.ts"; import { geral } from "../src/nucleo/materias.ts";
import { filtrar, iguaisDe, lerFiltros, opcoes, padrao, propria, SEM_FILTRO, situar, sortear, tabela, virtual, type Acervo, type Base } from "../src/nucleo/tabela.ts";
import type { Config, Evento, Indice, Lida } from "../src/nucleo/tipos.ts";
const cfg = (n: number): Config => ({ nome: "p", primeira: 1, quantidade: n, alternativas: "ABCDE", descontoErro: 0, anuladaPontua: true });
let s = 0; const ev = (tipo: string, corpo: unknown, criadoEm = "2026-03-10T12:00:00.000Z") => ({ seq: ++s, id: `e${s}`, criadoEm, tipo, corpo }) as Evento;
const itens = (g: string) => [...g].map((l, i) => ({ questao: i + 1, gabarito: l === "X" ? null : l, anulada: l === "X" }));
const lida = (id: string, n: number, eventos: Evento[], concluido = false): Lida => ({ caderno: { id, sha: id, config: { ...cfg(n), nome: id }, criadoEm: "", respondidas: 0, concluido, temPdf: true, pagina: 1, questao: 1 }, eventos });
const modo = (m: string) => ev("modo", { modo: m, minutos: null, vista: false }), resp = (questao: number, letra: string) => ev("resposta", { questao, letra, confianca: null, pagina: 1 });
/** Pagina com uma linha a cada 14 pontos; "" abre um espaco. */
const folha = (linhas: string[], n = 1): Pagina => ({ n, largura: 600, altura: 2000, imagens: [], itens: linhas.flatMap((t, i) => (t ? [{ t, x: 50, y: 250 + i * 14, w: Math.min(500, t.length * 5), h: 10 }] : [])) });

test("lê enunciado e alternativas e não confunde lista com questão", () => {
  const r = extrair([folha(["1. Considere os itens:", "1. primeiro item", "2. segundo item", "Assinale a opção correta.", "(A) um", "(B) dois", "(C) três", "(D) quatro", "(E) cinco", "", "2. Outra pergunta sobre", "o mesmo assunto?", "(A) seis", "(B) sete", "(C) oito", "(D) nove", "(E) dez"])]);
  assert.deepEqual(r.questoes.map((q) => [q.questao, q.alternativas]), [[1, ["um", "dois", "três", "quatro", "cinco"]], [2, ["seis", "sete", "oito", "nove", "dez"]]]); assert.match(r.questoes[0].enunciado, /segundo item\nAssinale a opção correta\./); assert.equal(r.questoes[1].enunciado, "Outra pergunta sobre o mesmo assunto?");
});
test("texto comum não vira questão e número que falta é avisado", () => {
  assert.equal(extrair([folha(["Relatório anual", "1. Introdução", "Texto corrido do relatório.", "2. Conclusão", "Mais texto corrido."])]).questoes.length, 0);
  const q = (n: number) => [`${n}. Pergunta de número ${n}?`, "(A) a1", "(B) b1", "(C) c1", "(D) d1", ""], r = extrair([folha([...q(1), ...q(2), ...q(4), ...q(5)])]); assert.deepEqual(r.faltam, [3]); assert.equal(r.quatro, true);
});
test("gabarito do PDF só vale completo e sem contradição", () => {
  assert.equal(acharGabarito("Gabarito preliminar\n1: A 2: B 3: Anulada", cfg(3))!.map((i) => i.gabarito ?? "X").join(""), "ABX"); assert.equal(acharGabarito("1: A 2: B", cfg(3)), null); assert.equal(acharGabarito("1: A 2: B 3: C 1: D", cfg(3)), null);
});
test("situação de cada questão, sem adiantar nada do simulado", () => {
  s = 0; const a = lida("a", 4, [modo("aprendizagem"), resp(1, "A"), resp(2, "B"), resp(3, "C"), ev("chave", { total: 4, itens: itens("AAX").filter((i) => i.questao < 3) }), ev("conferida", { questoes: [1] }), ev("conferida", { questoes: [2] })]), f = situacoes(a);
  assert.deepEqual([1, 2, 3, 4].map((q) => f(q).estado), ["certa", "errada", "guardada", "nova"]); assert.equal(f(3).gabarito, null);
  a.eventos.push(ev("revisao", { questao: 2, letra: "A", pagina: 1 })); assert.deepEqual([situacoes(a)(2).estado, situacoes(a)(2).vezes, situacoes(a)(2).primeira, situacoes(a)(2).certasR], ["certa", 2, false, 1]);
  assert.equal(situacoes(lida("b", 2, [modo("simulado"), resp(1, "A")]))(1).estado, "reservada");
});
const ind = (c: string, q: number, m: string | null, h: string | null, ano = 2020, k: number | null = null): Indice => ({ c, q, m, a: null, b: "FGV", o: null, p: null, ano, h, k });
/** Acervo com duas provas: P1 tem as questoes 1 e 2; P2, a 3. A questao 1 tambem esta em P2 com o numero 5. */
const acervo: Acervo = { colecoes: ["Concursos", "ENEM"], materias: ["Português", "História"], bancas: ["Cebraspe", "Inep"], orgaos: ["TRF"], provas: [["P1", "TRF 2024", 0, 0, 2024, 0, 2, "CE", 1], ["P2", "ENEM 2020", 1, -1, 2020, 1, 5, "ABCDE", 1]], p: [0, 0, 1], n: [1, 2, 1], m: [0, 1, -1] };
test("lista junta repetidas, filtra por vários valores e conta as opções", () => {
  s = 0; const base: Base = { acervo, proprias: [ind("a", 1, "Português", "x"), ind("a", 2, "Matemática", null, 2021), ind("b", 1, "PORTUGUES", "x"), ind("b", 2, "Português", "y"), ind("c", 1, "Português", "z"), ind("b", 3, null, "w", 2020, 1)], ks: new Map() }, provas = [lida("a", 2, [modo("aprendizagem")]), lida("b", 3, [modo("aprendizagem"), resp(1, "A")]), lida("c", 1, [modo("simulado")])];
  const t = tabela(base, new Map([["a", "Prova A"]])), q = situar(t, provas), so = (f: object, x = {}) => filtrar(t, q, { ...SEM_FILTRO, ...f }, x); assert.deepEqual([t.total, t.repetidas, q.reservadas], [7, 2, 1]);
  assert.equal(so({}).linhas.length, 6); assert.equal(so({ materia: ["portugues"] }).linhas.length, 3); assert.equal(so({ materia: ["Português", "Historia"], banca: ["Cebraspe"] }).linhas.length, 2); assert.equal(so({ estado: "novas" }).linhas.length, 5);
  assert.deepEqual(opcoes(t, so({ banca: ["Cebraspe"] }), { ...SEM_FILTRO, banca: ["Cebraspe"] }, "banca"), [["Cebraspe", 2], ["FGV", 3], ["Inep", 1]]); assert.deepEqual(opcoes(t, so({}), SEM_FILTRO, "ano").map(([a]) => a), ["2024", "2021", "2020"]);
  assert.deepEqual([padrao(t, 0), padrao(t, 6)], [{ c: "a", q: 1 }, { c: "P2", q: 1 }]); assert.deepEqual([virtual(t, "P2")!.caderno.config.quantidade, virtual(t, "zz")], [5, null]);
  assert.equal(so({}, { ocultas: new Set(["Concursos"]) }).linhas.length, 5); /* a 3 da prova b tambem e da pessoa */ assert.equal(so({ colecao: ["Concursos"] }, { ocultas: new Set(["Concursos"]) }).linhas.length, 2); assert.equal(so({ estado: "favoritas" }, { favoritas: new Set([6]) }).linhas.length, 1);
  assert.equal(so({ prova: ["ENEM 2020"] }, { naProva: new Set([4, 6]) }).linhas.length, 2); // questao que tambem esta nesta prova
});
test("questão em simulado aberto some de todas as cópias, e a primeira vez não se mistura", () => {
  s = 0; const chave = (g: string) => ev("chave", { itens: itens(g) }), certa = lida("P1", 2, [modo("aprendizagem"), resp(1, "C"), chave("CE"), ev("conferida", { questoes: [1] })]), base = (ks: [string, [number, number][]][]): Base => ({ acervo, proprias: [ind("a", 1, null, "h", 2020, 1)], ks: new Map(ks) });
  const b1 = base([["P1", [[1, 1], [2, 2]]], ["sim", [[1, 1]]]]), t = tabela(b1, new Map()), aberto = lida("sim", 1, [ev("montada", { itens: [["P1", 1]] }), modo("simulado")]);
  assert.deepEqual(filtrar(t, situar(t, [certa, aberto]), SEM_FILTRO).linhas, [1, 2]); assert.deepEqual(filtrar(t, situar(t, [aberto, certa]), SEM_FILTRO).linhas, [1, 2]);
  const fechado = lida("sim", 1, [modo("simulado"), resp(1, "E"), ev("gabarito", { itens: itens("C") }), ev("conclusao", { limiteSeq: 999, regra: 1 })], true), q = situar(t, [fechado, certa]), r = filtrar(t, q, SEM_FILTRO);
  assert.equal(q.onde.get(0)!.c, "sim"); assert.deepEqual(r.resumo, { resolvidas: 1, certas1: 1, total1: 1, certasR: 0, totalR: 1 });
  assert.equal(iguaisDe(b1).get("a")!.get(1), iguaisDe(b1).get("sim")!.get(1)); assert.deepEqual([propria(certa, b1), propria(aberto, b1), propria(lida("P1", 2, [modo("aprendizagem"), modo("aprendizagem")]), b1)], [false, true, true]);
});
test("a primeira vez é a de data mais antiga, em qualquer ordem das provas", () => {
  s = 0; const chave = (g: string) => ev("chave", { itens: itens(g) }), d = (n: number) => `2026-04-0${n}T12:00:00.000Z`, b: Base = { acervo, proprias: [], ks: new Map([["P1", [[1, 1], [2, 2]]], ["sim", [[1, 1]]]]) }, t = tabela(b, new Map());
  // errou na prova no dia 1, acertou no simulado no dia 2 e mexeu em outra questao da prova no dia 3
  const prova = lida("P1", 2, [modo("aprendizagem"), resp(1, "E"), chave("CE"), ev("conferida", { questoes: [1] }, d(1)), resp(2, "E"), ev("conferida", { questoes: [2] }, d(3))]), sim = lida("sim", 1, [modo("simulado"), resp(1, "C"), ev("gabarito", { itens: itens("C") }, d(2)), ev("conclusao", { limiteSeq: 999, regra: 1 }, d(2))], true);
  for (const l of [[prova, sim], [sim, prova]]) { const q = situar(t, l), o = q.onde.get(0)!; assert.deepEqual([o.certas1, o.total1, o.certasR, o.totalR, o.vez.estado, o.c], [0, 1, 1, 1, "certa", "sim"]); assert.deepEqual(filtrar(t, q, { ...SEM_FILTRO, estado: "primeira" }).linhas, [0]); }
});
test("questão da pessoa que o acervo já tem aparece em Minhas provas e no nome da prova dela", () => {
  s = 0; const t = tabela({ acervo, proprias: [ind("a", 1, null, "h", 2020, 1), ind("a", 2, null, "w", 2020)], ks: new Map() }, new Map([["a", "Minha prova"]])), q = situar(t, []), so = (f: object, x = {}) => filtrar(t, q, { ...SEM_FILTRO, ...f }, x);
  assert.equal(so({ colecao: ["Minhas provas"] }).linhas.length, 2); assert.equal(so({ prova: ["Minha prova"] }).linhas.length, 2); assert.equal(opcoes(t, so({}), SEM_FILTRO, "colecao").find(([n]) => n === "Minhas provas")![1], 2); assert.equal(opcoes(t, so({}), SEM_FILTRO, "prova").find(([n]) => n === "Minha prova")![1], 2);
  assert.ok(so({}, { ocultas: new Set(["Concursos"]) }).linhas.includes(1), "esconder concursos não esconde a prova da pessoa");
});
test("filtros guardados estranhos não quebram e o sorteio não repete", () => {
  assert.deepEqual(lerFiltros({ materia: "x", banca: ["FGV", 3], estado: "zz", busca: 4 }), { ...SEM_FILTRO, banca: ["FGV"] }); assert.deepEqual(lerFiltros(null), SEM_FILTRO); const l = sortear([1, 2, 3, 4, 5], 3); assert.equal(new Set(l).size, 3); assert.equal(sortear([1, 2], 9).length, 2);
});
test("erro na lista entra na revisão e no desempenho, e concluir depois não recomeça o prazo", () => {
  s = 0; const e = [modo("aprendizagem"), ev("materias", { faixas: [{ nome: "Português", de: 1, ate: 2 }] }), resp(1, "A"), resp(2, "B"), ev("chave", { itens: itens("AAA") }), ev("conferida", { questoes: [1] }), ev("conferida", { questoes: [2] })];
  assert.deepEqual(agenda(cfg(3), e).map((r) => [r.questao, r.vence]), [[2, "2026-03-12"]]); const g = () => geral([{ sha: "a", config: cfg(3), eventos: e }]).find((x) => x.nome === "Português")!; assert.deepEqual([g().certas, g().total], [1, 2]);
  e.push(ev("gabarito", { itens: itens("AAA") }, "2026-03-20T12:00:00.000Z"), ev("conclusao", { limiteSeq: s - 1, regra: 1 }, "2026-03-20T12:00:00.000Z")); assert.deepEqual(agenda(cfg(3), e).map((r) => [r.questao, r.vence]), [[2, "2026-03-12"], [3, "2026-03-22"]]); assert.deepEqual([g().certas, g().total], [1, 2]);
  const dupla = geral([{ sha: "a", config: cfg(3), eventos: e, iguais: new Map([[1, "h"]]) }, { sha: "b", config: cfg(1), iguais: new Map([[1, "h"]]), eventos: [modo("aprendizagem"), resp(1, "A"), ev("chave", { itens: itens("A") }), ev("conferida", { questoes: [1] }, "2026-04-01T12:00:00.000Z")] }]).find((x) => x.nome === "Português")!; assert.deepEqual([dupla.total, dupla.repetidas], [2, 1]);
});
test("pacote numera em sequência, divide provas grandes e recusa erro", () => {
  const q = { enunciado: "Pergunta?", alternativas: ["a", "b", "c", "d"], gabarito: "b", materia: "Ética" }, p = lerPacote(JSON.stringify({ provas: [{ nome: "Um", ano: "2020", questoes: Array(301).fill(q) }, { nome: "Dois", questoes: [{ enunciado: "Certo?", alternativas: [], gabarito: null }] }] }));
  assert.deepEqual(p.map((x) => [x.nome, x.questoes.length, x.questoes[0].questao, x.alternativas, !!x.itens]), [["Um (parte 1)", 300, 1, "ABCD", true], ["Um (parte 2)", 1, 301, "ABCD", true], ["Dois", 1, 302, "CE", false]]); assert.equal(p[0].itens![0].gabarito, "B");
  assert.throws(() => lerPacote(JSON.stringify({ provas: [{ questoes: [{ ...q, gabarito: "E" }] }] })), /não existe/); assert.throws(() => lerPacote("{}"), /não tem provas/);
  assert.deepEqual(faixasDe([{ questao: 1, materia: "Português" }, { questao: 2, materia: "PORTUGUES" }, { questao: 3, materia: null }, { questao: 4, materia: "Português" }]), [{ nome: "Português", de: 1, ate: 2 }, { nome: "Português", de: 4, ate: 4 }]);
});

const alts = (t: string[]) => t.map((x, i) => `(${"ABCDE"[i]}) ${x}`);
test("numeração que recomeça não perde a primeira prova", () => {
  const q = (n: number, t: string) => [`Questão ${n} ${t}?`, ...alts(["um", "dois", "três", "quatro"]), ""], r = extrair([folha([...q(1, "Soma"), ...q(2, "Cor"), ...q(1, "Capital"), ...q(2, "Fruta"), ...q(3, "Rio")])]); assert.equal(r.recomeca, true); assert.deepEqual(r.questoes.map((x) => [x.questao, x.enunciado]), [[1, "Soma?"], [2, "Cor?"], [3, "Capital?"], [4, "Fruta?"], [5, "Rio?"]]);
});
test("quinta alternativa deslocada ou na mesma linha não vira parte da quarta", () => {
  const p = folha(["Questão 1 Assinale.", ...alts(["10", "20", "30", "40", "50"]), "Questão 2 Quanto?", "(A) 10", "(B) 20", "(C) 30", "(D) 40 (E) 50"]); p.itens[5].x += 16; assert.deepEqual(extrair([p]).questoes.map((q) => q.alternativas), [["10", "20", "30", "40", "50"], ["10", "20", "30", "40", "50"]]);
});
test("apoio na página anterior, número no alto da página e expoente de dois dígitos ficam certos", () => {
  const a = folha(["Leia o texto para responder às questões 1 a 2.", "A expansão das cidades provocou mudanças."], 1), q = (n: number, d: string) => [`Questão ${n} Considere a regra.`, `O prazo máximo é de ${d} dias.`, ...alts(["um", "dois", "três", "quatro"])], pg = (n: number, d: string, k: number): Pagina => { const f = folha(q(n, d), k); f.itens.forEach((i) => { i.y -= 190; }); return f; };
  const r = extrair([a, pg(1, "10", 2), pg(2, "30", 3), pg(3, "45", 4)]); assert.match(r.questoes[0].apoio ?? "", /expansão/); assert.equal(r.questoes[2].apoio, null); assert.deepEqual(r.questoes.map((x) => /(\d+) dias/.exec(x.enunciado)?.[1]), ["10", "30", "45"]);
  const e = folha(["Questão 1 Quanto vale 10", ...alts(["um", "dois", "três", "quatro"]), "Questão 2 E agora?", ...alts(["um", "dois", "três", "quatro"])]); const f = e.itens[0]; f.w = 120; e.itens.push({ t: "2", x: 170, y: f.y - 5, w: 4, h: 6 }, { t: "3", x: 174, y: f.y - 5, w: 4, h: 6 }); assert.equal(extrair([e]).questoes[0].enunciado, "Quanto vale 10²³");
});
test("item de certo ou errado que muda de página continua inteiro", () => {
  const r = extrair([folha(["Julgue os itens seguintes.", "1 A interpretação apresentada pelo autor é incompatível"], 1), folha(["com as informações contidas no texto original.", "2 O autor defende a descentralização.", "3 A soma de dois números pares é par."], 2)]); assert.equal(r.ce, true); assert.equal(r.questoes[0].enunciado, "A interpretação apresentada pelo autor é incompatível com as informações contidas no texto original."); assert.match(r.questoes[1].apoio ?? "", /Julgue/);
});
const temOab = (await import("node:fs")).existsSync(new URL("../src-tauri/acervo/oab.json", import.meta.url));
test("acervo da OAB: todas as questões têm quatro alternativas diferentes e gabarito", { skip: !temOab && "o pacote da OAB não é distribuído" }, async () => {
  const p = lerPacote((await import("node:fs")).readFileSync(new URL("../src-tauri/acervo/oab.json", import.meta.url), "utf8")); assert.ok(p.length >= 40); let n = 0;
  for (const x of p) { assert.equal(x.itens?.length, x.questoes.length, x.nome); assert.equal(x.alternativas, "ABCD"); for (const q of x.questoes) { n++; assert.equal(new Set(q.alternativas).size, 4, q.codigo ?? ""); assert.ok(!/\ufffd|\(C\) /.test(q.enunciado), q.codigo ?? ""); } } assert.ok(n > 3200);
});
test("provas começadas vêm antes; as outras do mesmo arquivo seguem a ordem do arquivo", () => {
  const p = (id: string, sha: string, primeira: number, respondidas = 0) => ({ caderno: { id, sha, respondidas, concluido: false, config: { primeira } }, eventos: [] }) as unknown as Lida;
  assert.deepEqual(emOrdem([p("c", "x", 201), p("m", "x", 101, 3), p("z", "y", 1), p("a", "x", 1)]).map((x) => x.caderno.id), ["m", "a", "c", "z"]);
});
