import { useEffect, useState } from "react";
import { api, type RaioX as Dados } from "../apoio/api.ts";
import { MINHAS, type Tabela } from "../nucleo/tabela.ts";

export type Escolha = { materia: string | null; banca: string | null; topico: string | null; colecao?: string | null; orgao?: string | null };
const pct = (n: number) => `${n.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
const questoes = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "questão" : "questões"}`;

/** O que mais cai, por banca, materia e periodo, contado sobre o acervo deste computador. */
export function RaioX({ t, resolver }: { t: Tabela; resolver: (e: Escolha) => void }) {
  const [banca, setBanca] = useState(""), [materia, setMateria] = useState(""), [anos, setAnos] = useState(0), [dados, setDados] = useState<Dados | null>(null), [erro, setErro] = useState(""), [vez, setVez] = useState(0);
  const [colecao, setColecao] = useState(""), [orgao, setOrgao] = useState("");
  const nomes = (l: readonly string[]) => [...l].filter(Boolean).sort((a, b) => a.localeCompare(b, "pt-BR"));
  useEffect(() => {
    let vivo = true; setDados(null); setErro("");
    api.raioX(banca || null, materia || null, anos ? new Date().getFullYear() - anos + 1 : null, colecao || null, orgao || null).then((r) => { if (vivo) setDados(r); }, (e) => { if (vivo) setErro(String(e)); });
    return () => { vivo = false; };
  }, [banca, materia, anos, colecao, orgao, vez]);
  const marcados = dados?.topicos.filter((x) => x.topico) ?? [], semAssunto = dados?.topicos.find((x) => !x.topico), maior = Math.max(1, ...marcados.map((x) => x.percentual));
  const comAcerto = marcados.some((x) => !!x.respondidas); // so quando o backend devolve respostas pessoais
  return (
    <>
      <h1>Raio-X da banca</h1>
      <p className="suave">Quanto cada assunto aparece nas questões que estão neste computador. É um retrato do passado, não uma previsão.</p>
      <div className="linha-form">
        <label>Banca<select value={banca} onChange={(e) => setBanca(e.target.value)}><option value="">Todas</option>{nomes(t.col.banca.nomes).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Matéria<select value={materia} onChange={(e) => setMateria(e.target.value)}><option value="">Todas</option>{nomes(t.col.materia.nomes).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Coleção<select value={colecao} onChange={(e) => setColecao(e.target.value)}><option value="">Todas</option>{nomes(t.col.colecao.nomes).filter((x) => x !== MINHAS).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Órgão<select value={orgao} onChange={(e) => setOrgao(e.target.value)}><option value="">Todos</option>{nomes(t.col.orgao.nomes).map((x) => <option key={x}>{x}</option>)}</select></label>
        <label>Período<select value={anos} onChange={(e) => setAnos(Number(e.target.value))}><option value={0}>Todos os anos</option><option value={3}>Últimos 3 anos</option><option value={5}>Últimos 5 anos</option><option value={10}>Últimos 10 anos</option></select></label>
      </div>
      {erro ? <p role="alert" className="erro">Não foi possível calcular: {erro} <button onClick={() => setVez(vez + 1)}>Tentar de novo</button></p>
        : !dados ? <p role="status">Calculando…</p>
        : !dados.total ? <p className="nada">Nenhuma questão com esses filtros.</p>
        : <section className="cartao">
          <p role="status"><strong>Amostra: {questoes(dados.total)}.</strong>{dados.total < 30 && " É pouco para tirar conclusões."}{semAssunto && ` ${pct(semAssunto.percentual)} ainda não têm assunto marcado.`}</p>
          {marcados.length ? <table className="tabela esquerda raiox"><thead><tr><th scope="col">Assunto</th><th scope="col">Questões</th><th scope="col">Parte da amostra</th>{comAcerto && <th scope="col">Seu acerto</th>}<th scope="col"><span className="oculto">Ação</span></th></tr></thead>
            <tbody>{marcados.map((x) => <tr key={x.topico}><th scope="row">{x.topico}</th><td>{x.quantidade.toLocaleString("pt-BR")}</td><td><span className="andamento" aria-hidden="true"><i style={{ width: `${(100 * x.percentual) / maior}%` }} /></span>{pct(x.percentual)}</td>{comAcerto && <td className="seu-acerto">{x.respondidas ? <>{pct((100 * (x.acertos ?? 0)) / x.respondidas)}<small> em {x.respondidas.toLocaleString("pt-BR")}</small></> : <span className="suave">—</span>}</td>}<td><button className="discreto" aria-label={`Resolver questões de ${x.topico}`} onClick={() => resolver({ materia: materia || null, banca: banca || null, topico: x.topico, colecao: colecao || null, orgao: orgao || null })}>Resolver estas</button></td></tr>)}</tbody></table>
            : <p className="suave">As questões desta seleção ainda não têm assunto marcado.</p>}
        </section>}
    </>);
}
