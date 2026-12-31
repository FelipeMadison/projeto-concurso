import { termoDoTopico } from "../nucleo/prioridade.ts";
import { useEffect, useRef, useState } from "react";
import { useMaterial, type Indice, type MateriaDe } from "../apoio/material.ts";
import { ETAPAS, LIMITES, chaveMarca, cobertura, diasAte, lerEditais, lerPeso, lerRascunho, limparEdital, normal, problemaPeso, proximos, quebrar, reconciliar, validar, type Contagem, type EditalDados, type Etapa, type Marca, type RascunhoEdital, type RascunhoMateria } from "../nucleo/edital.ts";
import { limparTexto } from "../nucleo/escrita.ts";
import type { Geral } from "../nucleo/tipos.ts";
import "../estilos/edital.css";

type Gravar = (tipo: Geral["tipo"], corpo: unknown) => Promise<void>;
type Props = { gerais: Geral[]; gravarGeral: Gravar; resolver: (materia: string, busca?: string) => void; estudar: (materia: string) => void; raioX: (materia: string) => void };
const ROTULO: Record<Etapa, string> = { teoria: "Teoria", questoes: "Questões", revisao: "Revisão" };
const COM: Record<Etapa, string> = { teoria: "com teoria", questoes: "com questões", revisao: "com revisão" };
const ATUAL = "edital-atual", RASCUNHO = "edital-rascunho";
const guardado = () => { try { return lerRascunho(localStorage.getItem(RASCUNHO)); } catch { return null; } };
const apagarRascunho = () => { try { localStorage.removeItem(RASCUNHO); } catch { /* sem armazenamento, nao ha rascunho */ } };
const lembrado = () => { try { return localStorage.getItem(ATUAL) ?? ""; } catch { return ""; } };

export function Edital({ gerais, gravarGeral, resolver, estudar, raioX }: Props) {
  const { editais, marcas } = lerEditais(gerais), indice = useMaterial<Indice>("indice");
  const [escolhido, setEscolhido] = useState(lembrado), [recuperado, setRecuperado] = useState(guardado), [form, setForm] = useState<EditalDados | "novo" | null>(() => (recuperado ? (editais.find((x) => x.id === recuperado.id) ?? "novo") : null)), [erro, setErro] = useState<{ onde: string; texto: string } | null>(null), [pendentes, setPendentes] = useState<Record<string, boolean>>({});
  const emCurso = useRef(new Set<string>());
  const e = editais.find((x) => x.id === escolhido) ?? editais.find((x) => !x.arquivado) ?? editais[0];
  const escolher = (id: string) => { setEscolhido(id); setErro(null); try { localStorage.setItem(ATUAL, id); } catch { /* so a preferencia se perde */ } };
  const falhou = (onde: string, x: unknown) => setErro({ onde, texto: `Não foi possível gravar: ${x instanceof Error ? x.message : String(x)}. Tente de novo.` });
  const gravar = (tipo: "edital" | "edital_marca", corpo: EditalDados | Marca) => gravarGeral(tipo, corpo);
  const aviso = (onde: string) => erro?.onde === onde && <p role="alert" className="erro">{erro.texto}</p>;

  const fechar = () => { apagarRascunho(); setRecuperado(null); setForm(null); };
  if (form) return <Cadastro inicial={form === "novo" ? null : form} recuperado={recuperado} materias={indice.dado?.materias} erroIndice={indice.erro} cancelar={fechar} salvar={async (novo) => { await gravar("edital", novo); escolher(novo.id); fechar(); }} />;
  if (!e) return (
    <section className="edital" aria-labelledby="edital-titulo">
      <h2 id="edital-titulo">Edital verticalizado</h2>
      <p className="suave">Liste as matérias do seu concurso e marque teoria, questões e revisão de cada tópico.</p>
      <div className="ed-acoes"><button className="principal" onClick={() => setForm("novo")}>Cadastrar edital</button></div>
    </section>
  );

  const c = cobertura(e, marcas), doApp = new Map((indice.dado?.materias ?? []).map((m) => [normal(m.nome), m.nome]));
  const marcar = async (topico: string, etapa: Etapa, feito: boolean, materia: string) => {
    const k = chaveMarca(e.id, topico, etapa);
    if (emCurso.current.has(k)) return;
    emCurso.current.add(k); setPendentes((p) => ({ ...p, [k]: feito })); setErro(null);
    try { await gravar("edital_marca", { edital: e.id, topico, etapa, feito }); } catch (x) { falhou(materia, x); }
    emCurso.current.delete(k); setPendentes(({ [k]: _, ...resto }) => resto);
  };
  const arquivar = async () => { setErro(null); try { await gravar("edital", { ...e, arquivado: !e.arquivado }); escolher(e.arquivado ? e.id : (editais.find((x) => x.id !== e.id && !x.arquivado)?.id ?? e.id)); } catch (x) { falhou("topo", x); } };
  const dias = e.prova ? diasAte(e.prova) : null;
  const quando = dias === null ? "" : dias > 1 ? `Faltam ${dias} dias para a prova` : dias === 1 ? "A prova é amanhã" : dias === 0 ? "A prova é hoje" : `Prova em ${e.prova!.split("-").reverse().join("/")}`;
  const sugestoes = proximos(e, marcas);

  return (
    <section className="edital" aria-labelledby="edital-titulo">
      <h2 id="edital-titulo">Edital verticalizado</h2>
      {editais.length > 1 && <label className="ed-campo">Edital<select value={e.id} onChange={(ev) => escolher(ev.target.value)}>
        {[false, true].map((arq) => editais.some((x) => x.arquivado === arq) && <optgroup key={String(arq)} label={arq ? "Arquivados" : "Em uso"}>{editais.filter((x) => x.arquivado === arq).map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</optgroup>)}
      </select></label>}
      <div>
        <h3>{e.nome}</h3>
        <p className="suave">{[e.banca, quando, e.arquivado && "Arquivado"].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="ed-acoes">
        <button onClick={() => setForm(e)}>Editar</button>
        <button onClick={() => void arquivar()}>{e.arquivado ? "Desarquivar" : "Arquivar"}</button>
        <button className="discreto" onClick={() => setForm("novo")}>Novo edital</button>
      </div>
      {aviso("topo")}

      <Barras c={c.geral} fracao={c.fracao} nome={e.nome} />
      <p className="suave menor">{c.ponderada ? "As porcentagens são ponderadas pelo peso de cada matéria." : e.materias.some((m) => m.peso !== null) ? "Sem ponderação: falta o peso de alguma matéria." : "Sem ponderação: cada tópico conta igual."}</p>

      {sugestoes.length > 0 && <div className="ed-proximos">
        <h3>Próximos tópicos</h3>
        <ol>{sugestoes.map((s) => <li key={s.topico.id}><strong>{s.topico.nome}</strong><span className="suave menor">{s.materia}: {s.motivo}</span></li>)}</ol>
      </div>}

      {e.materias.map((m, i) => { const app = doApp.get(normal(m.nome)); return (
        <details key={`${e.id}-${m.nome}`} className="topico">
          <summary><span>{m.nome}</span><small>{c.materias[i].teoria} de {c.materias[i].total} com teoria{m.peso !== null ? ` · peso ${String(m.peso).replace(".", ",")}` : ""}</small></summary>
          <div className="ed-corpo">
            <Barras c={c.materias[i]} nome={m.nome} />
            {app && <div className="ed-acoes"><button onClick={() => estudar(app)} aria-label={`Estudar ${m.nome}`}>Estudar</button><button onClick={() => resolver(app)} aria-label={`Resolver questões de ${m.nome}`}>Resolver questões</button></div>}
            {aviso(m.nome)}
            <ul className="ed-topicos">{m.topicos.map((t) => <li key={t.id}>
              <span>{t.nome}</span><span className="ed-acoes"><button type="button" className="discreto" aria-label={`Estudar questões de ${t.nome}`} onClick={() => resolver(app ?? "", termoDoTopico(t.nome))}>Estudar questões</button>{app && <button type="button" className="discreto" aria-label={`Raio-X de ${m.nome}, a partir de ${t.nome}`} onClick={() => raioX(app)}>Raio-X</button>}</span>
              <div role="group" aria-label={t.nome} className="ed-marcas">{ETAPAS.map((et) => { const k = chaveMarca(e.id, t.id, et); return (
                <label key={et} className="ed-marca"><input type="checkbox" aria-label={`${ROTULO[et]}: ${t.nome}`} checked={pendentes[k] ?? marcas.has(k)} onChange={(ev) => void marcar(t.id, et, ev.target.checked, m.nome)} />{ROTULO[et]}</label>
              ); })}</div>
            </li>)}</ul>
          </div>
        </details>
      ); })}
    </section>
  );
}

function Barras({ c, fracao, nome }: { c: Contagem; fracao?: Record<Etapa, number>; nome: string }) {
  return <div className="ed-barras">{ETAPAS.map((et) => { const f = fracao ? fracao[et] : c.total ? c[et] / c.total : 0, texto = `${c[et]} de ${c.total} tópicos ${COM[et]}`; return (
    <div key={et}><span>{texto} ({Math.round(100 * f)}%)</span><progress max={1} value={f} aria-label={`${nome}: ${texto}`} /></div>
  ); })}</div>;
}

type Rasc = RascunhoMateria;
const novoId = () => crypto.randomUUID();
/** Materia do app: topicos marcaveis. Colada: um topico por linha. */
function rascunho(nome: string, peso: number | null, antigos: Rasc["antigos"], app: MateriaDe | undefined): Rasc {
  const tem = new Set(antigos.map((t) => normal(t.nome)));
  const doApp = app && (!antigos.length || antigos.some((t) => app.topicos.some((n) => normal(n) === normal(t.nome))));
  const lista = doApp ? [...antigos.map((t) => ({ ...t, marcado: true })), ...reconciliar(app.topicos, [], novoId).filter((t) => !tem.has(normal(t.nome))).map((t) => ({ ...t, marcado: !antigos.length }))] : null;
  return { chave: novoId(), nome, peso: peso === null ? "" : String(peso).replace(".", ","), antigos, lista, texto: antigos.map((t) => t.nome).join("\n") };
}

function Cadastro({ inicial, recuperado, materias, erroIndice, salvar, cancelar }: { inicial: EditalDados | null; recuperado: RascunhoEdital | null; materias: MateriaDe[] | undefined; erroIndice: string; salvar: (e: EditalDados) => Promise<void>; cancelar: () => void }) {
  const achar = (n: string) => materias?.find((m) => normal(m.nome) === normal(n));
  const [veio] = useState(recuperado);
  const [id] = useState(() => veio?.id ?? inicial?.id ?? novoId()), [nome, setNome] = useState(veio?.nome ?? inicial?.nome ?? ""), [banca, setBanca] = useState(veio?.banca ?? inicial?.banca ?? ""), [prova, setProva] = useState(veio?.prova ?? inicial?.prova ?? "");
  const [lista, setLista] = useState<Rasc[]>(() => veio?.lista ?? (inicial?.materias ?? []).map((m) => rascunho(m.nome, m.peso, m.topicos, achar(m.nome))));
  const [escolha, setEscolha] = useState(""), [colaNome, setColaNome] = useState(veio?.colaNome ?? ""), [cola, setCola] = useState(veio?.cola ?? ""), [erros, setErros] = useState<string[]>([]), [dito, setDito] = useState(""), [ocupado, setOcupado] = useState(false);
  // so vira rascunho o que saiu do ponto de partida
  const agora = JSON.stringify({ id, nome, banca, prova, colaNome, cola, lista } satisfies RascunhoEdital), [partida] = useState(() => (veio ? "" : agora));
  useEffect(() => { if (agora === partida) return apagarRascunho(); try { localStorage.setItem(RASCUNHO, agora); } catch { /* sem espaco: o formulario segue na tela */ } }, [agora]);
  const mudar = (chave: string, x: Partial<Rasc>) => setLista((l) => l.map((m) => (m.chave === chave ? { ...m, ...x } : m)));
  const usadas = new Set(lista.map((m) => normal(m.nome))), areas = [...new Set((materias ?? []).map((m) => m.area))], cheio = lista.length >= LIMITES.materias;
  const adicionar = () => { const m = achar(escolha); if (!m) return; setLista((l) => [...l, rascunho(m.nome, null, [], m)]); setEscolha(""); setDito(`${m.nome} adicionada, com ${m.topicos.length} tópicos.`); };
  const separar = () => {
    const itens = quebrar(cola), n = colaNome.trim();
    if (!n || !itens.length) return setDito("Informe o nome da matéria e cole o conteúdo.");
    if (usadas.has(normal(n))) return setDito(`${n} já está na lista. Edite os tópicos dela abaixo.`);
    setLista((l) => [...l, { chave: novoId(), nome: n, peso: "", antigos: [], lista: null, texto: itens.join("\n") }]); setColaNome(""); setCola(""); setDito(`${n}: ${itens.length} tópicos separados. Confira antes de salvar.`);
  };
  // desabilitado, o botao perde o foco; depois de uma falha ele volta
  const botao = useRef<HTMLButtonElement>(null), falhou = useRef(false);
  useEffect(() => { if (!ocupado && falhou.current) { falhou.current = false; botao.current?.focus(); } }, [ocupado]);
  const enviar = async () => {
    const e = limparEdital({ id, nome, banca, prova: prova || null, arquivado: inicial?.arquivado ?? false, materias: lista.map((m) => ({
      nome: m.nome, peso: lerPeso(m.peso),
      topicos: m.lista ? m.lista.filter((t) => t.marcado).map(({ id, nome }) => ({ id, nome })) : reconciliar(limparTexto(m.texto.replace(/\t/g, " ")).split("\n"), m.antigos, novoId),
    })) });
    const problemas = validar(e);
    if (cola.trim()) problemas.push("Há conteúdo colado que ainda não foi separado em tópicos. Separe ou apague.");
    setErros(problemas); if (problemas.length) return;
    setOcupado(true);
    try { await salvar(e); } catch (x) { setErros([`Não foi possível gravar: ${x instanceof Error ? x.message : String(x)}. Nada do que você escreveu foi perdido; tente de novo.`]); falhou.current = true; setOcupado(false); }
  };

  return (
    <form className="edital" aria-labelledby="edital-titulo" noValidate onSubmit={(ev) => { ev.preventDefault(); void enviar(); }} aria-busy={ocupado}>
    {/* durante o envio nada muda: o que se digitasse agora sumiria quando o formulario fecha */}
    <fieldset className="ed-todo" disabled={ocupado}>
      <h2 id="edital-titulo">{inicial ? "Editar edital" : "Cadastrar edital"}</h2>
      {veio && <p role="status" className="suave menor">Rascunho recuperado.</p>}
      <label className="ed-campo">Nome do concurso<input type="text" autoFocus required maxLength={LIMITES.nome} value={nome} onChange={(e) => setNome(e.target.value)} /></label>
      <label className="ed-campo">Banca (opcional)<input type="text" maxLength={LIMITES.banca} value={banca} onChange={(e) => setBanca(e.target.value)} /></label>
      <label className="ed-campo">Data da prova (opcional)<input type="date" value={prova} onChange={(e) => setProva(e.target.value)} /></label>

      <fieldset>
        <legend>Matéria do aplicativo</legend>
        {erroIndice && <p role="alert" className="erro">Não foi possível abrir as matérias: {erroIndice}</p>}
        <label className="ed-campo">Matéria<select value={escolha} disabled={!materias} onChange={(e) => setEscolha(e.target.value)}>
          <option value="">{materias ? "Escolha uma matéria" : "Abrindo…"}</option>
          {areas.map((a) => <optgroup key={a} label={a}>{materias!.filter((m) => m.area === a && !usadas.has(normal(m.nome))).map((m) => <option key={m.nome} value={m.nome}>{m.nome}</option>)}</optgroup>)}
        </select></label>
        <div className="ed-acoes"><button type="button" disabled={!escolha || cheio} onClick={adicionar}>Adicionar matéria</button></div>
      </fieldset>

      <fieldset>
        <legend>Ou colar o conteúdo programático</legend>
        <label className="ed-campo">Nome da matéria<input type="text" maxLength={LIMITES.nome} value={colaNome} onChange={(e) => setColaNome(e.target.value)} /></label>
        <label className="ed-campo">Conteúdo copiado do edital<textarea rows={5} value={cola} onChange={(e) => setCola(e.target.value)} /></label>
        <div className="ed-acoes"><button type="button" disabled={!cola.trim() || cheio} onClick={separar}>Separar em tópicos</button></div>
      </fieldset>
      <p role="status" className="suave">{dito}</p>

      {lista.map((m) => (
        <fieldset key={m.chave}>
          <legend>{m.nome}</legend>
          <label className="ed-campo">Peso ou número de questões (opcional)<input type="text" inputMode="decimal" value={m.peso} aria-invalid={!!problemaPeso(m.peso)} onChange={(e) => mudar(m.chave, { peso: e.target.value })} />{problemaPeso(m.peso) && <small role="alert" className="erro">{problemaPeso(m.peso)}</small>}</label>
          {m.lista
            ? <details open={!inicial && lista.length === 1}><summary>{m.lista.filter((t) => t.marcado).length} de {m.lista.length} tópicos marcados</summary>
              <ul className="ed-escolhas">{m.lista.map((t) => <li key={t.id}><label className="ed-marca"><input type="checkbox" checked={t.marcado} onChange={(e) => mudar(m.chave, { lista: m.lista!.map((x) => (x.id === t.id ? { ...x, marcado: e.target.checked } : x)) })} />{t.nome}</label></li>)}</ul>
            </details>
            : <label className="ed-campo">Tópicos, um por linha ({m.texto.split("\n").filter((l) => l.trim()).length})<textarea rows={8} value={m.texto} onChange={(e) => mudar(m.chave, { texto: e.target.value })} />
              {m.antigos.length > 0 && <small className="suave">Mudar o texto de um tópico zera as marcas dele.</small>}</label>}
          <div className="ed-acoes"><button type="button" className="discreto" aria-label={`Tirar ${m.nome} do edital`} onClick={() => setLista((l) => l.filter((x) => x.chave !== m.chave))}>Tirar do edital</button></div>
        </fieldset>
      ))}

      {erros.length > 0 && <div role="alert" className="erro">{erros.map((x) => <p key={x}>{x}</p>)}</div>}
      <div className="ed-acoes"><button ref={botao} type="submit" className="principal">{ocupado ? "Salvando…" : "Salvar edital"}</button><button type="button" onClick={cancelar}>Cancelar</button></div>
    </fieldset>
    </form>
  );
}
