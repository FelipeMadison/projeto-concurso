import { avisarFalha } from "../apoio/falhas.ts";
import { useEffect, useMemo, useRef, useState } from "react";
import { Fonte, Vistas, Volta } from "./Estudar.tsx";
import { type Analise, type Coringa, type Sintese, type Eixo, type Escrita, type Exemplo, type Guia, type LinhaProposta, type Proposta, type Regra, type ResumoAnalise, useMaterial } from "../apoio/material.ts";
import { chaveQuesito, conferir, estimativa, type Guardada, guardarRascunho, largarRascunho, limparLinha, limparRedacao, limparTexto, linhasDe, marcar, notaCebraspe, problemaRedacao, rascunhos, palavrasDe, paragrafosDe, type Redacao as Texto, redacoes, salvador, versoes } from "../nucleo/escrita.ts";
import { igual } from "../nucleo/materias.ts";
import type { Geral } from "../nucleo/tipos.ts";
import { Versoes } from "../componentes/Versoes.tsx";

type Vista = "guias" | "melhores" | "coringas" | "editais" | "temas" | "repertorio" | "minhas" | "conta";
type Lugar = { t: "inicio" } | { t: "guia"; id: string } | { t: "exemplo"; id: string } | { t: "analise"; id: string } | { t: "coringa"; id: string } | { t: "eixo"; i: number } | { t: "escrever"; r: Texto };
type Grava = (tipo: Geral["tipo"], corpo: unknown) => Promise<void>;
const GUIA_DE: Record<string, string> = { "Peça ou documento técnico": "juridicas", Sentença: "sentenca", Parecer: "parecer", "Estudo de caso": "estudo", "Questão discursiva": "estudo" };
const nova = (guia: string, tema: string, linhas: number | null, proposta: number | null = null): Texto => ({ redacao: crypto.randomUUID(), proposta, guia, tema, texto: "", linhas, segundos: 0, notas: [], pronta: false, sim: true });
const largar = (r: Texto) => largarRascunho(localStorage, r);
// todo salvamento passa por aqui: limpa o que o banco recusa e diz qual campo nao cabe
const enviar = async (grava: Grava, r: Texto) => { const x = limparRedacao(r), problema = problemaRedacao(x); if (problema) throw problema; await grava("redacao", x); };
const relogio = (s: number) => `${Math.floor(s / 3600) ? `${Math.floor(s / 3600)}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const num = (n: number) => n.toLocaleString("pt-BR");

export function Redacao({ gerais, gravarGeral }: { gerais: Geral[]; gravarGeral: Grava }) {
  const { dado: e, erro, tentar } = useMaterial<Escrita>("redacao"), [onde, setOnde] = useState<Lugar[]>([{ t: "inicio" }]), [vista, setVista] = useState<Vista>("guias"), minhas = useMemo(() => redacoes(gerais), [gerais]), [de, setDe] = useState("");
  // o que o banco recusou continua no rascunho local: da para abrir e corrigir, ou copiar
  const [recusados, setRecusados] = useState<{ redacao: string; motivo: string }[]>([]), [copiado, setCopiado] = useState("");
  // o aplicativo fechou com um texto aberto: guarda agora o que ficou
  const recuperou = useRef(false); useEffect(() => { if (recuperou.current) return; recuperou.current = true; void (async () => {
    for (const p of rascunhos(localStorage)) try { await enviar(gravarGeral, p); largar(p); } catch (x) { setRecusados((l) => [...l.filter((y) => y.redacao !== p.redacao), { redacao: p.redacao, motivo: String(x) }]); }
  })(); }, []);
  if (erro || e === undefined) return <Espera erro={erro} dado={e} tentar={tentar} />; if (!e) return <><h1>Redação</h1><p className="nada">O material de redação vem com as questões do aplicativo, e elas não abriram.</p></>;
  const aqui = onde.at(-1)!, ir = (l: Lugar) => setOnde([...onde, l]), voltar = () => setOnde(onde.slice(0, -1)), antes = onde.at(-2), para = antes?.t === "guia" ? e.guias.find((g) => g.id === antes.id)!.nome : antes?.t === "eixo" ? "Repertório" : antes?.t === "analise" ? "Redação analisada" : antes?.t === "coringa" ? "Estrutura coringa" : "Redação", escrever = (r: Texto) => ir({ t: "escrever", r: rascunhos(localStorage).find((x) => x.redacao === r.redacao) ?? r });
  if (aqui.t === "guia") return <VerGuia key={aqui.id} id={aqui.id} voltar={voltar} para={para} exemplo={(id) => ir({ t: "exemplo", id })} analise={(id) => ir({ t: "analise", id })} coringa={(id) => ir({ t: "coringa", id })} temas={() => { setDe(aqui.id); setOnde([{ t: "inicio" }]); setVista("temas"); }} escrever={(g) => escrever(nova(g.id, "", g.linhas))} />;
  if (aqui.t === "exemplo") return <VerExemplo key={aqui.id} id={aqui.id} voltar={voltar} para={para} />;
  if (aqui.t === "analise") return <VerAnalise key={aqui.id} id={aqui.id} voltar={voltar} para={para} escrever={(a) => escrever(nova(a.guia, a.tema, e.guias.find((g) => g.id === a.guia)?.linhas ?? 30))} />;
  if (aqui.t === "coringa") return <VerCoringa key={aqui.id} id={aqui.id} e={e} voltar={voltar} para={para} escrever={(g, tema) => escrever(nova(g, tema, e.guias.find((x) => x.id === g)?.linhas ?? 30))} />;
  if (aqui.t === "eixo") return <VerEixo key={aqui.i} i={aqui.i} voltar={voltar} para={para} escrever={(tema) => escrever(nova("enem", tema, 30))} />;
  if (aqui.t === "escrever") return <Escrever key={aqui.r.redacao} inicial={aqui.r} pendente={rascunhos(localStorage).some((x) => x.redacao === aqui.r.redacao)} historico={versoes(gerais, aqui.r.redacao)} e={e} gravar={(r) => enviar(gravarGeral, r)} voltar={voltar} para={para} />;
  return (
    <>
      <div className="titulo"><div><h1>Redação</h1><p>Como cada prova cobra, um caminho para montar o texto e propostas reais para treinar.</p></div></div>
      {rascunhos(localStorage).flatMap((x) => { const f = recusados.find((y) => y.redacao === x.redacao); return f ? [<section className="cartao" key={x.redacao}><p role="alert" className="erro">Um rascunho não foi guardado ({x.tema.slice(0, 80) || "sem tema"}). {f.motivo}</p><div className="acoes esquerda"><button onClick={() => escrever(x)}>Abrir o rascunho</button><button onClick={() => void navigator.clipboard.writeText(`${x.tema}\n\n${x.texto}`).then(() => setCopiado("Rascunho copiado."), () => setCopiado("Não foi possível copiar. Abra o rascunho e copie o texto."))}>Copiar o texto</button></div></section>] : []; })}{copiado && <p role="status">{copiado}</p>}
      <Vistas nome="Partes da redação" itens={[["guias", "Guia por prova"], ["melhores", "Redações analisadas"], ["coringas", "Coringas"], ["editais", "Editais"], ["temas", "Temas e provas"], ["repertorio", "Repertório"], ["minhas", minhas.length ? `Meus textos (${minhas.length})` : "Meus textos"], ["conta", "Calculadora"]]} valor={vista} mudar={(v) => { setDe(""); setVista(v); }} />
      {vista === "guias" && <>{[...new Set(e.guias.map((g) => g.grupo))].map((gr) => <section className="secao" key={gr}><h2>{gr}</h2><ul className="cadernos catalogo">{e.guias.filter((g) => g.grupo === gr).map((g) => <li key={g.id}><button onClick={() => ir({ t: "guia", id: g.id })}><strong>{g.nome}<small>{g.genero}</small></strong></button></li>)}</ul></section>)}
        <p className="suave menor">Cada guia traz uma estrutura para adaptar ao tema. Não há texto pronto para copiar: várias bancas anulam ou descontam modelo decorado.</p></>}
      {vista === "melhores" && <Melhores e={e} abrir={(id) => ir({ t: "analise", id })} />}
      {vista === "coringas" && <Coringas abrir={(id) => ir({ t: "coringa", id })} />}
      {vista === "editais" && <Editais e={e} />}
      {vista === "temas" && <Temas e={e} de={de} abrir={escrever} />}
      {vista === "repertorio" && <ul className="cadernos catalogo">{e.eixos.map((x, i) => <li key={x.eixo}><button onClick={() => ir({ t: "eixo", i })}><strong>{x.eixo[0].toUpperCase() + x.eixo.slice(1)}<small>{x.perguntas[0]}</small></strong></button></li>)}</ul>}
      {vista === "minhas" && <Minhas l={minhas} abrir={(r) => escrever(r)} temas={() => setVista("temas")} />}
      {vista === "conta" && <Conta />}
    </>);
}

/** Abrindo, falhou ou nao existe: nos dois ultimos ha como tentar de novo, e sempre como voltar. */
function Espera({ dado, erro, tentar, voltar }: { dado: unknown; erro: string; tentar: () => void; voltar?: () => void }) {
  return <>{voltar && <button className="discreto volta" onClick={voltar}>‹ Voltar</button>}
    {erro ? <p role="alert" className="erro">{erro}</p> : dado === undefined ? <p role="status">Abrindo…</p> : <p role="status" className="nada">Este material não está no aplicativo.</p>}
    {(erro || dado === null) && <div className="acoes esquerda"><button onClick={tentar}>Tentar de novo</button></div>}</>;
}

function Pontos({ l }: { l: string[] }) { return <ul className="pontos">{l.map((x) => <li key={x}>{x}</li>)}</ul>; }

function VerGuia({ id, voltar, para, exemplo, analise, coringa, temas, escrever }: { id: string; voltar: () => void; para: string; exemplo: (id: string) => void; analise: (id: string) => void; coringa: (id: string) => void; temas: () => void; escrever: (g: Guia) => void }) {
  const mg = useMaterial<Guia>(`guia:${id}`), g = mg.dado, { dado: an } = useMaterial<ResumoAnalise[]>("analises"), { dado: co } = useMaterial<Coringa[]>("coringas"), daqui = (an ?? []).filter((a) => a.guia === id), servem = (co ?? []).filter((c) => c.guias.includes(id)), [todas, setTodas] = useState(false); if (!g) return <Espera {...mg} voltar={voltar} />;
  return (
    <>
      <Volta titulo={g.nome} voltar={voltar} para={para}><div className="acoes"><button onClick={temas}>Escolher um tema</button><button className="principal" onClick={() => escrever(g)}>Escrever</button></div></Volta>
      <section className="cartao"><p><strong>{g.genero}</strong></p><p>{g.resumo}</p>{g.cuidado && <p className="atencao"><strong>Cuidado:</strong> {g.cuidado}</p>}</section>
      <section className="secao"><h2>Estrutura para adaptar ao tema</h2><p className="suave">Troque o que está entre colchetes pelo seu conteúdo e mude as palavras de ligação.</p>
        <ol className="roteiro">{g.passos.map((p) => <li key={p.nome}><h3>{p.nome} <small>{/^\d+( a \d+)?$/.test(p.linhas) ? `${p.linhas} linhas` : p.linhas}</small></h3><p>{p.faz}</p><p className="modelo">{p.apoio}</p></li>)}</ol></section>
      <section className="cartao"><h2>Antes de entregar</h2><Pontos l={g.confere} /></section>
      <section className="cartao"><h2>Dicas</h2><Pontos l={g.dicas} /></section>
      {servem.length > 0 && <section className="secao"><h2>Coringas que funcionam aqui</h2><ul className="cadernos catalogo">{servem.map((c) => <li key={c.id}><button onClick={() => coringa(c.id)}><strong>{c.nome}<small>{c.quando}</small></strong></button></li>)}</ul></section>}
      {daqui.length > 0 && <section className="secao"><h2>Redações reais analisadas</h2><Comum guia={id} abrir={analise} /><ListaAnalises l={todas ? daqui : daqui.slice(0, 5)} abrir={analise} />{daqui.length > 5 && !todas && <button className="mais" onClick={() => setTodas(true)}>Ver as {daqui.length}</button>}</section>}
      <section className="secao"><h2>Textos de exemplo comentados</h2><ul className="cadernos catalogo">{g.exemplos.map((x) => <li key={x.id}><button onClick={() => exemplo(x.id)}><strong>{x.genero}<small>{x.tema.length > 150 ? `${x.tema.slice(0, 150)}…` : x.tema}</small></strong></button></li>)}</ul></section>
      <section className="secao"><h2>Regras oficiais que lemos</h2>{g.regras.map((r) => <VerRegra key={r.nome + r.tipo} r={r} aberta={g.regras.length === 1} />)}<p className="suave menor">Lidas em dezembro de 2026. O edital do seu concurso sempre vale mais.</p></section>
    </>);
}

const ROTULO: Record<string, string> = { linhas_min: "mínimo de linhas", linhas_max: "máximo de linhas", criterios: "critérios", total: "total de pontos", nota_minima: "nota mínima", zera: "o que zera", modelo_pronto: "regra sobre modelo pronto", formula_nota: "fórmula da nota", genero: "gênero", tipo: "tipo" };
function VerRegra({ r, aberta }: { r: Regra; aberta: boolean }) {
  const linhas = r.min && r.max ? `De ${r.min} a ${r.max}` : r.max ? `Até ${r.max}` : r.min ? `No mínimo ${r.min}` : "", itens: [string, string][] = ([["Tipo", r.tipo], ["Linhas", linhas], ["Vale", r.total && (/^[\d.,]+$/.test(r.total) ? `${r.total} pontos` : r.total)], ["Nota mínima", r.minima], ["Fórmula", r.formula], ["Modelo pronto", r.modelo]] as [string, string][]).filter(([, v]) => v);
  return (
    <details className="topico" open={aberta}><summary><span>{r.nome}</span><small>{r.tipo.length > 40 ? `${r.tipo.slice(0, 40)}…` : r.tipo}</small></summary><div className="miolo">
      <dl className="regra">{itens.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      {r.criterios.length > 0 && <><h3>Como a nota é dividida</h3><ul className="pontos">{r.criterios.map(([n, p]) => <li key={n}>{n}{p !== null && p !== "" && `: ${typeof p === "number" ? num(p) : p} pontos`}</li>)}</ul></>}
      {r.zera.length > 0 && <><h3>O que zera ou anula</h3><Pontos l={r.zera} /></>}
      {r.falta.length > 0 && <p className="atencao">Confira no edital: {r.falta.map((x) => ROTULO[x] ?? x).join(", ")}.</p>}
      {r.fonte && <Fonte t={r.copia ? "Portal oficial (o edital foi lido em cópia publicada por outro site)" : "Fonte"} url={r.fonte} />}
    </div></details>);
}

/** O aplicativo nao abre a internet sozinho: mostra o endereco e copia. */
function ListaAnalises({ l, abrir }: { l: ResumoAnalise[]; abrir: (id: string) => void }) { return <ul className="cadernos catalogo">{l.map((a) => <li key={a.id}><button onClick={() => abrir(a.id)}><strong className="trecho">{a.tema}<small>{a.exame} {a.ano} · {a.genero}</small></strong><span>{a.classe}</span></button></li>)}</ul>; }

const VEZ = 30;
// O que as redacoes bem avaliadas de cada prova tem em comum, sempre com as analises que mostram isso.
function Comum({ guia, abrir }: { guia: string; abrir: (id: string) => void }) {
  const { dado: l } = useMaterial<Sintese[]>("sinteses"), s = (l ?? []).filter((x) => !guia || x.guia === guia); if (!s.length) return null;
  return <section className="secao comum">{s.map((x) => <details className="topico extra" key={x.exame}><summary><span>O que as melhores têm em comum: {x.exame}</span><small>{x.quantas} redações, {x.anos[0] === x.anos[1] ? x.anos[0] : `${x.anos[0]} a ${x.anos[1]}`}</small></summary><div className="miolo">
    {x.comuns.map((c) => <div key={c.nome}><h3>{c.nome}</h3><p>{c.como}</p><div className="fonte suave menor"><span>Veja em:</span>{c.exemplos.map((y, i) => <button key={y.id} className="discreto" onClick={() => abrir(y.id)}>exemplo {i + 1}, de {y.ano}</button>)}</div></div>)}
    <h3>Repertório que mais aparece</h3><Pontos l={x.repertorio} /><h3>O que quase sempre poderia melhorar</h3><Pontos l={x.poderia} /><h3>Cuidado ao imitar</h3><Pontos l={x.cuidado} /></div></details>)}</section>;
}

function Melhores({ e, abrir }: { e: Escrita; abrir: (id: string) => void }) {
  const m = useMaterial<ResumoAnalise[]>("analises"), l = m.dado, [busca, setBusca] = useState(""), [guia, setGuia] = useState(""), [ano, setAno] = useState(""), [ate, setAte] = useState(VEZ), w = igual(busca).split(" ").filter(Boolean);
  if (l === undefined || m.erro) return <Espera {...m} />; if (!l?.length) return <p className="nada">As análises vêm com as questões do aplicativo, e elas não abriram.</p>;
  const achou = l.filter((a) => { const x = igual(`${a.exame} ${a.ano} ${a.tema} ${a.genero} ${a.classe}`); return (!guia || a.guia === guia) && (!ano || String(a.ano) === ano) && w.every((y) => x.includes(y)); }), anos = [...new Set(l.filter((a) => !guia || a.guia === guia).map((a) => a.ano))].sort((a, b) => b - a);
  return (
    <>
      <div className="busca varios"><input type="search" value={busca} aria-label="Procurar redação" placeholder="Procurar por tema, prova ou ano" onChange={(x) => { setBusca(x.target.value); setAte(VEZ); }} /><select aria-label="Prova" value={guia} onChange={(x) => { setGuia(x.target.value); setAno(""); setAte(VEZ); }}><option value="">Todas as provas</option>{e.guias.filter((g) => l.some((a) => a.guia === g.id)).map((g) => <option key={g.id} value={g.id}>{g.nome}</option>)}</select><select aria-label="Ano" value={ano} onChange={(x) => { setAno(x.target.value); setAte(VEZ); }}><option value="">Todos os anos</option>{anos.map((a) => <option key={a}>{a}</option>)}</select></div>
      {!w.length && !ano && guia && <Comum guia={guia} abrir={abrir} />}
      <div className="contagem"><p role="status">{num(achou.length)} {achou.length === 1 ? "redação analisada" : "redações analisadas"}.</p></div>
      <ListaAnalises l={achou.slice(0, ate)} abrir={abrir} />{achou.length > ate && <button className="mais" onClick={() => setAte(ate + VEZ)}>Mostrar mais</button>}{!achou.length && <p className="nada">Nenhuma redação com esses filtros.</p>}
      <p className="suave menor">São redações reais publicadas pelas próprias bancas. O texto é do candidato: aqui ficam a análise, escrita com inteligência artificial, e o endereço oficial para ler o original.</p>
    </>);
}

function VerAnalise({ id, voltar, para, escrever }: { id: string; voltar: () => void; para: string; escrever: (a: Analise) => void }) {
  const m = useMaterial<Analise>(`analise:${id}`), a = m.dado; if (!a) return <Espera {...m} voltar={voltar} />;
  return (
    <>
      <Volta titulo={`${a.exame} ${a.ano}`} voltar={voltar} para={para}><button className="principal" onClick={() => escrever(a)}>Treinar este tema</button></Volta>
      <section className="cartao"><p className="suave">{a.genero} · {a.classe}</p><h2>Tema</h2><p>{a.tema}</p><h2>O que o texto defende</h2><p>{a.tese}</p></section>
      <section className="cartao"><h2>O que deu certo</h2><Pontos l={a.acertos} /></section>
      <section className="secao"><h2>Parte por parte</h2><ol className="roteiro">{a.paragrafos.map((p, i) => <li key={i}><h3>{p.funcao}</h3><p>{p.faz}</p><p><strong>Acerto:</strong> {p.acerto}</p></li>)}</ol></section>
      {a.repertorio.length > 0 && <section className="cartao"><h2>Repertório usado</h2><ul className="pontos">{a.repertorio.map((x) => <li key={x.nome}><strong>{x.nome}:</strong> {x.uso}</li>)}</ul></section>}
      {a.coesao && <section className="cartao"><h2>Como as partes se ligam</h2><p>{a.coesao}</p></section>}
      <section className="cartao"><h2>O que poderia ser usado</h2><Pontos l={a.poderia} /></section>
      <section className="cartao"><h2>O que levar para outros temas</h2><Pontos l={a.levar} /></section>
      <section className="cartao"><h2>O que não copiar</h2><Pontos l={a.evitar} /></section>
      {a.banca && <section className="cartao"><h2>O que a banca comentou</h2><p>{a.banca}</p></section>}
      <Fonte t={`Leia o original: ${a.fonte.titulo}${a.fonte.pagina ? `, página ${a.fonte.pagina} do arquivo` : ""}`} url={a.fonte.url} />
      <p className="suave menor">Análise escrita com inteligência artificial a partir do texto publicado pela banca.</p>
    </>);
}

function Editais({ e }: { e: Escrita }) {
  const m = useMaterial<(Regra & { guia: string })[]>("editais"), l = m.dado, [busca, setBusca] = useState(""), [grupo, setGrupo] = useState(""), w = igual(busca).split(" ").filter(Boolean), doGuia = useMemo(() => new Map(e.guias.map((g) => [g.id, g.grupo])), [e]);
  if (l === undefined || m.erro) return <Espera {...m} />; if (!l?.length) return <p className="nada">Os editais vêm com as questões do aplicativo, e elas não abriram.</p>;
  const achou = l.filter((r) => { const x = igual(`${r.nome} ${r.tipo}`); return (!grupo || doGuia.get(r.guia) === grupo) && w.every((y) => x.includes(y)); });
  return (
    <>
      <div className="busca varios"><input type="search" value={busca} aria-label="Procurar edital" placeholder="Procurar por órgão, banca, vestibular ou tipo de texto" onChange={(x) => setBusca(x.target.value)} /><select aria-label="Grupo" value={grupo} onChange={(x) => setGrupo(x.target.value)}><option value="">Todos os grupos</option>{[...new Set(e.guias.map((g) => g.grupo))].map((g) => <option key={g}>{g}</option>)}</select></div>
      <div className="contagem"><p role="status">{num(achou.length)} {achou.length === 1 ? "regra de redação ou discursiva" : "regras de redação ou discursiva"}.</p></div>
      {achou.map((r, i) => <VerRegra key={r.nome + r.tipo + i} r={r} aberta={false} />)}{!achou.length && <p className="nada">Nenhum edital com essas palavras.</p>}
      <p className="suave menor">Lidas em dezembro de 2026. Mostram como cada prova cobrou a escrita naquela edição. O edital do seu concurso sempre vale mais.</p>
    </>);
}

function Coringas({ abrir }: { abrir: (id: string) => void }) {
  const m = useMaterial<Coringa[]>("coringas"), l = m.dado; if (l === undefined || m.erro) return <Espera {...m} />; if (!l?.length) return <p className="nada">As estruturas vêm com as questões do aplicativo, e elas não abriram.</p>;
  return <><p className="atencao">Coringa aqui é o caminho do raciocínio, não um texto decorado. FCC, Vunesp e Unesp zeram ou anulam modelo pronto, e o Enem desconta repertório que serviria para qualquer tema.</p>
    <ul className="cadernos catalogo">{l.map((c) => <li key={c.id}><button onClick={() => abrir(c.id)}><strong>{c.nome}<small>{c.quando}</small></strong></button></li>)}</ul></>;
}

function VerCoringa({ id, e, voltar, para, escrever }: { id: string; e: Escrita; voltar: () => void; para: string; escrever: (guia: string, tema: string) => void }) {
  const m = useMaterial<Coringa[]>("coringas"), [qual, setQual] = useState(0), c = m.dado?.find((x) => x.id === id); if (!c) return <Espera {...m} dado={m.dado === undefined ? undefined : null} voltar={voltar} />; const x = c.exemplos[qual];
  return (
    <>
      <Volta titulo={c.nome} voltar={voltar} para={para}><button className="principal" onClick={() => escrever(c.guias[0], "")}>Escrever com ela</button></Volta>
      <section className="cartao"><p><strong>Use quando:</strong> {c.quando}</p><p><strong>Evite quando:</strong> {c.evitar}</p><p className="atencao"><strong>Cuidado:</strong> {c.aviso}</p><p className="suave">Combina com: {c.guias.map((g) => e.guias.find((y) => y.id === g)?.nome).filter(Boolean).join(", ")}.</p></section>
      <section className="secao"><h2>Monte respondendo às perguntas</h2><ol className="roteiro">{c.blocos.map((b) => <li key={b.nome}><h3>{b.nome} <small>{b.linhas} linhas</small></h3><p>{b.pergunta}</p><p className="modelo">{b.apoio}</p></li>)}</ol></section>
      <section className="cartao"><h2>A mesma estrutura em temas diferentes</h2><label className="linha">Tema <select value={qual} onChange={(y) => setQual(Number(y.target.value))}>{c.exemplos.map((y, i) => <option key={y.tema} value={i}>{y.tema}</option>)}</select></label>{x.partes.map((p, i) => <div key={i}><h3>{c.blocos[i]?.nome}</h3><p className="texto-exemplo">{p}</p></div>)}<div className="acoes esquerda"><button onClick={() => escrever(c.guias[0], x.tema)}>Treinar este tema</button></div></section>
      <p className="suave menor">Estruturas e textos criados com inteligência artificial para estudo. Não são redações de candidatos nem têm nota oficial.</p>
    </>);
}

function VerExemplo({ id, voltar, para }: { id: string; voltar: () => void; para: string }) {
  const m = useMaterial<Exemplo>(`exemplo:${id}`), x = m.dado; if (!x) return <Espera {...m} voltar={voltar} />;
  const partes = marcar(x.texto, x.anotacoes), ordem = partes.flatMap((p) => (p.n === null ? [] : [p.n]));
  return (
    <>
      <Volta titulo={x.genero} voltar={voltar} para={para} />
      <p className="suave">{x.prova}</p><section className="cartao"><h2>Tema</h2><p>{x.tema}</p></section>
      <section className="cartao folha-texto"><p className="texto-exemplo">{partes.map((p, i) => (p.n === null ? <span key={i}>{p.t}</span> : <mark key={i}>{p.t}<sup>{ordem.indexOf(p.n) + 1}</sup></mark>))}</p></section>
      <section className="cartao"><h2>O que cada trecho faz</h2><ol className="pontos">{ordem.map((n) => <li key={n}>{x.anotacoes[n].funcao}</li>)}</ol></section>
      <section className="cartao"><h2>O que você pode levar para outros temas</h2><Pontos l={x.reaproveitar} /></section>
      <section className="cartao"><h2>O que não deve ser copiado</h2><Pontos l={x.nao_copiar} /></section>
      <p className="suave menor">Texto criado com inteligência artificial para estudo. Não é redação de candidato nem tem nota oficial.</p>
    </>);
}

function VerEixo({ i, voltar, para, escrever }: { i: number; voltar: () => void; para: string; escrever: (tema: string) => void }) {
  const m = useMaterial<Eixo>(`eixo:${i}`), x = m.dado; if (!x) return <Espera {...m} voltar={voltar} />;
  return (
    <>
      <Volta titulo={x.eixo[0].toUpperCase() + x.eixo.slice(1)} voltar={voltar} para={para} />
      <section className="secao"><h2>Perguntas para pensar e escrever</h2><ul className="cadernos catalogo">{x.perguntas.map((p) => <li key={p}><button onClick={() => escrever(p)}><strong>{p}</strong><span>Escrever</span></button></li>)}</ul></section>
      <section className="cartao"><h2>Causas que rendem argumento</h2><Pontos l={x.causas} /></section>
      <section className="cartao"><h2>Quem pode agir</h2><Pontos l={x.agentes} /></section>
      <section className="secao"><h2>Repertório</h2>{x.itens.map((r) => <details className="topico" key={r.nome}><summary><span>{r.nome}</span><small>{r.tipo}</small></summary><div className="miolo"><p>{r.ideia}</p><p><strong>Como usar:</strong> {r.usa}</p><p className="atencao"><strong>Evite:</strong> {r.evite}</p></div></details>)}</section>
      <p className="suave menor">Escrito com ajuda de inteligência artificial. Confira nome, data e número antes de usar na prova.</p>
    </>);
}

const PROPOSTAS = 30;
function Temas({ e, de, abrir }: { e: Escrita; de: string; abrir: (r: Texto) => void }) {
  const grupo = e.guias.find((g) => g.id === de)?.grupo, { dado: an } = useMaterial<ResumoAnalise[]>("analises"), [fonte, setFonte] = useState<"concursos" | "enem" | "vestibulares">(grupo === "Enem e Encceja" ? "enem" : grupo === "Vestibulares" || de === "ita" || de === "militares" ? "vestibulares" : "concursos"), lp = useMaterial<LinhaProposta[]>(fonte === "concursos" ? "propostas" : null), l = lp.dado, [busca, setBusca] = useState(""), [tipo, setTipo] = useState(""), [so, setSo] = useState(true), [ate, setAte] = useState(PROPOSTAS), [prova, setProva] = useState(fonte === "enem" ? "" : de);
  const vest = useMemo(() => { const v = new Set<string>(); return (an ?? []).filter((a) => { const k = `${a.exame} ${a.ano} ${igual(a.tema)}`; return !["enem", "encceja"].includes(a.guia) && !v.has(k) && v.add(k); }); }, [an]), doGuia = prova && (fonte === "concursos" ? (l: LinhaProposta) => l[9] === prova : null);
  const textos = useMemo(() => (l ?? []).map((p) => igual(`${p[1]} ${p[2] ?? ""} ${p[3] ?? ""} ${p[4]} ${p[8]}`)), [l]), w = igual(busca).split(" ").filter(Boolean), tipos = useMemo(() => [...new Set((l ?? []).map((p) => p[5]))].sort(), [l]);
  const achou = (l ?? []).filter((p, i) => (!so || p[7]) && (!doGuia || doGuia(p)) && (!tipo || p[5] === tipo) && w.every((y) => textos[i].includes(y))), enem = e.enem.temas.filter((t) => { const x = igual(t.join(" ")); return w.every((y) => x.includes(y)); });
  return (
    <>
      <div className="busca varios"><input type="search" value={busca} aria-label="Procurar tema" placeholder={fonte === "concursos" ? "Procurar por assunto, concurso, cargo ou ano" : "Procurar por assunto ou ano"} onChange={(x) => { setBusca(x.target.value); setAte(PROPOSTAS); }} /><select aria-label="De onde vem o tema" value={fonte} onChange={(x) => { setFonte(x.target.value as typeof fonte); setAte(PROPOSTAS); }}><option value="concursos">Concursos, OAB e CPNU</option><option value="vestibulares">Vestibulares</option><option value="enem">Enem</option></select>{prova && fonte !== "enem" && <button className="discreto" onClick={() => setProva("")}>Tirar filtro: {e.guias.find((g) => g.id === prova)?.nome}</button>}</div>
      {fonte === "concursos" ? <>
        <div className="contagem"><p role="status">{l ? `${num(achou.length)} ${achou.length === 1 ? "proposta" : "propostas"}.` : lp.erro || l === null ? "As propostas não abriram." : "Abrindo…"}</p>{(lp.erro || l === null) && <button onClick={lp.tentar}>Tentar de novo</button>}<label className="linha"><input type="checkbox" checked={so} onChange={(x) => { setSo(x.target.checked); setAte(PROPOSTAS); }} /> Só com padrão de resposta</label><select aria-label="Tipo de texto" value={tipo} onChange={(x) => { setTipo(x.target.value); setAte(PROPOSTAS); }}><option value="">Todos os tipos</option>{tipos.map((t) => <option key={t}>{t}</option>)}</select></div>
        <ul className="cadernos catalogo">{achou.slice(0, ate).map((p) => <li key={p[0]}><button onClick={() => abrir(nova(p[9] ?? GUIA_DE[p[5]] ?? "medio", "", p[6], p[0]))}><strong className="trecho">{[p[1], p[3]].filter(Boolean).join(" · ")}<small>{p[8].slice(0, 200)}{p[8].length > 200 && "…"}</small></strong><span>{p[5]}</span></button></li>)}</ul>
        {achou.length > ate && <button className="mais" onClick={() => setAte(ate + PROPOSTAS)}>Mostrar mais</button>}{l && !achou.length && <p className="nada">Nenhuma proposta com esses filtros.</p>}
      </> : fonte === "vestibulares" ? (() => { const v = vest.filter((a) => (!prova || a.guia === prova) && w.every((y) => igual(`${a.exame} ${a.ano} ${a.tema} ${a.genero}`).includes(y))); return <>
        <ul className="cadernos catalogo">{v.slice(0, ate).map((a) => <li key={a.id}><button onClick={() => abrir(nova(a.guia, a.tema, e.guias.find((g) => g.id === a.guia)?.linhas ?? 30))}><strong className="trecho">{a.tema}<small>{a.genero}</small></strong><span>{a.exame} {a.ano}</span></button></li>)}</ul>{v.length > ate && <button className="mais" onClick={() => setAte(ate + PROPOSTAS)}>Mostrar mais</button>}{!v.length && <p className="nada">Ainda não há temas desta prova. Tire o filtro para ver os outros vestibulares.</p>}</>; })() : <>
        <ul className="cadernos catalogo">{enem.map(([ano, qual, t]) => <li key={ano + qual}><button onClick={() => abrir(nova("enem", t, 30))}><strong>{t}</strong><span>{ano}{qual !== "Regular" && ` · ${qual}`}</span></button></li>)}</ul>{!enem.length && <p className="nada">Nenhum tema com essas palavras.</p>}
        <p className="suave menor">{e.enem.fonte}</p></>}
    </>);
}

function Minhas({ l, abrir, temas }: { l: Guardada[]; abrir: (r: Texto) => void; temas: () => void }) {
  if (!l.length) return <div className="nada"><p>Você ainda não escreveu nada aqui.</p><button className="principal" onClick={temas}>Escolher um tema</button></div>;
  return <ul className="cadernos catalogo">{l.map(({ em, ...r }) => <li key={r.redacao}><button onClick={() => abrir(r)}><strong className="trecho">{r.tema || "Sem tema"}<small>{new Date(em).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" })} · {linhasDe(r.texto)} linhas · {relogio(r.segundos)}</small></strong><span className={r.pronta ? "pronta" : ""}>{r.pronta ? "Terminada" : "Rascunho"}</span></button></li>)}</ul>;
}

const C_ENEM = ["Escrita formal da língua", "Compreensão do tema e repertório", "Organização dos argumentos", "Coesão entre as partes", "Proposta de intervenção"];
function Escrever({ inicial, pendente, historico, e, gravar, voltar, para }: { inicial: Texto; pendente: boolean; historico: Guardada[]; e: Escrita; gravar: (r: Texto) => Promise<void>; voltar: () => void; para: string }) {
  const [r, setR] = useState(inicial), [anda, setAnda] = useState(false), [erro, setErro] = useState(""), [aviso, setAviso] = useState(""), [estudar, setEstudar] = useState(false), [apagar, setApagar] = useState(false), mp = useMaterial<Proposta>(r.proposta ? `proposta:${r.proposta}` : null), p = mp.dado, { dado: g } = useMaterial<Guia>(`guia:${r.guia}`);
  const atual = useRef(r), grava = useRef(gravar), caixa = useRef<HTMLTextAreaElement>(null); atual.current = r; grava.current = gravar;
  const [arquivo] = useState(() => salvador(inicial, (x) => grava.current(x), pendente)), [situacao, setSituacao] = useState(""), [versus, setVersus] = useState(false);
  const mudar = (x: Partial<Texto>) => { const n = { ...atual.current, ...x }; atual.current = n; setR(n); if (n.texto.trim()) try { guardarRascunho(localStorage, n); } catch { /* sem espaco: continua valendo o Salvar */ } };
  const guardar = async () => {
    const x = atual.current; let gravou: boolean;
    try { gravou = await arquivo.guardar(x); } catch (f) { if (x.sim) setSituacao("Não foi possível salvar. Vamos tentar de novo."); throw f; }
    if (!gravou) { setSituacao((v) => (v.startsWith("Não") ? "" : v)); return false; }
    setSituacao(`Salvo às ${new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`); setErro("");
    if (JSON.stringify(atual.current) === JSON.stringify(x)) largar(x); return true;
  };
  // sair da tela guarda o que mudou; se falhar, o rascunho local continua e entra na proxima abertura
  useEffect(() => () => { void guardar().catch((f) => avisarFalha(`A redação não foi salva ao sair: ${f}. Abra Redação para conferir o rascunho e salvar de novo.`)); }, []);
  // a cada 20 segundos o texto novo tambem vai para o arquivo de dados: o rascunho local pode se perder numa queda
  useEffect(() => { const t = setInterval(() => { if (arquivo.devendo(atual.current)) void guardar().catch((f) => setErro(`O texto não foi salvo: ${f}. Vamos tentar de novo.`)); }, 20_000); return () => clearInterval(t); }, []);
  useEffect(() => { if (!anda) return; const t = setInterval(() => mudar({ segundos: Math.min(360_000, atual.current.segundos + 1) }), 1000); return () => clearInterval(t); }, [anda]);
  useEffect(() => { if (p && !r.tema) mudar({ tema: [p.evento, p.ano, p.rotulo].filter(Boolean).join(" · ") }); }, [p]);
  const salvar = async (x: Partial<Texto> = {}, diz = "Guardado.") => { mudar(x); setErro(""); try { const gravou = await guardar(); setAviso(gravou && diz === "Guardado." ? "" : diz); } catch (f) { setAviso(""); setErro(`O texto não foi guardado. ${f}`); } };
  // so sai da tela depois de a retirada ser gravada
  const tirar = async () => { mudar({ sim: false }); setErro(""); try { await guardar(); voltar(); } catch (f) { mudar({ sim: true }); setApagar(false); setAviso(""); setErro(`Não foi possível tirar da lista. O texto continua nela. ${f}`); } };
  const reescrever = () => { setEstudar(false); setVersus(false); void salvar({ pronta: false, notas: [] }, ""); setTimeout(() => caixa.current?.focus()); };
  // terminar de novo sem mudar nada traz de volta a avaliacao daquela versao
  const terminar = () => { setAnda(false); const u = historico.at(-1), x = atual.current; void salvar({ pronta: true, ...(u && u.texto === x.texto && u.guia === x.guia && !x.notas.length ? { notas: u.notas } : {}) }); };
  const n = linhasDe(r.texto), enunciado = p?.enunciado ?? r.tema, max = r.linhas, titulo = p ? [p.evento, p.rotulo].filter(Boolean).join(" · ") : r.tema || "Escrever";
  const quesitos: [string, [number, string][]][] = p?.quesitos.length ? p.quesitos : r.guia === "enem" ? C_ENEM.map((c) => [c, [0, 40, 80, 120, 160, 200].map((v) => [v, `${v} pontos`] as [number, string])]) : (g?.confere ?? []).map((c) => [c, [[0, "Ainda não"], [1, "Sim"]]]);
  const nota = (c: string) => r.notas.find((x) => x[0] === chaveQuesito(c))?.[1] ?? null, dar = (c: string, v: number, m: number) => { const notas: Texto["notas"] = [...r.notas.filter((x) => x[0] !== chaveQuesito(c)), [chaveQuesito(c), v, m]]; if (notas.length > 20 || !(v >= 0 && v <= 1000 && m >= 0 && m <= 1000)) setErro("Esta nota não pode ser guardada: o limite é de 20 quesitos, com valores de 0 a 1000."); else mudar({ notas }); }, soma = estimativa(C_ENEM, r.notas);
  const naoCabe = quesitos.length > 20 ? "Esta prova tem mais de 20 quesitos: o aplicativo guarda a nota de até 20." : quesitos.some(([, op]) => op.some(([v]) => !(v >= 0 && v <= 1000))) ? "Esta prova tem notas fora de 0 a 1000, que o aplicativo não guarda." : "";
  if (r.proposta && p === undefined && !mp.erro) return <Espera {...mp} voltar={voltar} />;
  return (
    <>
      <Volta titulo={titulo} voltar={voltar} para={para} />
      {r.proposta && !p && <section className="cartao"><p role="alert" className="erro">O enunciado desta proposta não abriu. {mp.erro} Seu texto continua aqui.</p><div className="acoes esquerda"><button onClick={mp.tentar}>Tentar de novo</button></div></section>}
      {p && <section className="cartao"><p className="suave">{[p.orgao, p.ano, p.prova, p.tipo].filter(Boolean).join(" · ")}</p><div className="enunciado">{p.enunciado.split("\n").filter((x) => x.trim()).map((x, i) => <p key={i}>{x}</p>)}</div></section>}
      {!r.proposta && !inicial.tema && <label className="campo">Tema<input value={r.tema} maxLength={600} placeholder="Escreva ou cole o tema" onChange={(x) => mudar({ tema: limparLinha(x.target.value) })} /></label>}
      {g && <details className="topico"><summary><span>Roteiro para montar o texto</span><small>{g.nome}</small></summary><div className="miolo">{g.cuidado && <p className="atencao"><strong>Cuidado:</strong> {g.cuidado}</p>}<ol className="roteiro">{g.passos.map((x) => <li key={x.nome}><h3>{x.nome} <small>{x.linhas}</small></h3><p>{x.faz}</p><p className="modelo">{x.apoio}</p></li>)}</ol></div></details>}
      {<label className="linha">Guia da prova <select value={r.guia} disabled={r.pronta} onChange={(x) => mudar(p?.quesitos.length ? { guia: x.target.value } : { guia: x.target.value, linhas: r.proposta ? r.linhas : e.guias.find((y) => y.id === x.target.value)!.linhas, notas: [] })}>{e.guias.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>}
      <section className="cartao escrita">
        <div className="contagem"><p role="timer" aria-label="Tempo">{relogio(r.segundos)}</p><p className={max && n > max ? "erro" : ""}>Cerca de {n}{max ? ` de ${max}` : ""} linhas</p><p>{palavrasDe(r.texto).length} palavras</p><p>{paragrafosDe(r.texto).length} parágrafos</p>{!r.pronta && <button onClick={() => setAnda(!anda)}>{anda ? "Pausar tempo" : r.segundos ? "Continuar tempo" : "Contar tempo"}</button>}</div>
        <textarea ref={caixa} value={r.texto} readOnly={r.pronta} aria-label="Seu texto" placeholder="Escreva aqui. Cada parágrafo começa em uma linha nova." maxLength={30000} spellCheck lang="pt-BR" rows={18} onChange={(x) => { setAviso(""); mudar({ texto: limparTexto(x.target.value) }); }} />
        {erro && <p role="alert" className="erro">{erro}</p>}{aviso && <p role="status" className="suave">{aviso}</p>}<p className="suave menor" aria-live="polite">{situacao}</p>
        <div className="acoes esquerda">{r.pronta ? <><button onClick={reescrever}>Reescrever</button>{historico.length > 1 && <button aria-expanded={versus} aria-controls="comparacao" onClick={() => setVersus(!versus)}>Comparar versões</button>}</> : <><button className="principal" disabled={!r.texto.trim()} onClick={terminar}>Terminei</button><button disabled={!r.texto.trim()} onClick={() => void salvar()}>Salvar rascunho</button>{p?.padrao && !estudar && <button className="discreto" onClick={() => setEstudar(true)}>Só ler o padrão da banca</button>}</>}
          {(inicial.texto || arquivo.salvo() !== inicial) && (apagar ? <><button className="discreto" onClick={() => setApagar(false)}>Cancelar</button><button onClick={() => void tirar()}>Tirar da minha lista</button></> : <button className="discreto" onClick={() => setApagar(true)}>Tirar da lista</button>)}</div>
      </section>
      {r.pronta && versus && historico.length > 1 && <Versoes l={historico} quesitos={quesitos} enem={p ? null : C_ENEM} />}
      {r.pronta && <Avisos l={conferir(r.texto, enunciado, max)} />}
      {(r.pronta || estudar) && p?.padrao && <section className="cartao"><h2>{p.definitivo ? "Padrão de resposta definitivo da banca" : "Padrão de resposta preliminar da banca"}</h2><div className="enunciado">{p.padrao.split("\n").filter((x) => x.trim()).map((x, i) => <p key={i}>{x}</p>)}</div></section>}
      {r.pronta && quesitos.length > 0 && <section className="cartao"><h2>Avalie o seu texto</h2>{naoCabe && <p role="alert" className="atencao">{naoCabe}</p>}<p className="suave">{p?.quesitos.length ? "São os quesitos da própria banca. Compare com o padrão e escolha o que descreve melhor a sua resposta." : "Releia com calma e responda com sinceridade. É a sua avaliação, não uma nota oficial."}</p>
        {quesitos.map(([c, op]) => { const m = Math.max(...op.map((x) => x[0])); return <fieldset className="modos" key={c}><legend>{c}</legend>{r.guia === "enem" && !p ? <select aria-label={c} value={nota(c) ?? ""} onChange={(x) => dar(c, Number(x.target.value), m)}><option value="" disabled>Escolher</option>{op.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select> : op.map(([v, t]) => <label className="escolha" key={v}><input type="radio" name={c} checked={nota(c) === v} onChange={() => dar(c, v, m)} /><span>{t}</span></label>)}</fieldset>; })}
        {r.guia === "enem" && !p && soma.feitas > 0 && <p role="status">{soma.total === null ? <><strong>Parcial: {soma.feitas} de {C_ENEM.length} competências.</strong> O total aparece quando as {C_ENEM.length} tiverem nota.</> : <><strong>Sua estimativa: {soma.total} de 1000.</strong> Quem corrige de verdade pode ver diferente.</>}</p>}
        <button className="principal" onClick={() => void salvar({}, "Avaliação guardada.")}>Guardar avaliação</button></section>}
    </>);
}

function Avisos({ l }: { l: string[] }) { return <section className="cartao"><h2>Conferência automática</h2>{l.length ? <Pontos l={l} /> : <p>Nada chamou atenção no tamanho, nas repetições nem em cópia do enunciado.</p>}<p className="suave menor">Só olha a forma. Argumento, gramática e conteúdo dependem da sua leitura.</p></section>; }

function Conta() {
  const [v, setV] = useState({ c: "20", e: "4", l: "28", k: "4" }), n = (x: string) => Number(x.replace(",", ".")), ok = Object.values(v).every((x) => x.trim() && Number.isFinite(n(x)) && n(x) >= 0) && n(v.l) > 0, nota = ok ? notaCebraspe(n(v.c), n(v.e), n(v.l), n(v.k)) : 0, d = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  const campo = (k: keyof typeof v, t: string) => <label className="campo">{t}<input inputMode="decimal" value={v[k]} onChange={(x) => setV({ ...v, [k]: x.target.value })} /></label>;
  return (
    <section className="cartao novo"><h2>Desconto por erro de português no Cebraspe</h2><p className="suave">A banca tira da nota de conteúdo os erros divididos pelas linhas escritas. O multiplicador muda em cada edital: nos que lemos, foi 4 na Polícia Federal e 8 no STM.</p>
      <div className="dupla">{campo("c", "Nota de conteúdo")}{campo("k", "Multiplicador do edital")}{campo("e", "Erros de língua")}{campo("l", "Linhas escritas")}</div>
      <p role="status">{ok ? <><strong>Nota final: {d(nota)}.</strong> Os erros tiraram {d(n(v.c) - nota)}.</> : "Preencha os quatro campos com números. As linhas precisam ser mais que zero."}</p>
    </section>);
}
