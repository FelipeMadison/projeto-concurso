import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOGO } from "../src/apoio/catalogoFontes.ts";
import { matrizQr, qrSvg, correcao } from "../src/apoio/qrSvg.ts";
import { atalhoProva, pedacos, pdfsDe } from "../src/nucleo/marcaTexto.ts";
import { porBloco, ondePerde, itensCirurgicos, type Falha } from "../src/nucleo/diagnosticoErro.ts";
import { exportarCartoes, exportarLei, linkCelular } from "../src/apoio/celular.ts";
import { lerCartoes, lerLei, lerSync } from "../mobile/logica.js";

test("catálogo: cobre as provas pedidas só com https de fonte oficial", () => {
  const texto = CATALOGO.map((f) => `${f.grupo} ${f.nome}`).join(" ");
  for (const s of ["CNU", "ENAM", "ENARE", "Enamed", "PND", "Polícia Federal", "Tribunais", "Bancos"]) assert.ok(texto.includes(s), s);
  for (const f of CATALOGO) assert.match(f.url, /^https:\/\/([\w-]+\.)*(gov\.br|jus\.br|org\.br|fgv\.br|com\.br)\//);
  assert.equal(new Set(CATALOGO.map((f) => f.nome)).size, CATALOGO.length);
});

test("QR: Reed-Solomon bate com o exemplo da norma, tamanho e padrões fixos", () => {
  // "HELLO WORLD" 1-M, palavras de dados e de correção conhecidas
  assert.deepEqual(correcao([32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17], 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
  const m = matrizQr("http://192.168.0.10:8080");
  assert.equal(m.length, 25);
  assert.ok(m[0].slice(0, 7).every(Boolean) && !m[1][1] && m[3][3]);
  assert.equal(matrizQr("x".repeat(200)).length, 57);
  assert.throws(() => matrizQr("x".repeat(300)));
  assert.match(qrSvg("abc"), /^<svg [^>]*viewBox="0 0 29 29"/);
});

test("marca-texto: armadilhas automáticas e palavras marcadas sem mudar o texto", () => {
  const texto = "Assinale a INCORRETA, exceto se não houver apenasmente.";
  const p = pedacos(texto, true, new Set([0]));
  assert.equal(p.map((x) => x.t).join(""), texto);
  assert.deepEqual(p.filter((x) => x.armadilha).map((x) => x.t), ["INCORRETA", "exceto", "não"]);
  assert.deepEqual(p.filter((x) => x.meu).map((x) => x.t), ["Assinale"]);
  assert.equal(pedacos(texto, false, new Set()).some((x) => x.armadilha), false);
});

test("atalhos do modo prova e filtro de PDFs soltos", () => {
  assert.deepEqual(["f", "r", "m", "ArrowLeft", "ArrowRight", "a"].map(atalhoProva), ["foco", "riscar", "revisar", "anterior", "proxima", null]);
  assert.deepEqual(pdfsDe(["C:\\a.PDF", "b.txt", "c.pdf"]), ["C:\\a.PDF", "c.pdf"]);
});

test("fadiga: aproveitamento e tempo por bloco, acusando queda no final", () => {
  const itens = Array.from({ length: 20 }, (_, i) => ({ questao: i + 1, situacao: i < 10 || i % 5 === 0 ? "acerto" : "erro" }));
  const tempos = new Map(itens.map((i) => [i.questao, i.questao <= 10 ? 60000 : 120000]));
  const b = porBloco([{ nome: "A", de: 1, ate: 10 }, { nome: "B", de: 11, ate: 20 }], itens, tempos);
  assert.deepEqual(b.map((x) => [x.nome, x.certas, x.total, x.tempoMedio, x.queda]), [["A", 10, 10, 60000, false], ["B", 2, 10, 120000, true]]);
  assert.equal(porBloco([], itens, tempos).length, 4);
  assert.equal(porBloco([], [], new Map()).length, 0);
});

test("diagnóstico: cruza matéria, motivo, certeza e tempo; caderno prioriza erro com certeza", () => {
  const f = (questao: number, materia: string, certeza: 1 | 3, ms: number, causa = "leitura"): Falha => ({ caderno: "p", questao, materia, causa, certeza, ms });
  const l = [f(1, "Direito", 1, 1000), f(2, "Direito", 1, 1000), f(3, "Português", 3, 9000, "confundi")];
  const g = ondePerde(l);
  assert.equal(g[0].materia, "Direito");
  assert.deepEqual([g[0].total, g[0].causa, g[0].certeza], [2, "leitura", 1]);
  assert.deepEqual(itensCirurgicos(l), [["p", 3], ["p", 1], ["p", 2]]);
  assert.deepEqual(ondePerde([]), []);
});

test("o que o computador exporta o celular lê", () => {
  const cartoes = exportarCartoes([{ id: "c0000000001", materia: "M", topico: "", frente: "f", verso: "v", nota: "n" }]);
  assert.deepEqual(lerCartoes(JSON.stringify(cartoes)).cartoes, [{ id: "c0000000001", materia: "M", frente: "f", verso: "v\n\nn" }]);
  const lei = exportarLei({ sigla: "CF", nome: "Constituição", artigos: [["Título I", "Art. 1º Texto"]] });
  assert.equal(lerLei(JSON.stringify(lei)).artigos[0][1], "Art. 1º Texto");
  const url = linkCelular({ api_url: "http://192.168.0.2:5000", token: "abc" });
  assert.deepEqual(lerSync(new URL(url).search), { url: "http://192.168.0.2:5000", token: "abc" });
});
