import { useMemo, useState } from "react";
import { chaveQuesito, comparar, estimativa, type Guardada, linhasDe, palavrasDe, type Parte } from "../nucleo/escrita.ts";
import "../estilos/versoes.css";

const TIPO = { igual: "Parágrafo sem mudança", saiu: "Parágrafo retirado", entrou: "Parágrafo novo", mudou: "Parágrafo alterado" };
const quando = (v: Guardada) => new Date(v.em).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
function Pedaco({ p }: { p: Parte }) {
  if (p.m === "-") return <del><span className="oculto">Saiu: </span>{p.t}<span className="oculto"> (fim do que saiu)</span></del>;
  if (p.m === "+") return <ins><span className="oculto">Entrou: </span>{p.t}<span className="oculto"> (fim do que entrou)</span></ins>;
  return <>{p.t}</>;
}

/** `quesitos` da os rotulos da avaliacao; `enem` sao as competencias, quando a soma se aplica. */
export function Versoes({ l, quesitos, enem }: { l: Guardada[]; quesitos: [string, [number, string][]][]; enem: string[] | null }) {
  const [a, setA] = useState(l.length - 2), [b, setB] = useState(l.length - 1), de = Math.min(a, b), ate = Math.max(a, b);
  const c = useMemo(() => comparar(l[de].texto, l[ate].texto), [l[de].texto, l[ate].texto]);
  const escolha = (rotulo: string, v: number, mudar: (i: number) => void) => <label className="campo">{rotulo}<select value={v} onChange={(x) => mudar(Number(x.target.value))}>{l.map((x, i) => <option key={x.em + i} value={i}>{i + 1}ª versão · {quando(x)}</option>)}</select></label>;
  const nota = ([q, v, m]: Guardada["notas"][number]) => { const t = quesitos.find((x) => chaveQuesito(x[0]) === q)?.[1].find((x) => x[0] === v)?.[1]; return t && t.length <= 20 ? t : `${v?.toLocaleString("pt-BR")} de ${m?.toLocaleString("pt-BR")}`; };
  const lado = (i: number) => {
    const v = l[i], notas = v.notas.filter((x) => x[1] !== null), s = enem && v.guia === "enem" ? estimativa(enem, v.notas) : null;
    return <div className="lado-versao"><h3>{i + 1}ª versão</h3><p className="suave">Cerca de {linhasDe(v.texto)} linhas · {palavrasDe(v.texto).length} palavras</p>
      {notas.length ? <><ul className="pontos">{notas.map((x) => <li key={x[0]}>{x[0]}: <strong>{nota(x)}</strong></li>)}</ul>{s && s.feitas > 0 && <p>{s.total === null ? `Parcial: ${s.feitas} de ${enem!.length} competências` : `Sua estimativa: ${s.total} de 1000.`}</p>}</> : <p className="suave">Sem autoavaliação.</p>}</div>;
  };
  return (
    <section className="cartao versoes" id="comparacao" aria-label="Comparação de versões">
      <h2>Comparar versões</h2>
      <div className="duas">{escolha("Uma versão", a, setA)}{escolha("Outra versão", b, setB)}</div>
      {de === ate ? <p role="status">Escolha duas versões diferentes.</p> : <>
        <div className="duas">{lado(de)}{lado(ate)}</div>
        <p className="suave menor">Riscado: saiu da {de + 1}ª versão. Sublinhado: entrou na {ate + 1}ª.</p>
        {c.grosso && <p className="suave menor">Há trecho longo demais para comparar palavra por palavra: ele aparece inteiro, como saiu e como entrou.</p>}
        <ol className="versoes-texto">{c.paragrafos.map((p, i) => <li key={i}><small className="suave">{TIPO[p.tipo]}</small><p>{p.partes.map((x, j) => <span key={j}><Pedaco p={x} />{" "}</span>)}</p></li>)}</ol>
      </>}
    </section>);
}
