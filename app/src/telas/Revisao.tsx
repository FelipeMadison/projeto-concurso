import { useEffect, useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { Pdf } from "../componentes/Pdf.tsx";
import { Corpo, letrasDe, Opcoes } from "../componentes/Completa.tsx";
import { useTextos } from "../apoio/textos.ts";
import { letras } from "./Prova.tsx";
import { VirarCartao } from "../componentes/VirarCartao.tsx";
import { agendamento, guardar, lerGuardado } from "../apoio/guarda.ts";
import { previa, type Nota, type Passo } from "../nucleo/fsrs.ts";
import { lerNotasFsrs } from "../nucleo/preferencias.ts";
import { Notas } from "../componentes/Notas.tsx";
import { agenda, grupo, insegurosDe, POR_VEZ, type ParaRever, type Situacao } from "../nucleo/revisao.ts";
import type { Geral, Revisao, Texto } from "../nucleo/tipos.ts";

export { levantar, type ParaRever, type Situacao } from "../nucleo/revisao.ts";

/** Sem `gerais` e `gravarGeral`, a opcao nao aparece. */
type Opcao = { gerais?: Geral[]; gravarGeral?: (tipo: Geral["tipo"], corpo: unknown) => Promise<void> };

export const porExtenso = (d: string) => new Date(d + "T12:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long" });
const plural = (n: number) => `${n} ${n === 1 ? "questão" : "questões"}`;

function Inseguros({ gerais, gravarGeral }: Opcao) {
  const [ocupado, setOcupado] = useState(false), [erro, setErro] = useState("");
  if (!gerais || !gravarGeral) return null;
  const mudar = async (inseguros: boolean) => { if (ocupado) return; setOcupado(true); setErro(""); try { await gravarGeral("revisao_opcoes", { inseguros }); } catch (x) { setErro(String(x)); } setOcupado(false); };
  return (
    <>
      <label className="ed-marca suave"><input type="checkbox" checked={insegurosDe(gerais)} aria-busy={ocupado} onChange={(e) => void mudar(e.target.checked)} /> Incluir acertos por chute ou dúvida</label>
      {erro && <p role="alert" className="erro">Não foi possível confirmar a gravação: {erro}</p>}
    </>);
}
/** Avisos que o plano do dia nao mostra: a proxima data e as provas sem PDF. */
export function AvisoRevisao({ s, ...opcao }: { s: Situacao } & Opcao) {
  return (
    <>
      {!s.hoje.length && s.proxima && <p className="suave">Nada para rever hoje. As próximas questões voltam em {porExtenso(s.proxima)}.</p>}
      {s.semPdf.length > 0 && <p className="suave">Falta o PDF de: {s.semPdf.join(", ")}. Restaure a cópia que tem o arquivo para rever essas questões.</p>}
      <Inseguros {...opcao} />
    </>);
}

export function Rever({ itens: recebidos, sair, ...opcao }: { itens: ParaRever[]; sair: () => void } & Opcao) {
  const [itens] = useState(recebidos), [gravando, setGravando] = useState(false); // a lista nao muda no meio da sessao
  const [vez, setVez] = useState(0), [n, setN] = useState(0), [feitas, setFeitas] = useState<boolean[]>([]);
  const lista = useRef<ParaRever[]>([]), lidas = useRef(-1); if (lidas.current !== vez) { lidas.current = vez; lista.current = grupo(itens, vez); }
  const atual = lista.current[n], restam = itens.length - (vez + 1) * POR_VEZ, certas = feitas.filter(Boolean).length;
  const [pagina, setPagina] = useState(atual?.pagina ?? 1);
  useEffect(() => { if (atual) setPagina(atual.pagina); }, [atual]);
  const leitura = useTextos(lista.current.map((x) => x.caderno.id)), t = atual && leitura.de(atual.caderno.id, atual.questao);
  if (!atual) return (
    <main className="inicio"><h1>Revisão feita</h1>
      {feitas.length ? <p>Você reviu {plural(feitas.length)} e acertou {certas}.</p> : <p>Nenhuma questão foi respondida. Elas continuam na revisão.</p>}
      {feitas.length > 0 && <p className="suave">Como você já tinha visto essas questões, este resultado fica separado da nota das provas.</p>}
      <Inseguros {...opcao} />
      <div className="acoes"><button className={restam > 0 ? "" : "principal"} onClick={sair}>Voltar ao início</button>{restam > 0 && <button className="principal" onClick={() => { setVez(vez + 1); setN(0); }}>Rever mais {plural(Math.min(restam, POR_VEZ))}</button>}</div>
    </main>);
  return (
    <main className={t ? "prova lida" : "prova"}>
      <header className="topo"><button disabled={gravando} onClick={sair}>Voltar</button><h1>{atual.caderno.config.nome}</h1><span className="suave">{n + 1} de {lista.current.length}</span></header>
      {!t && <Pdf sha={atual.caderno.sha} pagina={pagina} mudar={setPagina} esconder />}
      <aside className="lado"><Questao t={t} key={`${atual.caderno.id} ${atual.questao}`} item={atual} pagina={pagina} gravando={setGravando} ultima={n + 1 === lista.current.length} feita={(ok) => setFeitas((f) => [...f, ok])} seguir={() => setN(n + 1)} /></aside>
    </main>
  );
}

function Questao({ t, item, pagina, gravando, ultima, feita, seguir }: { t: Texto | undefined; item: ParaRever; pagina: number; gravando: (sim: boolean) => void; ultima: boolean; feita: (acertou: boolean) => void; seguir: () => void }) {
  const { caderno, questao, gabarito, marcada } = item, c = caderno.config, nome = (l: string) => letras(c).find(([x]) => x === l)?.[1] ?? l;
  const [escolha, setEscolha] = useState<string | null | undefined>(undefined), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), [fim, setFim] = useState<{ acertou: boolean; volta: string | null } | null>(null);
  // o registro fica igual ate ser aceito: repetir nunca grava duas vezes
  const [nota, setNota] = useState<Nota | undefined>(undefined), [prazos, setPrazos] = useState<number[] | null>(null);
  const envio = useRef<{ id: string; corpo: Revisao } | null>(null), titulo = useRef<HTMLHeadingElement>(null), proxima = useRef<HTMLButtonElement>(null);
  useEffect(() => { titulo.current?.focus(); }, []);
  useEffect(() => { gravando(ocupado); return () => gravando(false); }, [ocupado]);
  useEffect(() => { if (fim) proxima.current?.focus(); }, [fim]);
  const conferir = async () => {
    if (ocupado || fim || escolha === undefined) return;
    envio.current ??= { id: crypto.randomUUID(), corpo: { questao, letra: escolha, pagina } }; setOcupado(true); setErro("");
    try { await api.registrar(envio.current.id, caderno.id, "revisao", envio.current.corpo); } catch (x) { setErro(String(x)); setOcupado(false); return; }
    await mostrar();
  };
  /** Depois de uma falha, a resposta pode ter sido gravada mesmo assim: confere antes de pular. */
  const pular = async () => {
    const id = envio.current?.id; if (!id) return seguir();
    setOcupado(true); let gravou: boolean;
    try { gravou = (await api.eventos(caderno.id)).some((e) => e.id === id); } catch (x) { setErro(String(x)); setOcupado(false); return; }
    if (gravou) { setErro(""); await mostrar(); } else seguir();
  };
  /** A data vem do historico gravado; se a leitura falhar, a resposta ja esta guardada. Com FSRS, guarda tambem o prazo de cada nota. */
  const ler = async () => {
    const g = agendamento(), passos = new Map<number, Passo[]>();
    return api.eventos(caderno.id).then((l) => {
      const vence = agenda(c, l, item.inseguro, g.retencao, { ...g, passos }).find((x) => x.questao === questao)?.vence, p = passos.get(questao);
      if (g.retencao && p && p.length > 1) { setPrazos(previa(p.slice(0, -1), g.retencao, p[p.length - 1].quando)); setNota(g.notas[envio.current!.id] ?? (p[p.length - 1].certa ? 3 : 1)); }
      return vence;
    }, () => undefined);
  };
  const avaliar = async (n: Nota) => {
    try { guardar("fsrs-notas", { ...lerNotasFsrs(lerGuardado("fsrs-notas")), [envio.current!.id]: n }); } catch (x) { setErro(String(x)); return; }
    setNota(n); const volta = await ler(); setFim((f) => f && { ...f, volta: volta === undefined ? "" : volta });
  };
  const mostrar = async () => {
    const acertou = envio.current!.corpo.letra === gabarito;
    const volta = await ler();
    feita(acertou); setFim({ acertou, volta: volta === undefined ? "" : volta }); setOcupado(false);
  };
  return (
    <form className="rever-questao" onSubmit={(e) => { e.preventDefault(); void conferir(); }}>
      <h2 ref={titulo} tabIndex={-1}>Questão {questao}</h2>{t && <Corpo t={t} sha={caderno.sha} ordem={questao} titulo={c.nome} />}
      {!marcada && !fim && <p className="suave">Você deixou esta em branco na prova. {!t && " Se ela não estiver nesta página, procure nas próximas."}</p>}
      {t ? <Opcoes opcoes={letrasDe(t, c)} escolha={escolha} mudar={setEscolha} travada={ocupado || !!fim || !!envio.current} certa={fim ? gabarito : null} naoSei /> : <fieldset disabled={ocupado || !!fim || !!envio.current}><legend>Sua resposta</legend>
        <div className="opcoes">{letras(c).map(([l, t]) => <label key={l} className="opcao"><input type="radio" name="r" checked={escolha === l} onChange={() => setEscolha(l)} /><span>{t}</span></label>)}
          <label className="opcao"><input type="radio" name="r" checked={escolha === null} onChange={() => setEscolha(null)} /><span>Não sei</span></label></div>
      </fieldset>}
      <div role="status">{fim && <div className={`retorno ${fim.acertou ? "bom" : "ruim"}`}><strong>{fim.acertou ? "Você acertou" : escolha === null ? "Ainda não" : "Você errou"}</strong>
        <p>Resposta certa: {nome(gabarito)}. {marcada ? `Na primeira vez, você marcou ${nome(marcada)}.` : "Na primeira vez, você deixou em branco."}</p>
        {fim.volta !== "" && <p>{fim.volta ? `Ela volta em ${porExtenso(fim.volta)}.` : "Três acertos seguidos: ela saiu da revisão."}</p>}
        {!fim.acertou && <p><VirarCartao t={t} caderno={caderno.id} questao={questao} gabarito={gabarito} /></p>}</div>}</div>
      {fim && prazos && <Notas previa={prazos} marcada={nota} podem={fim.acertou ? [1, 2, 3, 4] : [1]} escolher={(n) => void avaliar(n)} />}
      {fim && prazos && <Notas previa={prazos} marcada={nota} podem={fim.acertou ? [1, 2, 3, 4] : [1]} escolher={(n) => void avaliar(n)} />}
      {erro && <p role="alert" className="erro">Não foi possível confirmar a gravação: {erro}</p>}
      <div className="acoes">{fim ? <button ref={proxima} type="button" className="principal" onClick={seguir}>{ultima ? "Terminar" : "Próxima questão"}</button>
        : <><button type="button" disabled={ocupado} onClick={() => void pular()}>Deixar para depois</button><button className="principal" disabled={escolha === undefined || ocupado}>{erro ? "Tentar de novo" : "Conferir"}</button></>}</div>
    </form>
  );
}
