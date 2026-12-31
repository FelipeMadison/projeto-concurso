import { useRef } from "react";
import { pedacos } from "../nucleo/marcaTexto.ts";

/** Enunciado com as palavras de pegadinha realcadas. Clicar numa palavra, ou selecionar um trecho, marca e desmarca. */
export function MarcaTexto({ texto, meus, mudar }: { texto: string; meus: Set<number>; mudar: (n: Set<number>) => void }) {
  const caixa = useRef<HTMLParagraphElement>(null);
  const soltar = (alvo: EventTarget) => {
    const s = getSelection(), n = new Set(meus), palavras = [...caixa.current!.querySelectorAll<HTMLElement>("[data-palavra]")];
    if (s && !s.isCollapsed) { for (const p of palavras) if (s.containsNode(p.firstChild!, true)) n.add(Number(p.dataset.palavra)); s.removeAllRanges(); }
    else { const p = (alvo as HTMLElement).closest<HTMLElement>("[data-palavra]"); if (!p) return; const i = Number(p.dataset.palavra); if (!n.delete(i)) n.add(i); }
    mudar(n);
  };
  return <p ref={caixa} className="enunciado marcavel" onMouseUp={(e) => soltar(e.target)}>{pedacos(texto, true, meus).map((p, i) => p.palavra === undefined ? p.t
    : <span key={i} data-palavra={p.palavra} className={p.meu ? "meu" : p.armadilha ? "armadilha" : undefined}>{p.t}</span>)}</p>;
}
