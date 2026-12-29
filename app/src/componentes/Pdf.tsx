import { limitar } from "../nucleo/tela.ts";
import { useEffect, useRef, useState } from "react";
import type * as pdfjs from "pdfjs-dist";
import { abrirPdf, motivo } from "../apoio/ler.ts";
import { api } from "../apoio/api.ts";

/** Pagina com o gabarito da propria prova: muitos pares de numero e letra. */
export const temGabarito = (t: string) => /gabarito[^\p{L}\d]{0,20}(?:\d{1,3}\s*[-–.:)=]?\s*(?:[A-EX]|anulada)(?![\p{L}\d])[^\p{L}\d]*){3}/iu.test(t) || (t.match(/(?<![\d\p{L}])\d{1,3}\s*[-–.:)=]?\s*(?:[A-EX]|anulada)(?![\p{L}\d])/giu)?.length ?? 0) >= (/gabarito/i.test(t) ? 8 : 40);
/** `esconder`: antes de finalizar, a pagina do gabarito nao aparece. */
export function Pdf({ sha, pagina, mudar, esconder }: { sha: string; pagina: number; mudar: (p: number) => void; esconder?: boolean }) {
  const [doc, setDoc] = useState<pdfjs.PDFDocumentProxy | null>(null), [erro, setErro] = useState(""), [zoom, setZoom] = useState(1), [largura, setLargura] = useState(0), [fechada, setFechada] = useState(false), [noturno, setNoturno] = useState(false);
  const escuro = typeof document !== "undefined" && document.documentElement.dataset.tema === "escuro";
  const tela = useRef<HTMLCanvasElement>(null), area = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let vivo = true, tarefa: pdfjs.PDFDocumentLoadingTask | undefined; setDoc(null); setErro("");
    (async () => {
      try {
        const data = new Uint8Array(await api.pdf(sha)); if (!vivo) return;
        tarefa = abrirPdf(data);
        const d = await tarefa.promise; if (vivo) setDoc(d);
      } catch (e) { if (vivo) setErro(motivo(e)); }
    })();
    return () => { vivo = false; void tarefa?.destroy(); };
  }, [sha]);
  useEffect(() => { const o = new ResizeObserver(([e]) => setLargura(Math.floor(e.contentRect.width))); o.observe(area.current!); return () => o.disconnect(); }, []);
  const total = doc?.numPages ?? 0, p = Math.min(Math.max(1, pagina), total || pagina);
  useEffect(() => {
    if (!doc || !largura) return; let vivo = true, desenho: pdfjs.RenderTask | undefined;
    (async () => {
      try {
        const pg = await doc.getPage(p); if (!vivo) return;
        if (esconder) { const t = (await pg.getTextContent()).items.map((i) => ("str" in i ? i.str : "")).join(" "); if (!vivo) return; if (temGabarito(t)) { setFechada(true); setErro(""); if (tela.current) { tela.current.width = tela.current.height = 0; tela.current.dataset.pagina = String(p); } return; } }
        setFechada(false);
        const css = (largura / pg.getViewport({ scale: 1 }).width) * zoom, inteira = pg.getViewport({ scale: 1 }), vista = pg.getViewport({ scale: limitar(css * Math.min(devicePixelRatio, 2), inteira.width, inteira.height) });
        // desenha fora da tela e so entao troca, para nao piscar nem misturar paginas
        const c = document.createElement("canvas"); c.width = Math.floor(vista.width); c.height = Math.floor(vista.height);
        desenho = pg.render({ canvas: c, viewport: vista }); await desenho.promise; if (!vivo || !tela.current) return;
        const t = tela.current; t.width = c.width; t.height = c.height; t.style.width = `${Math.floor(largura * zoom)}px`; t.getContext("2d")!.drawImage(c, 0, 0); t.dataset.pagina = String(p); setErro("");
      } catch (e) { if (vivo && (e as Error)?.name !== "RenderingCancelledException") setErro("Não foi possível mostrar esta página."); }
    })();
    return () => { vivo = false; desenho?.cancel(); };
  }, [doc, p, largura, zoom, esconder]);
  useEffect(() => { area.current?.scrollTo(0, 0); }, [p]);
  const ir = (n: number) => { if (total && Number.isFinite(n)) mudar(Math.min(total, Math.max(1, Math.round(n)))); };
  const [campo, setCampo] = useState(String(p)); useEffect(() => setCampo(String(p)), [p]);
  const confirmar = () => { const n = Number(campo); setCampo(String(p)); if (campo.trim() && n !== p) ir(n); };
  return (
    <section className="pdf" aria-label="Prova em PDF" onKeyDown={(e) => { if (e.target instanceof HTMLInputElement) return; if (e.key === "PageDown") { e.preventDefault(); ir(p + 1); } if (e.key === "PageUp") { e.preventDefault(); ir(p - 1); } }}>
      <div className="barra">
        <button onClick={() => ir(p - 1)} disabled={!total || p <= 1}>Anterior</button>
        <label>Página <input type="number" min={1} max={total || 1} value={campo} onChange={(e) => setCampo(e.target.value)} onBlur={confirmar} onKeyDown={(e) => { if (e.key === "Enter") confirmar(); }} /> de {total || "…"}</label>
        <button onClick={() => ir(p + 1)} disabled={!total || p >= total}>Próxima</button>
        <span className="espaco" />
        {escuro && <button aria-pressed={noturno} onClick={() => setNoturno((v) => !v)}>Modo noturno</button>}
        <button aria-label="Diminuir a página" onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} disabled={zoom <= 0.5}>−</button>
        <output>{Math.round(zoom * 100)}%</output>
        <button aria-label="Aumentar a página" onClick={() => setZoom((z) => Math.min(3, z + 0.25))} disabled={zoom >= 3}>+</button>
      </div>
      {erro && <p role="alert" className="erro">{erro}</p>}
      {fechada && <p className="aviso" role="status">Esta página tem o gabarito. Ela aparece depois que você terminar.</p>}
      <div className="folha" ref={area} tabIndex={0} aria-label={`Página ${p}. Use Page Up e Page Down para trocar.`}><canvas ref={tela} className={escuro && noturno ? "noturno" : undefined} /></div>
    </section>
  );
}
