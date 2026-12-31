import test from "node:test";
import assert from "node:assert/strict";
import { aplicarRespostas, idDe, lerRespostas, questoesPara } from "../src/apoio/celular.ts";
import { criar, exportar, importar } from "../src/nucleo/cadernosFixos.ts";
// @ts-expect-error modulo do companheiro, em JavaScript puro
import * as celular from "../mobile/logica.js";
import type { Evento, Lida, Texto } from "../src/nucleo/tipos.ts";

const evento = (seq: number, id: string, tipo: string, corpo: unknown) => ({ seq, id, tipo, corpo, criadoEm: "2026-12-30 10:00:00" }) as Evento;
function banco(modo = "aprendizagem") {
  const eventos = [evento(1, "m", "modo", { modo, minutos: null, vista: false }), evento(2, "k", "chave", { total: 3, itens: [1, 2, 3].map((questao) => ({ questao, gabarito: "A", anulada: false })) })];
  const prova = { caderno: { id: "p1", sha: "", criadoEm: "2026-12-30", config: { nome: "Prova", primeira: 1, quantidade: 3, alternativas: "ABCDE" }, pagina: 1 }, eventos } as unknown as Lida;
  const gravacao = {
    prova: (c: string) => (c === "p1" ? prova : null), adotar: async () => {}, eventos: async () => [...eventos],
    registrar: async (id: string, _c: string, tipo: string, corpo: unknown) => { assert.ok(!eventos.some((e) => e.id === id), "id repetido"); eventos.push(evento(eventos.length + 1, id, tipo, corpo)); },
    mudou: () => {},
  };
  return { eventos, prova, gravacao };
}
const r = (numero: number, marcada: string, caderno = "p1") => ({ caderno, numero, marcada, em: "2026-12-30T11:00:00.000Z" });

test("exportacao leva o texto e o celular o le, sem atrapalhar a importacao no computador", async () => {
  const c = criar("c1", "Revisão", [["p1", 1], ["p1", 2]]), { prova } = banco();
  const q = await questoesPara(c, {
    prova: () => prova, doAcervo: () => false, textosDe: async () => [],
    textos: async () => [{ questao: 1, enunciado: "Julgue o item.", alternativas: [], ce: true, materia: "Português", assunto: "Crase", apoio: "Texto de apoio" } as unknown as Texto],
  });
  assert.equal(q.length, 1);
  assert.equal(q[0].gabarito, null, "questao nao conferida nao entrega o gabarito");
  const arquivo = exportar(c, q), lido = celular.lerCaderno(arquivo);
  assert.equal(lido.questoes["p1 1"].apoio, "Texto de apoio");
  assert.equal(lido.questoes["p1 1"].assunto, "Crase");
  assert.deepEqual(celular.opcoes(lido.questoes["p1 1"]).map((x: string[]) => x[0]), ["C", "E"]);
  assert.deepEqual(importar(arquivo, "c1"), c);
  const volta = celular.exportar(lido, { "p1 1": celular.responder(lido.questoes["p1 1"], "C", "2026-12-30T11:00:00.000Z") }, "2026-12-30T12:00:00.000Z");
  assert.deepEqual(lerRespostas(volta), [r(1, "C")]);
});

test("importar duas vezes nao duplica", async () => {
  const { eventos, gravacao } = banco();
  assert.deepEqual(await aplicarRespostas([r(1, "A"), r(2, "B"), r(9, "A"), r(1, "A", "sumida")], gravacao), { gravadas: 2, repetidas: 0, mantidas: 0, ignoradas: 2 });
  assert.equal(eventos.filter((e) => e.tipo === "resposta").length, 2);
  assert.equal(eventos.filter((e) => e.tipo === "conferida").length, 2);
  const total = eventos.length;
  assert.deepEqual(await aplicarRespostas([r(1, "A"), r(2, "B")], gravacao), { gravadas: 0, repetidas: 2, mantidas: 0, ignoradas: 0 });
  assert.equal(eventos.length, total);
});

test("questao ja conferida vira revisao; resposta guardada no computador fica; simulado aberto nao muda", async () => {
  const { eventos, gravacao } = banco();
  await aplicarRespostas([r(1, "A")], gravacao);
  await aplicarRespostas([r(1, "B")], gravacao);
  assert.equal(eventos.at(-1)!.tipo, "revisao");

  const t = banco("treinamento");
  t.eventos.push(evento(3, "x", "resposta", { questao: 1, letra: "B", confianca: null, pagina: 1 }));
  assert.deepEqual(await aplicarRespostas([r(1, "A")], t.gravacao), { gravadas: 0, repetidas: 0, mantidas: 1, ignoradas: 0 });

  const s = banco("simulado");
  assert.equal((await aplicarRespostas([r(1, "A")], s.gravacao)).ignoradas, 1);
  assert.equal(s.eventos.length, 2);
});

test("arquivo errado e recusado e o identificador e estavel", async () => {
  assert.throws(() => lerRespostas("{"), /incompleto/);
  assert.throws(() => lerRespostas('{"tipo":"caderno-fixo"}'), /respostas/);
  assert.throws(() => lerRespostas('{"tipo":"respostas-caderno","versao":1,"respostas":[]}'), /nenhuma/);
  assert.match(await idDe("resposta", r(1, "A")), /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
  assert.equal(await idDe("resposta", r(1, "A")), await idDe("resposta", r(1, "A")));
});
