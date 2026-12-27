import assert from "node:assert/strict"; import { test } from "node:test";
import { chaveQuesito, guardarRascunho, largarRascunho, limparLinha, limparRedacao, limparTexto, problemaRedacao, rascunhos, acharArtigos, comparar, conferir, estimativa, estudados, linhasDe, marcar, notaCebraspe, paragrafosDe, redacoes, salvador, versoes } from "../src/nucleo/escrita.ts";
import type { Geral } from "../src/nucleo/tipos.ts";
const g = (seq: number, tipo: string, corpo: unknown) => ({ seq, id: `i${seq}`, criadoEm: `2026-12-2${seq}T10:00:00.000Z`, tipo, corpo }) as Geral;
test("linhas: paragrafo curto ocupa uma, vazio nenhuma e longo quebra por palavra", () => { assert.equal(linhasDe(""), 0); assert.equal(linhasDe("a\n\nb"), 2); assert.equal(linhasDe("palavra ".repeat(9).trim()), 1); assert.equal(linhasDe("palavra ".repeat(10).trim()), 2); assert.equal(paragrafosDe("a\n \nb ").length, 2); });
test("conferencia aponta limite, repeticao, paragrafo longo e copia do enunciado", () => {
  assert.deepEqual(conferir("", "x", 30), []); const l = conferir("sistema ".repeat(130), "outro assunto", 5); assert.equal(l.length, 4); assert.match(l[0], /limite/); assert.match(l[1], /12 linhas/); assert.match(l[3], /sistema \(130/);
  assert.match(conferir("Digo que a administração pública deve agir com transparência em todos os atos.", "A Administracao publica deve agir com transparencia em todos os atos praticados", 30)[0], /igual ao do enunciado/); assert.deepEqual(conferir("Um texto curto e próprio.", "Um texto", 30), []);
});
test("vale a ultima gravacao de cada redacao e a tirada da lista some", () => {
  const r = (redacao: string, x = {}) => ({ redacao, proposta: null, guia: "enem", tema: "t", texto: "a", linhas: 30, segundos: 0, notas: [], pronta: false, sim: true, ...x });
  const l = redacoes([g(1, "redacao", r("a")), g(2, "redacao", r("b")), g(3, "redacao", r("a", { texto: "novo", pronta: true })), g(4, "redacao", r("b", { sim: false }))]); assert.equal(l.length, 1); assert.equal(l[0].texto, "novo"); assert.equal(l[0].pronta, true);
  const e = estudados([g(1, "topico", { materia: "Física", topico: "Ondas", sim: true }), g(2, "topico", { materia: "Física", topico: "Calor", sim: true }), g(3, "topico", { materia: "Física", topico: "Ondas", sim: false })]); assert.deepEqual([...e.get("Física")!], ["Calor"]);
});
test("nota do Cebraspe desconta por linha e nao fica negativa", () => { assert.equal(notaCebraspe(20, 7, 28, 4), 19); assert.equal(notaCebraspe(1, 50, 10, 8), 0); assert.equal(notaCebraspe(10, 1, 0, 2), 0); });
test("texto de exemplo parte nos trechos anotados sem perder letra", () => { const p = marcar("um dois tres quatro", [{ trecho: "tres" }, { trecho: "um" }, { trecho: "fora" }]); assert.equal(p.map((x) => x.t).join(""), "um dois tres quatro"); assert.deepEqual(p.map((x) => x.n), [1, null, 0, null]); });
test("artigo se acha por numero ou por palavra", () => {
  const a: [string, string][] = [["T", "Art. 5º Todos são iguais."], ["T", "Art. 50. Outro."], ["T", "Art. 1.040. Publicado o acórdão."], ["T", "Art. 5º-A. Acrescido."], ["Saúde", "Art. 196. Direito de todos."]];
  assert.deepEqual(acharArtigos(a, "5"), [0, 3]); assert.deepEqual(acharArtigos(a, "art. 5º-A"), [3]); assert.deepEqual(acharArtigos(a, "1040"), [2]); assert.deepEqual(acharArtigos(a, "saude direito"), [4]); assert.deepEqual(acharArtigos(a, "nada"), []); assert.equal(acharArtigos(a, " ").length, 5);
});
const rd = (x = {}) => ({ redacao: "a", proposta: null, guia: "enem", tema: "t", texto: "", linhas: 30, segundos: 0, notas: [] as [string, number | null, number | null][], pronta: false, sim: true, ...x });
test("falha de gravacao repetida nao conta como salvo e tenta de novo", async () => {
  let cai = 2; const feitas: string[] = [];
  const s = salvador(rd(), async (x) => { if (cai-- > 0) throw new Error("disco cheio"); feitas.push(x.texto); }), x = rd({ texto: "um" });
  await assert.rejects(s.guardar(x), /disco/); assert.equal(s.devendo(x), true); await assert.rejects(s.guardar(x), /disco/); assert.equal(s.salvo().texto, ""); assert.equal(s.devendo(x), true);
  assert.equal(await s.guardar(x), true); assert.equal(s.devendo(x), false); assert.equal(await s.guardar(x), false); assert.deepEqual(feitas, ["um"]);
});
test("terminar que falhou continua devendo; retirada que falhou nao; texto apagado nao impede retirar", async () => {
  let cai = true; const s = salvador(rd({ texto: "um" }), async () => { if (cai) throw new Error("x"); });
  await assert.rejects(s.guardar(rd({ texto: "um", sim: false }))); assert.equal(s.devendo(rd({ texto: "um" })), false);
  await assert.rejects(s.guardar(rd({ texto: "um", pronta: true }))); assert.equal(s.devendo(rd({ texto: "um", pronta: true })), true);
  cai = false; assert.equal(await s.guardar(rd({ sim: false })), true); assert.equal(await s.guardar(rd({ texto: " " })), false);
});
test("gravacoes saem uma de cada vez, na ordem pedida", async () => {
  const feitas: string[] = []; const s = salvador(rd(), async (x) => { await new Promise((ok) => setTimeout(ok, x.texto === "um" ? 15 : 0)); feitas.push(x.texto); });
  await Promise.all([s.guardar(rd({ texto: "um" })), s.guardar(rd({ texto: "dois" }))]); assert.deepEqual(feitas, ["um", "dois"]); assert.equal(s.salvo().texto, "dois");
});
test("estimativa e parcial com 1 de 5 e so tem total com as cinco", () => {
  const c = ["a", "b", "c", "d", "e"];
  assert.deepEqual(estimativa(c, [["a", 160, 200]]), { feitas: 1, total: null }); assert.deepEqual(estimativa(c, [["a", null, 200], ["fora", 1, 1]]), { feitas: 0, total: null });
  assert.deepEqual(estimativa(c, c.map((x) => [x, 120, 200])), { feitas: 5, total: 600 }); assert.deepEqual(estimativa(c, c.map((x) => [x, 0, 200])), { feitas: 5, total: 0 });
});
test("tres versoes saem na ordem, com a primeira intacta", () => {
  const e = (seq: number, x: object) => g(seq, "redacao", rd(x));
  const l = [e(1, { texto: "pri" }), e(2, { texto: "primeira", pronta: true }), e(3, { texto: "primeira", pronta: true, notas: [["a", 120, 200]] }), e(4, { texto: "primeira" }), e(5, { texto: "segunda" }), e(6, { texto: "segunda", pronta: true }), g(7, "redacao", rd({ redacao: "b", texto: "outra", pronta: true })), e(8, { texto: "terceira", pronta: true }), e(9, { texto: "terceira" }), e(10, { texto: "terceira", pronta: true }), e(11, { texto: "rascunho" })];
  const v = versoes(l, "a"); assert.deepEqual(v.map((x) => x.texto), ["primeira", "segunda", "terceira"]); assert.deepEqual(v[0].notas, [["a", 120, 200]]); assert.equal(v[0].em, "2026-12-22T10:00:00.000Z"); assert.deepEqual(versoes(l, "nada"), []);
});
test("comparacao mostra paragrafo novo, retirado e alterado por palavra", () => {
  const r = comparar("A escola precisa de livros.\nParágrafo que vai embora daqui.\nFim igual.", "A escola pública precisa de bons livros.\nFim igual.\nUma conclusão totalmente nova.");
  assert.deepEqual(r.paragrafos.map((p) => p.tipo), ["mudou", "saiu", "igual", "entrou"]); assert.equal(r.grosso, false);
  assert.deepEqual(r.paragrafos[0].partes, [{ m: "=", t: "A escola" }, { m: "+", t: "pública" }, { m: "=", t: "precisa de" }, { m: "+", t: "bons" }, { m: "=", t: "livros." }]);
  assert.deepEqual(comparar("um dois três", "um duas três").paragrafos[0].partes.map((p) => p.m), ["=", "-", "+", "="]);
});
test("comparacao de paragrafo enorme desiste das palavras sem perder texto", () => {
  const a = Array.from({ length: 2500 }, (_, i) => `a${i % 7}`).join(" "), b = `x ${a.replace(/a1/g, "b1")} y`;
  const r = comparar(a, b); assert.equal(r.grosso, true); const de = (m: string) => r.paragrafos.flatMap((p) => p.partes).filter((p) => p.m !== m).map((p) => p.t).join(" "); assert.equal(de("+"), a); assert.equal(de("-"), b);
});

// o mesmo criterio de `texto` em src-tauri/src/lib.rs: nenhum controle alem de \n
const banco = (s: string) => ![...s].some((c) => /\p{Cc}/u.test(c) && c !== "\n");
const red = (redacao: string, x = {}) => ({ redacao, proposta: null, guia: "enem", tema: "t", texto: "a", linhas: 30, segundos: 0, notas: [] as [string, number | null, number | null][], pronta: false, sim: true, ...x });
const gaveta = (inicio: Record<string, string> = {}) => { const m = new Map(Object.entries(inicio)); return { m, get length() { return m.size; }, key: (i: number) => [...m.keys()][i] ?? null, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) }; };

test("limpador tira do tema e do texto o que o banco recusa", () => {
  assert.equal(limparLinha("Tema\tcom\u0002controle\r\nfim\u0085"), "Tema com controle  fim ");
  assert.equal(limparTexto("um\r\ndois\ttres\u0002\u007f\rfim\nç"), "um\ndois tresfim\nç");
  const r = limparRedacao(red("a", { tema: "x\ty", texto: "p\u0002\r\nq", notas: [["cri\tterio", 1, 1]], segundos: 400_000, linhas: 0 }));
  assert.ok(banco(r.tema) && banco(r.texto) && banco(r.notas[0][0]));
  assert.deepEqual([r.tema, r.texto, r.notas[0][0], r.segundos, r.linhas, Object.keys(r).length], ["x y", "p\nq", "cri terio", 360_000, null, 10]);
  assert.equal(chaveQuesito("a\tb"), "a b");
});
test("o que o banco recusaria por tamanho e avisado pelo nome do campo", () => {
  assert.equal(problemaRedacao(red("a")), "");
  assert.match(problemaRedacao(red("a", { tema: "x".repeat(12_001) })), /tema/i);
  assert.match(problemaRedacao(red("a", { texto: "x".repeat(30_001) })), /texto/i);
  assert.match(problemaRedacao(red("a", { notas: Array.from({ length: 21 }, (_, i) => [`${i}`, 1, 1]) })), /avaliação/i);
  assert.match(problemaRedacao(red("a", { notas: [["c", 1001, 1001]] })), /avaliação/i);
});
test("cada redacao tem o seu rascunho e a chave antiga continua sendo lida", () => {
  const g = gaveta({ "redacao-aberta": JSON.stringify(red("velha")), outra: "x", "redacao-aberta:ruim": "{" });
  guardarRascunho(g, red("a")); guardarRascunho(g, red("b", { texto: "de b" }));
  assert.deepEqual(rascunhos(g).map((r) => r.redacao).sort(), ["a", "b", "velha"]);
  largarRascunho(g, red("a")); assert.ok(g.m.has("redacao-aberta")); assert.deepEqual(rascunhos(g).map((r) => r.redacao).sort(), ["b", "velha"]);
  guardarRascunho(g, red("velha", { texto: "nova" })); assert.equal(rascunhos(g).find((r) => r.redacao === "velha")!.texto, "nova");
  largarRascunho(g, red("velha")); assert.ok(!g.m.has("redacao-aberta")); assert.deepEqual(rascunhos(g).map((r) => r.redacao), ["b"]);
});

test("redação que passa do tamanho em bytes que o banco aceita é avisada antes", () => {
  const r = { redacao: "r", proposta: null, guia: "enem", tema: "", texto: "€".repeat(30_000), linhas: 30, segundos: 0, notas: [], pronta: false, sim: true };
  assert.match(problemaRedacao(r), /tamanho/);
  assert.equal(problemaRedacao({ ...r, texto: "ã".repeat(30_000) }), "", "o que o banco aceita continua aceito");
});

test("rascunho recusado aberto na tela continua por gravar", async () => {
  let n = 0; const a = salvador({ texto: "t", sim: true }, async () => { n++; }, true);
  assert.equal(a.devendo(a.salvo()), true);
  assert.equal(await a.guardar(a.salvo()), true); assert.equal(n, 1);
  assert.equal(await a.guardar(a.salvo()), false);
});
