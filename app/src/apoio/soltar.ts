/** Arquivos soltos na janela. No aplicativo, o Tauri entrega os caminhos; no navegador, so os arquivos do HTML5. */
import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { pdfsDe } from "../nucleo/marcaTexto.ts";
import type { Importados } from "./api.ts";

export const noAplicativo = () => isTauri();
/** Escuta o arrastar do Tauri e devolve como parar de escutar. Fora do aplicativo nao faz nada. */
export function ondeSoltar(sobre: (v: boolean) => void, soltou: (caminhos: string[]) => void): () => void {
  if (!isTauri()) return () => {};
  const j = Promise.all([
    listen("tauri://drag-enter", () => sobre(true)),
    listen("tauri://drag-leave", () => sobre(false)),
    listen<{ paths: string[] }>("tauri://drag-drop", (e) => { sobre(false); soltou(e.payload.paths); }),
  ]);
  return () => void j.then((l) => l.forEach((f) => f()));
}
export async function importarSoltos(caminhos: string[]): Promise<Importados> {
  const pdfs = pdfsDe(caminhos);
  if (!pdfs.length) throw new Error("Solte arquivos PDF.");
  try { return await invoke<Importados>("importar_caminhos", { caminhos: pdfs }); }
  catch (e) {
    if (!/not found/i.test(String(e))) throw e;
    throw new Error("Esta versão ainda não adiciona arquivos soltos. Use o botão “Adicionar provas”.");
  }
}
