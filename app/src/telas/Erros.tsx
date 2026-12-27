import { useRef, useState } from "react";
import { CAUSAS, hipotese, PROXIMO, relatos } from "../nucleo/diagnostico.ts";
import { jaVistas, resultados, type Resultado } from "../nucleo/estado.ts";
import type { Causa, Lida, Relato } from "../nucleo/tipos.ts";

/** Hipotese do aplicativo e relato da pessoa ficam separados; o relato e sempre opcional. */
export function PorQue({ i, atual, salvar }: { i: Resultado["itens"][number]; atual: Relato | undefined; salvar: (r: Relato, id: string) => Promise<void> }) {
  const [causa, setCausa] = useState<Causa | "">(atual?.causa ?? ""), [texto, setTexto] = useState(atual?.texto ?? ""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), id = useRef(crypto.randomUUID());
  const h = hipotese(i), igual = (atual?.causa ?? "") === causa && (atual?.texto ?? "") === texto.trim(), mudou = () => { id.current = crypto.randomUUID(); setErro(""); };
  return (
    <details className="porque"><summary>{atual?.causa ? CAUSAS.find(([c]) => c === atual.causa)![1] : atual?.texto ? "Sua anotação" : i.situacao === "acerto" ? "Anotar" : "O que houve?"}</summary>
      <form onSubmit={async (e) => { e.preventDefault(); if (ocupado) return; setOcupado(true); setErro(""); try { await salvar({ questao: i.questao, causa: causa || null, texto: texto.trim() || null, certa: i.gabarito! }, id.current); id.current = crypto.randomUUID(); } catch (x) { setErro(String(x)); } setOcupado(false); }}>
        {h && <p className="suave">Palpite do aplicativo: {h}</p>}
        <label className="campo">Motivo<select value={causa} onChange={(e) => { mudou(); setCausa(e.target.value as Causa | ""); }}><option value="">Prefiro não dizer</option>{CAUSAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
        <label className="campo">Anotação (opcional)<textarea rows={2} maxLength={300} value={texto} onChange={(e) => { mudou(); setTexto(e.target.value); }} /></label>
        {causa && PROXIMO[causa] && <p className="suave">{PROXIMO[causa]}</p>}
        {erro && <p role="alert" className="erro">{erro}</p>}
        <button disabled={ocupado || igual}>Salvar</button>
      </form>
    </details>);
}

export function Motivos({ provas }: { provas: Lida[] }) {
  const n = new Map<Causa, number>();
  for (const p of provas) { const itens = resultados(p.caderno.config, p.eventos).at(-1)?.itens ?? [...jaVistas(p.eventos).values()]; for (const x of relatos(p.eventos, { itens }).values()) if (x.causa) n.set(x.causa, (n.get(x.causa) ?? 0) + 1); }
  if (!n.size) return null;
  return (
    <section className="cartao"><h2>Motivos que você apontou</h2>
      <table className="tabela esquerda"><thead><tr><th scope="col">Motivo</th><th scope="col">Questões</th><th scope="col">O que ajuda</th></tr></thead>
        <tbody>{CAUSAS.filter(([c]) => n.has(c)).sort((a, b) => n.get(b[0])! - n.get(a[0])!).map(([c, t]) => <tr key={c}><th scope="row">{t}</th><td>{n.get(c)}</td><td>{PROXIMO[c]}</td></tr>)}</tbody></table>
    </section>);
}
