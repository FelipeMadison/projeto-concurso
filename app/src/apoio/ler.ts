import * as pdfjs from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { api } from "./api.ts";
import { capa, extrair, type Lidas } from "../nucleo/extrair.ts";
import { paginasDe } from "../nucleo/paginas.ts";
pdfjs.GlobalWorkerOptions.workerSrc = worker;
const base = new URL("pdfjs/", document.baseURI).href;
export const abrirPdf = (data: Uint8Array) => pdfjs.getDocument({ data, cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/", wasmUrl: base + "wasm/", iccUrl: base + "iccs/" });
export const motivo = (e: unknown) => ((e as Error)?.name === "PasswordException" ? "Este PDF tem senha e não pode ser aberto aqui." : (e as Error)?.name === "LimitePdf" ? (e as Error).message : (e as Error)?.name === "AbortError" ? "Leitura cancelada." : typeof e === "string" ? e : "Não foi possível abrir este PDF.");

export type Lido = Lidas & { banca: string | null; ano: number | null; orgao: string | null; paginas: number; semTexto: boolean; texto: string };
/** Le o arquivo da biblioteca. Pacote de questoes volta como texto; PDF volta com as questoes encontradas. */
export async function lerArquivo(sha: string, nome: string, andou: (feitas: number, total: number) => void, sinal?: AbortSignal): Promise<{ pacote: string } | { pdf: Lido }> {
  const data = new Uint8Array(await api.pdf(sha)), inicio = new TextDecoder().decode(data.slice(0, 1024)); if (!inicio.includes("%PDF-")) return { pacote: new TextDecoder().decode(data) };
  const tarefa = abrirPdf(data);
  try { const doc = await tarefa.promise, pg = await paginasDe(doc, pdfjs.OPS, andou, sinal); return { pdf: { ...extrair(pg), ...capa(pg, nome), paginas: pg.length, semTexto: pg.reduce((n, p) => n + p.itens.length, 0) < pg.length * 5, texto: pg.flatMap((p) => p.itens.map((i) => i.t)).join("\n") } }; }
  finally { void tarefa.destroy(); }
}

// os ultimos arquivos ficam abertos: varias questoes da tela costumam vir da mesma prova
const abertos = new Map<string, { doc: Promise<pdfjs.PDFDocumentProxy>; fechar: () => void }>();
export function documento(sha: string) {
  let x = abertos.get(sha); abertos.delete(sha);
  if (!x) { let t: pdfjs.PDFDocumentLoadingTask | undefined; const doc = api.pdf(sha).then((d) => (t = abrirPdf(new Uint8Array(d))).promise); doc.catch(() => abertos.delete(sha)); x = { doc, fechar: () => void doc.catch(() => {}).then(() => t?.destroy()) }; }
  abertos.set(sha, x); if (abertos.size > 6) { const [k, velho] = abertos.entries().next().value!; abertos.delete(k); velho.fechar(); }
  return x.doc;
}
