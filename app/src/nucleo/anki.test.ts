import assert from "node:assert/strict";
import { test } from "node:test";
import { strToU8, zipSync } from "fflate";
import initSqlJs from "sql.js";
import { criarApkg, criarTsv, LIMITES, lerApkg, lerTsv, semHtml } from "./anki.ts";

const SQL = await initSqlJs();
const cartoes = [{ id: "c0000000001", frente: "O que é <b>?\nsegunda linha", verso: "A & B", baralho: "Direito" }, { frente: "# \"aspas\"\ttab", verso: "v", baralho: "TI" }];

test("apkg: ida e volta preserva texto e baralho", () => {
  const lidos = lerApkg(SQL, criarApkg(SQL, cartoes));
  const linhas = (l: typeof lidos) => l.map((c) => [c.frente.replace("\t", " "), c.verso, c.baralho].join("|")).sort();
  assert.deepEqual(linhas(lidos), linhas(cartoes));
});
test("apkg: recusa arquivo invalido, formato novo e grande demais", () => {
  assert.throws(() => lerApkg(SQL, strToU8("nao e zip")), /válido/);
  assert.throws(() => lerApkg(SQL, zipSync({ media: strToU8("{}") })), /válido/);
  assert.throws(() => lerApkg(SQL, zipSync({ "collection.anki21b": strToU8("x"), "collection.anki2": strToU8("x") })), /formato novo/);
  assert.throws(() => lerApkg(SQL, zipSync({ "collection.anki2": strToU8("x".repeat(200)) })), /banco/);
  assert.throws(() => lerApkg(SQL, { length: LIMITES.arquivo + 1 } as Uint8Array), /50 MB/);
});
test("html alheio vira texto", () => {
  assert.equal(semHtml('<script>x()</script><p>a&nbsp;b</p><img src=x onerror=y>[sound:z.mp3]'), "a b");
});
test("tsv: ida e volta", () => {
  assert.deepEqual(lerTsv(criarTsv(cartoes)).map((c) => [c.frente, c.verso, c.baralho]), cartoes.map((c) => [c.frente, c.verso, c.baralho]));
  assert.throws(() => lerTsv("sem separador"), /frente e verso/);
});

test("apkg: progresso, revlog e etiquetas vao e voltam", async () => {
  const SQL = await initSqlJs(), agora = Date.now();
  const d = new Date(agora + 5 * 86400000), due = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const estado = { ivl: 7, due, reps: 2, lapses: 1, revisoes: [{ quando: "2026-12-01T12:00:00.000Z", nota: 1 as const, ivl: 1 }, { quando: "2026-12-02T12:00:00.000Z", nota: 3 as const, ivl: 7 }] };
  const lidos = lerApkg(SQL, criarApkg(SQL, [{ frente: "a", verso: "b", baralho: "Direito", tags: ["Direito Penal", "Direito Penal::Crimes"], estado }, { frente: "c", verso: "d", baralho: "Direito" }], agora)), c = lidos.find((x) => x.frente === "a")!, novo = lidos.find((x) => x.frente === "c")!;
  assert.deepEqual(c.estado, estado);
  assert.deepEqual(c.tags, ["Direito Penal", "Direito Penal::Crimes"]);
  assert.equal(novo.estado, undefined);
});
