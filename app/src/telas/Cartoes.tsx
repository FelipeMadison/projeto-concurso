import { useEffect, useMemo, useRef, useState } from "react";
import { Falhou, type Lugar, Volta } from "./Estudar.tsx";
import { type Ficha, lerMaterial, type MateriaDe } from "../apoio/material.ts";
import { agenda, type CartaoDe, cartoesDe, materiasVencidas, passosDe, POR_SESSAO, type RespostaCartao, sessao } from "../nucleo/cartoes.ts";
import { igual } from "../nucleo/materias.ts";
import { dia } from "../nucleo/revisao.ts";
import { agendamento, guardar, lerGuardado, useGuardado } from "../apoio/guarda.ts";
import { previa, type Nota } from "../nucleo/fsrs.ts";
import { lerNotasFsrs } from "../nucleo/preferencias.ts";
import { Notas } from "../componentes/Notas.tsx";
import { lerMeus, paraSessao } from "../nucleo/meusCartoes.ts";
import { MeusCartoes } from "../componentes/MeusCartoes.tsx";
import type { Geral } from "../nucleo/tipos.ts";

const nc = (n: number) => `${n} ${n === 1 ? "cartão" : "cartões"}`;

/** Abre so as fichas pedidas. Materia que nao veio fica fora. */
function useFichas(materias: string[]) {
  const chave = materias.join("\n"), [r, setR] = useState<{ chave: string; fichas: Ficha[]; erro: string } | null>(null), [vez, setVez] = useState(0);
  useEffect(() => {
    let vale = true;
    Promise.all((chave ? chave.split("\n") : []).map((m) => lerMaterial<Ficha>(`ficha:${m}`))).then((l) => { if (vale) setR({ chave, fichas: l.filter((f) => f !== null), erro: "" }); }, (e) => { if (vale) setR({ chave, fichas: [], erro: String(e) }); });
    return () => { vale = false; };
  }, [chave, vez]);
  return { fichas: r?.chave === chave ? r.fichas : null, erro: r?.chave === chave ? r.erro : "", tentar: () => { setR(null); setVez((v) => v + 1); } };
}

export function Cartoes({ materias, busca, gerais, abrir }: { materias: MateriaDe[]; busca: string; gerais: Geral[]; abrir: (x: Lugar) => void }) {
  const hoje = dia(new Date()), a = useMemo(() => { const g = agendamento(); return agenda(gerais, g.retencao, g.notas, g.importados); }, [gerais]), { fichas, erro, tentar } = useFichas(materiasVencidas(a, hoje)), [meus] = useGuardado("cartoes-meus", lerMeus);
  const meusHoje = meus.filter((c) => (a.get(c.id)?.vence ?? hoje) <= hoje).length, deFicha = fichas && sessao(fichas.flatMap((f) => cartoesDe(f)), a, hoje, false, Infinity).filter((c) => !meus.some((m) => m.id === c.id)).length, n = deFicha === null ? null : deFicha + meusHoje, w = igual(busca).split(" ").filter(Boolean), l = materias.filter((m) => { const x = igual(m.nome); return w.every((y) => x.includes(y)); }), areas = [...new Set(l.map((m) => m.area))];
  return <>
    <section className="cartao"><h2>Para hoje</h2><p className="suave">Cartões de memória são perguntas curtas: tente responder de cabeça, veja a resposta e o app traz de volta o que você esqueceu.</p>
      {erro ? <Falhou texto={erro} tentar={tentar} /> : n === null ? <p>Abrindo…</p> : n ? <><p>{nc(n)} para rever{n > POR_SESSAO ? `, ${POR_SESSAO} por vez` : ""}.</p><button className="principal" onClick={() => abrir({ t: "cartoes" })}>Rever agora</button></> : <p className="suave">Nada para rever agora. Escolha uma matéria para ver cartões novos.</p>}
    </section>
    <MeusCartoes gerais={gerais} />
    {areas.map((area) => <section className="secao" key={area}><h2>{area}</h2><ul className="cadernos catalogo">{l.filter((m) => m.area === area).map((m) => <li key={m.nome}><button onClick={() => abrir({ t: "cartoes", materia: m.nome })}><strong>{m.nome}</strong></button></li>)}</ul></section>)}
    {!l.length && <p className="nada">Nada com esse nome. Tente uma palavra só.</p>}
  </>;
}

type Props = { materia?: string; topico?: string; gerais: Geral[]; gravarGeral: (tipo: Geral["tipo"], corpo: unknown, id?: string) => Promise<void>; voltar: () => void; para: string };
/** Sem materia: os vencidos de hoje. Com materia: vencidos e novos dela. */
export function SessaoCartoes({ materia, topico, gerais, gravarGeral, voltar, para }: Props) {
  const a = useMemo(() => { const g = agendamento(); return agenda(gerais, g.retencao, g.notas, g.importados); }, [gerais]), [meus] = useGuardado("cartoes-meus", lerMeus), [materias] = useState(() => (materia ? [materia] : materiasVencidas(a, dia(new Date())))), { fichas, erro, tentar } = useFichas(materias);
  const [fila, setFila] = useState<CartaoDe[] | null>(null), [i, setI] = useState(0), [virado, setVirado] = useState(false), [lembrados, setLembrados] = useState(0), [falha, setFalha] = useState(""), gravando = useRef(false), foco = useRef<HTMLElement>(null);
  const proprios = meus.filter((c) => (!materia || c.materia === materia) && (!topico || c.topico === topico)).map(paraSessao), ids = new Set(proprios.map((c) => c.id));
  const todos = fichas ? [...proprios, ...fichas.flatMap((f) => cartoesDe(f, topico)).filter((c) => !ids.has(c.id))] : undefined;
  // cartao proprio ainda nao visto ja vale para hoje
  const montar = (l: CartaoDe[]) => { const hoje = dia(new Date()), novos = materia ? [] : proprios.filter((c) => !a.has(c.id)); return [...sessao(l, a, hoje, !!materia), ...novos].slice(0, POR_SESSAO); };
  // a fila e montada uma vez: responder muda a agenda, nao a sessao em andamento
  useEffect(() => { if (!fila && todos && !erro) setFila(montar(todos)); }, [fila, fichas, erro, a, materia]);
  const atual = fila?.[i];
  useEffect(() => { if (virado || i > 0) foco.current?.focus({ preventScroll: true }); }, [i, virado]);
  // com FSRS sao quatro notas; nos prazos fixos, so lembrou ou nao
  const { retencao, notas: dadas, importados: trazidos } = agendamento();
  const antes = atual && retencao ? passosDe(atual.id, gerais, dadas, trazidos) : null;
  const prazos = antes && virado ? previa(antes, retencao!, new Date().toISOString()) : null;
  const responder = async (lembrou: boolean, nota?: Nota) => {
    if (!atual || !virado || gravando.current) return; gravando.current = true; setFalha("");
    const corpo: RespostaCartao = { id: atual.id, materia: atual.materia, lembrou }, id = crypto.randomUUID();
    try { if (nota) guardar("fsrs-notas", { ...lerNotasFsrs(lerGuardado("fsrs-notas")), [id]: nota }); await gravarGeral("cartao", corpo, id); setLembrados((n) => n + Number(lembrou)); setVirado(false); setI((x) => x + 1); } catch (e) { setFalha(String(e)); } finally { gravando.current = false; }
  };
  const avaliar = (n: Nota) => void responder(n > 1, n);
  /** Um cartao que o banco recusa nao segura os outros: segue sem gravar nada. */
  const pular = () => { setFalha(""); setVirado(false); setI((x) => x + 1); };
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (!atual || e.ctrlKey || e.altKey || e.metaKey || e.repeat || e.defaultPrevented || document.querySelector("dialog[open]") || t.closest("input, textarea, select, [contenteditable]")) return;
      // os numeros gravam: so valem com o foco no cartao
      if (!virado && (e.key === " " || e.key === "Enter") && !t.closest("button, summary, a")) { e.preventDefault(); setVirado(true); }
      else if (virado && (retencao ? "1234" : "12").includes(e.key) && e.key.length === 1 && foco.current?.contains(t)) { e.preventDefault(); if (retencao) avaliar(Number(e.key) as Nota); else void responder(e.key === "2"); }
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  const titulo = topico ?? materia ?? "Cartões para hoje", faltam = todos ? sessao(todos, a, dia(new Date()), !!materia).length + (materia ? 0 : proprios.filter((c) => !a.has(c.id)).length) : 0;
  return <>
    <Volta titulo={titulo} voltar={voltar} para={para} />
    {erro || (materia && fichas && !fichas.length && !proprios.length) ? <Falhou texto={erro || "Não encontrei a ficha desta matéria. Pode ter sido uma falha de leitura."} tentar={tentar} />
      : !fila ? <p>Abrindo…</p>
      : atual ? <section className="cartao memoria" ref={foco} tabIndex={-1} aria-label={`Cartão ${i + 1} de ${fila.length}`}>
        <p className="suave menor">Cartão {i + 1} de {fila.length} · {materia ? atual.topico : `${atual.materia}: ${atual.topico}`}</p>
        <p className="frente">{atual.frente}</p>
        {virado ? <><p className="verso">{atual.verso}</p>{retencao ? <Notas previa={prazos} teclas escolher={avaliar} /> : <div className="acoes esquerda"><button onClick={() => void responder(false)}>Não lembrei <kbd>1</kbd></button><button onClick={() => void responder(true)}>Lembrei <kbd>2</kbd></button></div>}</>
          : <><p className="suave">Responda de memória antes de ver.</p><button className="principal" onClick={() => setVirado(true)}>Mostrar resposta</button></>}
        {falha && <><p role="alert" className="erro">{falha}</p><div className="acoes esquerda"><button onClick={pular}>Pular este cartão</button></div></>}
      </section>
      : <section className="cartao memoria" ref={foco} tabIndex={-1}>
        {fila.length ? <p>Você viu {nc(fila.length)} e lembrou de {lembrados}.</p> : <p>{todos?.length ? "Nada para rever agora. Os cartões voltam no dia marcado." : materia ? "Este assunto ainda não tem cartões." : "Nada para rever agora."}</p>}
        <div className="acoes esquerda">{fila.length > 0 && faltam > 0 && <button onClick={() => { setFila(null); setI(0); setLembrados(0); }}>Ver mais {nc(faltam)}</button>}<button className="principal" onClick={voltar}>Voltar</button></div>
      </section>}
  </>;
}
