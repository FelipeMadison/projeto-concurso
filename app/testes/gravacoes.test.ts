import { test } from "node:test";
import assert from "node:assert/strict";
import { gravacoes, identidade } from "../src/nucleo/gravacoes.ts";

const falha = () => Promise.reject(new Error("disco"));
const certa = () => Promise.resolve(1);

test("falha nao resolvida impede instalar, e a gravacao certa do mesmo registro resolve", async () => {
  const g = gravacoes();
  await assert.rejects(g.grava("redacao a", falha));
  assert.equal(await g.fechar(), false);
  assert.equal(await g.tudoGravado(), true, "fechar a janela continua como antes");
  await g.grava("redacao b", certa);
  assert.equal(await g.fechar(), false);
  await g.grava("redacao a", certa);
  assert.equal(await g.fechar(), true);
});

test("gravacao que falha durante a espera conta", async () => {
  const g = gravacoes(); const p = g.grava("x", () => new Promise((_, no) => setTimeout(() => no(new Error("tarde")), 10))); p.catch(() => {});
  assert.equal(await g.fechar(), false);
});

test("depois de fechado, nada novo e gravado ate reabrir", async () => {
  const g = gravacoes(); let chamadas = 0; const f = () => { chamadas++; return certa(); };
  assert.equal(await g.fechar(), true);
  await assert.rejects(g.grava("x", f), /atualiza/i); await assert.rejects(g.grava(null, f));
  assert.equal(chamadas, 0);
  g.abrir(); await g.grava("x", f); assert.equal(chamadas, 1);
});

test("identidade ignora o que muda de uma gravacao para a outra", () => {
  assert.equal(identidade({ redacao: "r1", texto: "a", sim: true }), identidade({ redacao: "r1", texto: "b", sim: true }));
  assert.notEqual(identidade({ redacao: "r1" }), identidade({ redacao: "r2" }));
  assert.notEqual(identidade({ edital: "e", topico: "t", etapa: "teoria", feito: true }), identidade({ edital: "e", topico: "t", etapa: "revisao", feito: true }));
});
