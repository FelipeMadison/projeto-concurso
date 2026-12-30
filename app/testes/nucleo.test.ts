import test from "node:test"; import assert from "node:assert/strict";
import { conferir, faixas, geral, igual, porMateria, SEM, wilson } from "../src/nucleo/materias.ts";
import { agenda, dia, grupo, repetidas } from "../src/nucleo/revisao.ts";
import { corrigir, respostas, resultados, tempos } from "../src/nucleo/estado.ts"; import { lerGabarito } from "../src/nucleo/gabarito.ts"; import { Cronometro } from "../src/nucleo/cronometro.ts"; import { Fila } from "../src/nucleo/fila.ts"; import type { Config, Evento } from "../src/nucleo/tipos.ts";
const c = (x: Partial<Config> = {}): Config => ({ nome: "p", primeira: 41, quantidade: 4, alternativas: "ABCDE", descontoErro: 0, anuladaPontua: true, ...x });
const ev = (l: [string, any][]) => l.map(([tipo, corpo], i) => ({ seq: i + 1, id: String(i), criadoEm: `2026-01-0${i + 1}`, tipo, corpo })) as Evento[];
const r = (questao: number, letra: string | null, pagina = 1) => ["resposta", { questao, letra, confianca: null, pagina }] as [string, any];
const g = (t: string, k = c()) => { const x = lerGabarito(t, k); if ("erro" in x) throw new Error(x.erro); return x.itens; };
test("prova que comeca na 41: indices e nota corretos", () => { const x = corrigir(c(), g("ABCD"), respostas(ev([r(41, "A"), r(42, "C"), r(44, "D", 9)]))); assert.deepEqual(x.itens.map((i) => i.situacao), ["acerto", "erro", "branco", "acerto"]); assert.equal(x.nota, 2); assert.equal(x.maximo, 4); assert.equal(x.itens[3].pagina, 9); });
test("marcar, trocar e limpar vira branco; vale a ordem de gravacao", () => { const e = ev([r(41, "A"), r(41, "B"), r(41, null)]); assert.equal(respostas(e).get(41)!.letra, null); assert.equal(respostas([...e].reverse()).get(41)!.letra, null); assert.equal(respostas(e, 2).get(41)!.letra, "B"); });
test("certo e errado com desconto, inclusive nota negativa", () => { const k = c({ alternativas: "CE", descontoErro: 1, quantidade: 3 }); assert.equal(corrigir(k, g("CCE", k), respostas(ev([r(41, "C"), r(42, "E"), r(43, "C")]))).nota, -1); });
test("anulada: com e sem ponto, e todas anuladas", () => { const a = respostas(ev([r(41, "B")])); assert.equal(corrigir(c(), g("XBCD"), a).nota, 1); const s = corrigir(c({ anuladaPontua: false }), g("XBCD"), a); assert.equal(s.nota, 0); assert.equal(s.maximo, 3); const t = corrigir(c(), g("XXXX"), a); assert.equal(t.nota, 4); assert.equal(t.contagem.anulada, 4); });
test("gabarito novo cria outra nota e preserva a antiga com as respostas congeladas", () => { const e = ev([r(41, "A"), ["gabarito", { itens: g("ABCD") }], ["conclusao", { limiteSeq: 1, regra: 1 }], ["gabarito", { itens: g("BBCD") }]]); const x = resultados(c(), e); assert.deepEqual(x.map((i) => i.nota), [1, 0]); assert.deepEqual(resultados(c(), [...e, { ...ev([r(42, "B")])[0], seq: 9 }]).map((i) => i.nota), [1, 0]); assert.deepEqual(resultados(c(), e.slice(0, 1)), []); });
test("gabarito sem definicao ou fora de ordem e recusado na correcao", () => { const i = g("ABCD"); assert.throws(() => corrigir(c(), [{ ...i[0], gabarito: null }, ...i.slice(1)], new Map())); assert.throws(() => corrigir(c(), [...i].reverse(), new Map())); assert.throws(() => corrigir(c(), i.slice(1), new Map())); });
test("todos os formatos aceitos dao o mesmo resultado", () => { const alvo = g("ABXD"); for (const t of ["abxd", "A B * D", "A,B,X,D", "A/B/X/D", "A\nB\nX\nD", "41-A 42-B 43-X 44-D", "41A 42B 43X 44D", "41.A; 42.B; 43.*; 44.D", "44 D\n43 X\n42 B\n41 A", "041: A\n042: B\n043: X\n044: D", "41) A 42) B 43) X 44) D", "41 – A 42 — B 43 - X 44-D", "41 42 43 44\nA B X D", "41\t42\r\nA\tB\r\n43\t44\r\nX\tD", "41 | A\n42 | B\n43 | X\n44 | D"]) assert.deepEqual(g(t), alvo, t); });
test("anulada por extenso no gabarito", () => { assert.deepEqual(g("41-A 42-B 43-Anulada 44-D"), g("41-A 42-B 43-X 44-D")); assert.deepEqual(g("A B ANULADO D"), g("ABXD")); });
test("certo e errado por extenso", () => { const k = c({ alternativas: "CE" }); assert.deepEqual(g("Certo Errado C X", k), g("CECX", k)); assert.deepEqual(g("41 Certo 42 Errado 43 C 44 X", k), g("C/E/C/X", k)); });
test("na duvida, recusa e explica", () => { for (const [t, m] of [["", /Cole/], ["ABC", /tem 3/], ["ABCDE", /tem 5/], ["ABCF", /44.*"F"/], ["41-A 42-B 43-C", /Faltam 1.*44/], ["41-A 41-A 42-B 43-C 44-D", /mais de uma vez/], ["40-A 41-A 42-B 43-C", /40 não faz parte/], ["41-A/B 42-B 43-C 44-D", /Não entendi/], ["Gabarito 41-A 42-B 43-C 44-D", /Não entendi/], ["41 42 43 44\nA B C", /4 números e 3/], ["41-A ... 44-D", /Não entendi/], ["41-A 42- 43-C 44-D", /Não entendi/], ["ABC?", /"\?"/], ["41-A 42-B CD", /Não entendi/], ["GABARITO", /tem 8/]] as [string, RegExp][]) { const x = lerGabarito(t, c()); assert.ok("erro" in x, t); assert.match(x.erro, m); } assert.ok("erro" in lerGabarito("ABCE", c({ alternativas: "CE" }))); });
const relogio = () => { let t = 0; const v: [number, number][] = []; return { v, anda: (ms: number) => (t += ms), agora: () => t, emitir: (q: number, ms: number) => v.push([q, ms]) }; };
test("tempo: troca, foco e parcial nao contam duas vezes", () => { const k = relogio(), x = new Cronometro(k.agora, k.emitir, 41); k.anda(1000); x.trocar(42); x.trocar(42); k.anda(500); x.parcial(); k.anda(500); x.focar(false); k.anda(9000); x.atividade(); x.focar(true); k.anda(100); x.parar(); k.anda(50); x.parcial(); assert.deepEqual(k.v, [[41, 1000], [42, 500], [42, 500], [42, 100]]); });
test("tempo: para depois de cinco minutos sem uso, com ou sem parciais", () => { for (const passo of [0, 30_000]) { const k = relogio(), x = new Cronometro(k.agora, k.emitir, 41); if (passo) for (let i = 0; i < 40; i++) { k.anda(passo); x.parcial(); } else k.anda(1_200_000); x.atividade(); k.anda(1000); x.parar(); assert.equal(k.v.reduce((s, [, ms]) => s + ms, 0), 301_000, `passo ${passo}`); } });
test("tempos somam por questao", () => assert.equal(tempos(ev([["tempo", { questao: 41, ms: 5 }], ["tempo", { questao: 41, ms: 7 }]])).get(41), 12));
test("fila: uma por vez, na ordem, e repete a que falhou", async () => { const feito: number[] = [], est: string[] = []; let ativos = 0, falha = 1; const f = new Fila((e) => est.push(e)); const t = (n: number) => () => new Promise<number>((ok, no) => { assert.equal(ativos++, 0); setTimeout(() => { ativos--; if (n === 2 && falha-- > 0) return no(new Error("disco")); feito.push(n); ok(n); }, 6 - n); });
  const p = [1, 2, 3].map((n) => f.por(t(n))); for (let i = 0; i < 200 && f.estado !== "falhou"; i++) await new Promise((ok) => setTimeout(ok, 10)); assert.equal(f.estado, "falhou"); assert.match(f.motivo, /disco/); assert.deepEqual(feito, [1]); await assert.rejects(f.vazia(), /disco/); void f.andar(); const v = f.vazia(); assert.deepEqual(await Promise.all(p), [1, 2, 3]); await v; assert.deepEqual(feito, [1, 2, 3]); assert.equal(est.at(-1), "salvo"); });
test("fila: o que e opcional falha sem segurar as respostas; quem espera e avisado", async () => { const f = new Fila(() => {}), feito: string[] = []; const a = f.por(async () => { throw "nao"; }, true), b = f.por(async () => { feito.push("b"); }); await assert.rejects(a, (e) => e === "nao"); await b; await f.vazia(); assert.equal(f.estado, "salvo"); let ruim = true; void f.por(async () => { if (ruim) throw "disco"; feito.push("c"); }); await assert.rejects(f.vazia(), (e) => e === "disco"); ruim = false; void f.andar(); await f.vazia(); assert.deepEqual(feito, ["b", "c"]); });
test("tempo: parado so volta com continuar, mesmo mudando o foco", () => { const k = relogio(), x = new Cronometro(k.agora, k.emitir, 41); k.anda(100); x.parar(); x.focar(false); k.anda(100); x.focar(true); x.atividade(); x.trocar(42); k.anda(100); x.continuar(); k.anda(7); x.parar(); x.parar(); assert.deepEqual(k.v, [[41, 100], [42, 7]]); });
test("gabarito enorme ou cheio de espacos nao trava", () => { const t = performance.now(); assert.ok("erro" in lerGabarito("41" + " ".repeat(19_000) + "?", c())); assert.ok("erro" in lerGabarito("1 ".repeat(9_000) + "?", c())); assert.ok("erro" in lerGabarito("A".repeat(50_000), c())); assert.ok(performance.now() - t < 500); });

const cr = c({ primeira: 1, quantidade: 4 });
const seqd = (l: [string, any, string][]) => l.map(([tipo, corpo, criadoEm], i) => ({ seq: i + 1, id: String(i), criadoEm, tipo, corpo })) as Evento[];
const chave = (s: string) => ({ itens: [...s].map((x, i) => ({ questao: i + 1, gabarito: x === "X" ? null : x, anulada: x === "X" })) });
const em = (d: number, h = 12) => new Date(2026, 0, d, h).toISOString(), rev = (questao: number, letra: string | null, d: number, pagina = 9): [string, any, string] => ["revisao", { questao, letra, pagina }, em(d)];
const base = (g = "ABCD"): [string, any, string][] => [["resposta", { questao: 1, letra: "A", confianca: null, pagina: 2 }, em(1)], ["resposta", { questao: 2, letra: "C", confianca: null, pagina: 3 }, em(1)], ["gabarito", chave(g), em(1)], ["conclusao", { limiteSeq: 2, regra: 1 }, em(1)]];
const vence = (l: [string, any, string][], q: number) => agenda(cr, seqd(l)).find((x) => x.questao === q)?.vence;

test("revisao: entram erros e brancos, com pagina de partida", () => {
  assert.deepEqual(agenda(cr, seqd(base())), [{ questao: 2, vence: "2026-01-03", pagina: 3, marcada: "C", gabarito: "B" }, { questao: 3, vence: "2026-01-03", pagina: 3, marcada: null, gabarito: "C" }, { questao: 4, vence: "2026-01-03", pagina: 3, marcada: null, gabarito: "D" }]);
  assert.deepEqual(agenda(cr, seqd(base("ACXX"))), []); assert.deepEqual(agenda(cr, seqd(base().slice(0, 2))), []);
});
test("revisao: 2, 7 e 21 dias contados da tentativa; erro e nao sei recomecam; tres acertos encerram", () => {
  const a = [...base(), rev(2, "B", 10)]; assert.equal(vence(a, 2), "2026-01-17"); assert.equal(agenda(cr, seqd(a))[0].pagina, 9);
  a.push(rev(2, "B", 17)); assert.equal(vence(a, 2), "2026-02-07"); assert.equal(vence([...a, rev(2, "A", 20)], 2), "2026-01-22"); assert.equal(vence([...a, rev(2, null, 20)], 2), "2026-01-22");
  a.push(rev(2, "B", 28)); assert.equal(vence(a, 2), "2026-02-07"); // antes do prazo, o acerto nao adianta nada
  a.push(["revisao", { questao: 2, letra: "B", pagina: 9 }, "2026-02-07T15:00:00.000Z"]); assert.equal(vence(a, 2), null); assert.equal(vence(a, 3), "2026-01-03"); assert.deepEqual(repetidas(cr, seqd(a)), { total: 4, certas: 4 });
  a.push(["revisao", { questao: 2, letra: "A", pagina: 9 }, "2026-03-01T15:00:00.000Z"]); assert.equal(vence(a, 2), "2026-03-03"); // saiu da revisao, errou depois: volta
  assert.equal(vence(base(), 1), undefined); assert.equal(vence([...base(), rev(1, "D", 10)], 1), "2026-01-12"); // acertou na prova e errou ao refazer
});
test("revisao: letra certa que muda recomeca so aquela questao", () => {
  const erros = [rev(2, "D", 3), rev(2, "D", 5), rev(2, "D", 7), rev(3, "C", 7)], novo: [string, any, string] = ["gabarito", chave("ADCD"), em(8)];
  assert.equal(vence([...base(), ...erros, novo], 2), "2026-01-10"); assert.equal(vence([...base(), ...erros, novo], 3), "2026-01-14");
  assert.equal(vence([...base(), ["gabarito", chave("BBCD"), em(8)]], 1), "2026-01-10"); assert.equal(vence([...base(), ...erros, ["gabarito", chave("AXCD"), em(8)]], 2), undefined);
  assert.equal(resultados(cr, seqd([...base(), ...erros]))[0].nota, 1);
});
test("dia: usa o calendario local, vira mes e ano", () => { assert.equal(dia(new Date(2026, 11, 31, 23, 59), 2), "2027-01-02"); assert.equal(dia(new Date(2026, 0, 1, 0, 1)), "2026-01-01"); });
test("grupo: dez por vez, junta por prova, nada se perde nem se repete", () => {
  const l = Array.from({ length: 23 }, (_, i) => ({ caderno: { id: i % 2 ? "x" : "y" }, questao: 50 - i })), v = [0, 1, 2, 3].map((k) => grupo(l, k));
  assert.deepEqual(v.map((x) => x.length), [10, 10, 3, 0]); assert.equal(new Set(v.flat()).size, 23); assert.deepEqual(v[0].map((x) => x.caderno.id + x.questao), ["y42", "y44", "y46", "y48", "y50", "x41", "x43", "x45", "x47", "x49"]);
});

const li = (nome: string, de: string | number, ate: string | number) => ({ nome, de: String(de), ate: String(ate) }), c10 = c({ primeira: 1, quantidade: 10 });
test("materias: confere, limpa e ordena; na duvida explica", () => {
  assert.deepEqual(conferir(c10, [li(" Direito   Penal ", 6, 10), li("", "", ""), li("Português", 1, 3)]), { faixas: [{ nome: "Português", de: 1, ate: 3 }, { nome: "Direito Penal", de: 6, ate: 10 }] }); assert.deepEqual(conferir(c10, []), { faixas: [] });
  for (const [l, m] of [[[li("", 1, 2)], /nome/], [[li("A", "", 2)], /primeira/], [[li("A", "1.5", 2)], /primeira/], [[li("A", 0, 2)], /1 a 10/], [[li("A", 9, 11)], /1 a 10/], [[li("A", 5, 4)], /1 a 10/], [[li("A", 1, 5), li("B", 5, 6)], /questão 5/], [[li("sem  MATERIA", 1, 2)], /sobram/], [[li("x".repeat(61), 1, 2)], /60/]] as const) { const r = conferir(c10, [...l]); assert.ok("erro" in r && m.test(r.erro), JSON.stringify(r)); }
  assert.equal(igual(" PORTUGUÊS "), igual("portugues"));
});
const caderno = (respostas: string, gab: string, dia: number, mat: [string, number, number][], extra: [string, any, string][] = [], seq0 = 0) => {
  const n = gab.length, l: [string, any, string][] = [...respostas].map((x, i) => ["resposta", { questao: i + 1, letra: x === "-" ? null : x, confianca: null, pagina: 1 }, em(dia)]);
  l.push(["gabarito", chave(gab), em(dia)], ["conclusao", { limiteSeq: seq0 + n, regra: 1 }, em(dia)], ["materias", { faixas: mat.map(([nome, de, ate]) => ({ nome, de, ate })) }, em(dia)], ...extra);
  return { config: c({ primeira: 1, quantidade: n }), eventos: seqd(l).map((e) => ({ ...e, seq: e.seq + seq0 })) };
};
test("materias na prova: soma faixas do mesmo nome, separa a sobra e segue o gabarito escolhido", () => {
  const k = caderno("AB-DE", "ABCXA", 1, [["Lei", 1, 1], ["LEI", 3, 4]]), r = resultados(k.config, k.eventos)[0];
  assert.deepEqual(porMateria(faixas(k.eventos), r), [{ nome: "Lei", acerto: 1, erro: 0, branco: 1, anulada: 1 }, { nome: SEM, acerto: 1, erro: 1, branco: 0, anulada: 0 }]); assert.deepEqual(porMateria([], r), []);
  assert.deepEqual(faixas([...k.eventos, { seq: 99, id: "z", criadoEm: em(2), tipo: "materias", corpo: { faixas: [] } }]), []);
});
test("materias no geral: inedita e so a primeira vez, por data e nao por numero; anulada tambem foi vista", () => {
  const p1 = { sha: "a", ...caderno("AAAAAAAAB", "AAAAAAAAX", 1, [], [rev(8, "A", 5), rev(9, "A", 5)], 100) }, p2 = { sha: "a", ...caderno("BBBBBBBBA", "AAAAAAAAA", 2, [["Língua Portuguesa", 1, 9]]) }, p3 = { sha: "b", ...caderno("AB", "AA", 3, [["lingua portuguesa", 1, 1]]) };
  for (const l of [[p1, p2, p3], [p3, p2, p1]]) assert.deepEqual(geral(l), [{ nome: "Língua Portuguesa", certas: 9, total: 9, repetidasCertas: 2, repetidas: 10, margem: wilson(9, 9) }, { nome: SEM, certas: 0, total: 1, repetidasCertas: 0, repetidas: 0, margem: null }]);
});
test("materias no geral: pior primeiro, poucas questoes depois, sem materia no fim; prova aberta fica fora", () => {
  const p = { sha: "a", ...caderno("A".repeat(8) + "AAAABBBB" + "BB" + "B", "A".repeat(19), 1, [["Boa", 1, 8], ["Ruim", 9, 16], ["Curta", 17, 18]]) }; assert.deepEqual(geral([p]).map((x) => [x.nome, x.margem !== null]), [["Ruim", true], ["Boa", true], ["Curta", false], [SEM, false]]);
  assert.deepEqual(geral([{ ...p, eventos: p.eventos.filter((e) => e.tipo !== "conclusao") }]), []);
  const [a, b] = wilson(5, 10); assert.ok(Math.abs(a - 0.2366) < 1e-3 && Math.abs(b - 0.7634) < 1e-3); assert.ok(wilson(0, 8)[0] === 0 && wilson(8, 8)[1] === 1);
});
