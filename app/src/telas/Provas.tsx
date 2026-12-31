import { useMemo, useState } from "react";
import { api } from "../apoio/api.ts";
import { CATALOGO } from "../apoio/catalogoFontes.ts";
import { ZonaPdf } from "../componentes/ZonaPdf.tsx";
import { Fonte } from "./Estudar.tsx";
import { SimuladoBlocos } from "./Simulado.tsx";
import { EscolherModo, ExtrasModo, nomeModo } from "../componentes/Modalidade.tsx";
import { modoDe } from "../nucleo/estado.ts";
import { igual } from "../nucleo/materias.ts";
import { propria, type Acervo, type ProvaAcervo, type Tabela } from "../nucleo/tabela.ts";
import type { Caderno, Lida, Modo } from "../nucleo/tipos.ts";

const MOSTRA = 40;
export function Provas({ t, provas, ocupado, adicionar, abrir, mudou }: { mudou: () => void; t: Tabela; provas: Lida[]; ocupado: boolean; adicionar: () => void; abrir: (c: Caderno) => void }) {
  const todas = provas.filter((p) => propria(p, t.base)), minhas = todas.filter((p) => !p.caderno.arquivado), arquivadas = todas.filter((p) => p.caderno.arquivado);
  return (
    <>
      <div className="titulo"><h1>Provas</h1><button disabled={ocupado} onClick={adicionar}>{ocupado ? "Abrindo…" : "Adicionar provas"}</button></div>
      <ZonaPdf ocupado={ocupado} adicionar={adicionar} />
      {minhas.length > 0 && <section className="secao"><h2>Suas provas</h2><ul className="cadernos">{minhas.map(({ caderno: c, eventos }) => <li key={c.id} className="com-gestao"><button onClick={() => abrir(c)}><strong>{c.config.nome}</strong><span className={c.concluido ? "pronta" : ""}>{c.concluido ? "Corrigida" : c.respondidas ? `${c.respondidas} de ${c.config.quantidade} respondidas` : `Não iniciada · ${nomeModo(modoDe(eventos).modo)}`}</span>{!c.concluido && c.respondidas > 0 && <span className="andamento" aria-hidden="true"><i style={{ width: `${(100 * c.respondidas) / c.config.quantidade}%` }} /></span>}</button><Gerir c={c} mudou={mudou} /></li>)}</ul></section>}
      {arquivadas.length > 0 && <details className="secao"><summary>Arquivadas ({arquivadas.length})</summary><ul className="arquivadas">{arquivadas.map(({ caderno: c }) => <li key={c.id}><span>{c.config.nome}</span><Gerir c={c} mudou={mudou} /></li>)}</ul></details>}
      <SimuladoBlocos provas={minhas} />
      <details className="secao"><summary><h2 className="no-sumario">Baixar provas oficiais (2024–2026)</h2></summary>
        <p className="suave">Copie o endereço, baixe o PDF da prova e do gabarito no site da banca e arraste para cá.</p>
        <ul className="arquivadas oficiais">{CATALOGO.map((f) => <li key={f.url}><span><strong>{f.nome}</strong> <small className="suave">{f.grupo} · {f.banca}</small></span><Fonte t="Página oficial" url={f.url} /></li>)}</ul>
      </details>
      {t.base.acervo ? <DoAcervo a={t.base.acervo} minhas={new Set(minhas.map((p) => p.caderno.id))} provas={provas} abrir={abrir} /> : !minhas.length && <div className="cartao"><h2>Nenhuma prova ainda</h2><p>Escolha os PDFs das provas. O aplicativo separa as questões e você resolve na tela. Tudo fica neste computador.</p></div>}
    </>);
}

/** Renomear e arquivar. Nada e apagado: a prova arquivada volta quando quiser. */
function Gerir({ c, mudou }: { c: Caderno; mudou: () => void }) {
  const [nome, setNome] = useState<string | null>(null), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const fazer = async (f: () => Promise<unknown>) => { setOcupado(true); setErro(""); try { await f(); setNome(null); mudou(); } catch (e) { setErro(String(e)); } setOcupado(false); };
  return (
    <div className="gestao">
      {nome === null ? <><button className="discreto" aria-label={`Renomear ${c.config.nome}`} onClick={() => setNome(c.config.nome)}>Renomear</button><button className="discreto" disabled={ocupado} aria-label={`${c.arquivado ? "Desarquivar" : "Arquivar"} ${c.config.nome}`} onClick={() => void fazer(() => api.arquivarCaderno(c.id, !c.arquivado))}>{c.arquivado ? "Desarquivar" : "Arquivar"}</button></>
        : <form className="linha-form" onSubmit={(e) => { e.preventDefault(); if (nome.trim()) void fazer(() => api.renomearCaderno(c.id, nome.trim())); }}><label>Novo nome<input autoFocus required maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} /></label><button className="principal" disabled={ocupado || !nome.trim()}>Salvar</button><button type="button" onClick={() => setNome(null)}>Cancelar</button></form>}
      {erro && <p role="alert" className="erro">Não foi possível salvar: {erro}</p>}
    </div>);
}

function DoAcervo({ a, minhas, provas, abrir }: { a: Acervo; minhas: Set<string>; provas: Lida[]; abrir: (c: Caderno) => void }) {
  const [busca, setBusca] = useState(""), [colecao, setColecao] = useState(-1), [aberta, setAberta] = useState(""), [ate, setAte] = useState(MOSTRA), [ordem, setOrdem] = useState<"novas" | "antigas" | "nome">("novas"); const ficha = (p: ProvaAcervo) => [...new Set([a.bancas[p[2]], a.orgaos[p[3]]]), p[4], p[7] === "CE" ? "Certo ou errado" : "Múltipla escolha"].filter(Boolean).join(" · ");
  const textos = useMemo(() => a.provas.map((p) => igual(`${p[1]} ${a.bancas[p[2]] ?? ""} ${a.orgaos[p[3]] ?? ""} ${p[4] ?? ""} ${a.colecoes[p[5]]}`)), [a]);
  const l = useMemo(() => { const w = igual(busca).split(" "); return a.provas.map((p, i) => [p, textos[i]] as const).filter(([p, x]) => (colecao < 0 || p[5] === colecao) && w.every((y) => x.includes(y))).map(([p]) => p).sort((x, y) => (ordem === "nome" ? 0 : ordem === "novas" ? (y[4] ?? 0) - (x[4] ?? 0) : (x[4] ?? 9999) - (y[4] ?? 9999)) || x[1].localeCompare(y[1], "pt-BR", { numeric: true })); }, [a, busca, colecao, ordem]);
  return (
    <section className="secao"><h2>Provas completas do aplicativo</h2>
      <div className="busca"><input type="search" value={busca} placeholder="Procurar por concurso, cargo, banca ou ano" aria-label="Procurar prova" onChange={(e) => { setBusca(e.target.value); setAte(MOSTRA); }} /><select aria-label="Tipo de prova" value={colecao} onChange={(e) => { setColecao(Number(e.target.value)); setAte(MOSTRA); }}><option value={-1}>Todos os tipos</option>{a.colecoes.map((c, i) => <option key={c} value={i}>{c}</option>)}</select></div>
      <div className="contagem"><p role="status">{l.length === 1 ? "1 prova" : `${l.length.toLocaleString("pt-BR")} provas`}{l.length > ate && `. Aparecem as ${ate} primeiras`}.</p><select aria-label="Ordem das provas" value={ordem} onChange={(e) => setOrdem(e.target.value as typeof ordem)}><option value="novas">Mais recentes</option><option value="antigas">Mais antigas</option><option value="nome">Por nome</option></select></div>
      <ul className="cadernos catalogo">{l.slice(0, ate).map((p) => <li key={p[0]}>{aberta === p[0] ? <Comecar p={p} feita={provas.find((x) => x.caderno.id === p[0])} naAba={minhas.has(p[0])} cancelar={() => setAberta("")} abrir={abrir} /> : <button onClick={() => setAberta(p[0])}><strong>{p[1]}<small>{ficha(p)}</small></strong><span>{p[6]} questões</span></button>}</li>)}</ul>
      {l.length > ate && <button className="mais" onClick={() => setAte(ate + MOSTRA)}>Mostrar mais {Math.min(MOSTRA, l.length - ate)}</button>}
      {!l.length && <p className="nada">Nenhuma prova com esses filtros.</p>}
    </section>);
}

/** Prova do acervo: escolhe a modalidade na primeira vez. Depois de comecada, continua como estava. */
function Comecar({ p, feita, naAba, cancelar, abrir }: { p: ProvaAcervo; feita: Lida | undefined; naAba: boolean; cancelar: () => void; abrir: (c: Caderno) => void }) {
  const [m, setM] = useState<Modo>({ modo: "aprendizagem", minutos: null, vista: false }), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), comecada = !!feita?.eventos.some((e) => ["resposta", "conferida", "conclusao"].includes(e.tipo));
  return (
    <form className="cartao novo" onSubmit={async (e) => {
      e.preventDefault(); if (ocupado) return; setOcupado(true); setErro("");
      try { await api.adotar(p[0]); if (!comecada) await api.registrar(crypto.randomUUID(), p[0], "modo", m); else if (!naAba) await api.registrar(crypto.randomUUID(), p[0], "modo", modoDe(feita!.eventos)); /* comecou pela lista: passa a contar como prova aberta */ const c = (await api.listar()).find((x) => x.id === p[0]); if (!c) throw "A prova não abriu."; abrir(c); } catch (x) { setErro(String(x)); setOcupado(false); }
    }}>
      <h3>{p[1]}</h3>{comecada ? <p className="suave">{feita!.caderno.concluido ? "Você já finalizou esta prova." : `Você já respondeu ${feita!.caderno.respondidas} de ${p[6]} questões. A prova continua de onde parou.`}</p> : <><EscolherModo m={m} mudar={setM} /><ExtrasModo m={m} mudar={setM} /></>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar}>Cancelar</button><button className="principal" disabled={ocupado}>{comecada ? (feita!.caderno.concluido ? "Ver resultado" : "Continuar") : "Começar"}</button></div>
    </form>);
}
