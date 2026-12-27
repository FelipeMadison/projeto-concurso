// Provas da OAB como a versao 0.7.0 as guardou (mesmos identificadores), para as copias antigas continuarem juntando.
// Uso: node --no-warnings oab_legado.mjs oab.json saida.json
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { faixasDe, lerPacote } from "../src/nucleo/lista.ts";
const bruto = readFileSync(process.argv[2]), sha = createHash("sha256").update(bruto).digest("hex");
const fixo = (t) => { const h = createHash("sha256").update(t).digest("hex"); return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const sinal = (t, max) => t && [...t.normalize("NFC").replace(/[^\P{Cc}\n]/gu, " ")].slice(0, max).join("");
const limpa = (q) => ({ ...q, enunciado: sinal(q.enunciado, 30_000), apoio: sinal(q.apoio, 40_000), alternativas: q.alternativas.map((a) => sinal(a, 6000)), materia: sinal(q.materia, 300), assunto: sinal(q.assunto, 300), prova: sinal(q.prova, 300), orgao: sinal(q.orgao, 300), banca: sinal(q.banca, 300), codigo: sinal(q.codigo, 300) });
writeFileSync(process.argv[3], JSON.stringify(lerPacote(bruto.toString("utf8")).map((x, k) => {
  const ids = [0, 1, 2, 3, 4].map((n) => fixo(`${sha} ${k} ${n}`)), f = faixasDe(x.questoes);
  const eventos = [[ids[3], "modo", { modo: "aprendizagem", minutos: null, vista: false }], [ids[1], "questoes", { itens: x.questoes.map(limpa) }]]; if (f.length) eventos.push([ids[2], "materias", { faixas: f }]); if (x.itens) eventos.push([ids[4], "chave", { itens: x.itens }]);
  return { id: ids[0], sha, config: { nome: x.nome.slice(0, 120), primeira: x.questoes[0].questao, quantidade: x.questoes.length, alternativas: x.alternativas, descontoErro: x.alternativas === "CE" ? 1 : 0, anuladaPontua: true }, eventos };
})));
