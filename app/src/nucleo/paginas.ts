import type { Pagina, Pedaco } from "./extrair.ts";
type M = [number, number, number, number, number, number];
type Item = { str?: string; transform?: number[]; width?: number; height?: number };
type Pg = { getViewport(o: { scale: number }): { width: number; height: number; transform: number[] }; getTextContent(): Promise<{ items: unknown[] }>; getOperatorList(): Promise<{ fnArray: number[]; argsArray: unknown[] }>; cleanup(): unknown };
export type Doc = { numPages: number; getPage(n: number): Promise<unknown> };
const vezes = (a: number[], b: number[]): M => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];

/** Uma prova nao chega perto disso: acima, a leitura so travaria o aplicativo. */
export const MAX_PAGINAS = 600;
/** Texto com posicao e lugar das imagens. Imagem que se repete em varias paginas e logotipo, nao figura de questao. */
export async function paginasDe(doc: Doc, OPS: Record<string, number>, andou: (feitas: number, total: number) => void = () => {}, sinal?: AbortSignal): Promise<Pagina[]> {
  if (doc.numPages > MAX_PAGINAS) throw Object.assign(new Error(`Este PDF tem ${doc.numPages} páginas. O limite é ${MAX_PAGINAS}: divida o arquivo e tente de novo.`), { name: "LimitePdf" });
  const saida: Pagina[] = [], imagem = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintImageXObjectRepeat].filter((x) => x !== undefined));
  for (let n = 1; n <= doc.numPages; n++) {
    sinal?.throwIfAborted();
    const p = (await doc.getPage(n)) as Pg, v = p.getViewport({ scale: 1 }), base = v.transform, itens: Pedaco[] = [], imagens: Pagina["imagens"] = [];
    for (const i of (await p.getTextContent()).items as Item[]) {
      if (!i.str?.trim() || !i.transform) continue; const m = vezes(base, i.transform), h = Math.hypot(m[2], m[3]); if (Math.abs(m[1]) > Math.abs(m[0]) * 0.1 || m[0] <= 0) continue; // texto virado: margem ou marca-d'agua
      itens.push({ t: i.str, x: m[4], y: m[5], w: i.width ?? 0, h });
    }
    const o = await p.getOperatorList(), pilha: M[] = []; let c = base as M;
    o.fnArray.forEach((f, k) => {
      const a = o.argsArray[k] as unknown[];
      if (f === OPS.save) pilha.push(c); else if (f === OPS.restore) c = pilha.pop() ?? c; else if (f === OPS.transform) c = vezes(c, (a.length === 1 ? a[0] : a) as number[]);
      else if (f === OPS.paintFormXObjectBegin) { pilha.push(c); if (a?.[0]) c = vezes(c, a[0] as number[]); } else if (f === OPS.paintFormXObjectEnd) c = pilha.pop() ?? c;
      else if (imagem.has(f)) { const xs = [c[4], c[4] + c[0], c[4] + c[2], c[4] + c[0] + c[2]], ys = [c[5], c[5] + c[1], c[5] + c[3], c[5] + c[1] + c[3]], x = Math.min(...xs), y = Math.min(...ys); imagens.push([x, y, Math.max(...xs) - x, Math.max(...ys) - y]); }
    });
    saida.push({ n, largura: v.width, altura: v.height, itens, imagens }); p.cleanup(); andou(n, doc.numPages);
  }
  const vezesVista = new Map<string, number>(), ch = (r: number[]) => r.map((x) => Math.round(x / 3)).join(); for (const p of saida) for (const k of new Set(p.imagens.map(ch))) vezesVista.set(k, (vezesVista.get(k) ?? 0) + 1);
  for (const p of saida) p.imagens = p.imagens.filter((r) => r[2] < p.largura * 0.95 && (saida.length < 3 || vezesVista.get(ch(r))! < 3 || (r[1] > p.altura * 0.1 && r[1] + r[3] < p.altura * 0.9 && vezesVista.get(ch(r))! < saida.length / 2))); // logotipo: na margem, ou em metade das paginas
  return saida;
}
