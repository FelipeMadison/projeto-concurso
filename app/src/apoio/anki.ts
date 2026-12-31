import { criarApkg, criarTsv, LIMITES, lerApkg, lerTsv, type CartaoAnki } from "../nucleo/anki.ts";

/** O SQLite em WebAssembly so e carregado quando alguem importa ou exporta um .apkg. */
async function sqlite() {
  const [m, w] = await Promise.all([import("sql.js"), import("sql.js/dist/sql-wasm.wasm?url")]);
  return m.default({ locateFile: () => w.default });
}
export function baixar(nome: string, dados: BlobPart, tipo: string) {
  const a = document.createElement("a"), url = URL.createObjectURL(new Blob([dados], { type: tipo }));
  a.href = url; a.download = nome; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function exportar(cartoes: CartaoAnki[], formato: "apkg" | "txt") {
  if (formato === "txt") baixar("meus-cartoes.txt", criarTsv(cartoes), "text/tab-separated-values;charset=utf-8");
  else baixar("meus-cartoes.apkg", criarApkg(await sqlite(), cartoes) as Uint8Array<ArrayBuffer>, "application/octet-stream");
}
export async function lerArquivoAnki(arquivo: File): Promise<CartaoAnki[]> {
  if (arquivo.size > LIMITES.arquivo) throw new Error("O arquivo passa de 50 MB.");
  if (!/\.apkg$/i.test(arquivo.name)) return lerTsv(await arquivo.text());
  return lerApkg(await sqlite(), new Uint8Array(await arquivo.arrayBuffer()));
}
