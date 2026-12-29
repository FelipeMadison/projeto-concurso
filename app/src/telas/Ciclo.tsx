import { useEffect, useState } from "react";
import { useGuardado } from "../apoio/guarda.ts";
import { decorrido, horas, lerCiclo, MODELOS, proximas, pular, registrar, sequencia, tempo, type Ciclo as Dados, type Foco, type Registro } from "../nucleo/ciclo.ts";
import { lerEditais } from "../nucleo/edital.ts";
import { dia } from "../nucleo/revisao.ts";
import type { Geral } from "../nucleo/tipos.ts";

const TIPOS: [Registro["tipo"], string][] = [["teoria", "Teoria"], ["leitura", "Leitura"], ["questoes", "Questões fora do app"], ["outro", "Outro"]];
const relogio = (ms: number) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return `${h ? `${h}:` : ""}${String(Math.floor(s / 60) % 60).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; };

export function Ciclo({ gerais, materias }: { gerais: Geral[]; materias: string[] }) {
  const [c, gravar] = useGuardado("ciclo", lerCiclo), [erro, setErro] = useState("");
  const salvar = (x: Dados) => { try { gravar(x); setErro(""); } catch { setErro("Não foi possível guardar: o espaço deste computador para o aplicativo está cheio."); } };
  const fila = proximas(c, 6), edital = lerEditais(gerais).editais.filter((e) => !e.arquivado).at(-1);
  const trazer = () => { if (!edital) return; const maior = Math.max(1, ...edital.materias.map((m) => m.peso ?? 1));
    const novos = edital.materias.filter((m) => !c.itens.some((i) => i.materia === m.nome)).map((m) => ({ materia: m.nome, peso: Math.max(1, Math.round(((m.peso ?? 1) / maior) * 5)) }));
    salvar({ ...c, itens: [...c.itens, ...novos] }); };
  const semana = new Date(); semana.setDate(semana.getDate() - 6);
  const hoje = horas(c.registros, dia(new Date())), sete = horas(c.registros, dia(semana)), tudo = horas(c.registros);
  return <>
    <h1>Ciclo e horas</h1>
    {erro && <p role="alert" className="erro">{erro}</p>}
    <Sessao c={c} salvar={salvar} vez={fila[0]} />
    <section className="cartao" aria-labelledby="t-fila"><h2 id="t-fila">Ciclo de estudos</h2>
      <p className="suave">As matérias se revezam conforme o peso. Não há dia marcado: se você parar, continua de onde parou, sem acumular atraso.</p>
      {!c.itens.length ? <><p>Seu ciclo está vazio. {edital ? "Traga as matérias do edital, comece por um modelo ou inclua uma abaixo." : "Comece por um modelo ou inclua a primeira matéria abaixo."} Você pode mudar tudo depois.</p>
        <div className="acoes esquerda" role="group" aria-label="Modelos de ciclo">{MODELOS.map((m) => <button key={m.nome} onClick={() => salvar({ ...c, itens: m.itens, posicao: 0, feito: 0 })}>{m.nome}</button>)}</div></> : <>
        <ol className="fila-ciclo">{fila.map((m, i) => <li key={i} aria-current={i === 0 ? "step" : undefined}>{m}{i === 0 && c.feito > 0 && <small className="suave"> {tempo(c.feito)} de {tempo(c.bloco)}</small>}</li>)}</ol>
        <p className="suave menor">Uma volta completa tem {sequencia(c.itens).length} blocos de {tempo(c.bloco)}.</p>
        <div className="acoes esquerda"><button className="discreto" onClick={() => salvar(pular(c))}>Pular a matéria da vez</button></div>
        <ul className="pesos">{c.itens.map((it) => <li key={it.materia}><span>{it.materia}</span>
          <label>Peso<select value={it.peso} onChange={(e) => salvar({ ...c, itens: c.itens.map((x) => (x.materia === it.materia ? { ...x, peso: Number(e.target.value) } : x)) })}>{Array.from({ length: 10 }, (_, n) => <option key={n}>{n + 1}</option>)}</select></label>
          <button className="discreto" aria-label={`Tirar ${it.materia} do ciclo`} onClick={() => salvar({ ...c, itens: c.itens.filter((x) => x.materia !== it.materia) })}>Tirar</button></li>)}</ul>
      </>}
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, m = String(new FormData(f).get("materia")).trim(); if (m && !c.itens.some((i) => i.materia === m)) salvar({ ...c, itens: [...c.itens, { materia: m, peso: 1 }] }); f.reset(); }}>
        <label>Matéria<input name="materia" list="lista-materias" required maxLength={120} /></label><button>Incluir no ciclo</button>
        {edital && <button type="button" onClick={trazer}>Trazer matérias do edital</button>}
        <label>Duração do bloco<select value={c.bloco} onChange={(e) => salvar({ ...c, bloco: Number(e.target.value) })}>{[...new Set([25, 40, 50, 60, 90, 120, c.bloco])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{tempo(n)}</option>)}</select></label>
      </form>
      <datalist id="lista-materias">{materias.map((m) => <option key={m} value={m} />)}</datalist>
    </section>
    <section className="cartao" aria-labelledby="t-horas"><h2 id="t-horas">Horas líquidas</h2>
      <p>Hoje: <strong>{tempo(hoje.total)}</strong>. Últimos 7 dias: <strong>{tempo(sete.total)}</strong>. No total: <strong>{tempo(tudo.total)}</strong>.</p>
      {sete.porMateria.length > 0 && <table className="tabela esquerda"><caption className="suave">Últimos 7 dias por matéria</caption><tbody>{sete.porMateria.map(([m, n]) => <tr key={m}><th scope="row">{m}</th><td>{tempo(n)}</td></tr>)}</tbody></table>}
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); const f = e.currentTarget, d = new FormData(f), quando = String(d.get("dia"));
        salvar(registrar(c, { id: crypto.randomUUID(), materia: String(d.get("materia")).trim(), minutos: Math.round(Number(d.get("minutos"))), tipo: d.get("tipo") as Registro["tipo"], origem: "manual", quando: `${quando}T12:00:00` })); f.reset(); }}>
        <label>Matéria estudada<input name="materia" list="lista-materias" required maxLength={120} /></label>
        <label>Minutos<input name="minutos" type="number" required min={1} max={720} /></label>
        <label>Tipo<select name="tipo">{TIPOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
        <label>Dia<input name="dia" type="date" required defaultValue={dia(new Date())} max={dia(new Date())} /></label>
        <button>Lançar horas</button>
      </form>
      {c.registros.length > 0 && <details><summary>Últimos lançamentos</summary><ul className="lancamentos">{c.registros.slice(-10).reverse().map((r) => <li key={r.id}><span>{new Date(r.quando).toLocaleDateString("pt-BR")}, {r.materia}, {tempo(r.minutos)}</span><button className="discreto" aria-label={`Apagar lançamento de ${r.materia}, ${tempo(r.minutos)}`} onClick={() => salvar({ ...c, registros: c.registros.filter((x) => x.id !== r.id) })}>Apagar</button></li>)}</ul></details>}
    </section>
  </>;
}

/** Cronometro ou Pomodoro. O inicio fica guardado, entao trocar de tela ou fechar nao perde o tempo. */
function Sessao({ c, salvar, vez }: { c: Dados; salvar: (x: Dados) => void; vez: string | undefined }) {
  const f = c.foco, [agora, setAgora] = useState(Date.now());
  useEffect(() => { if (f?.inicio == null) return; setAgora(Date.now()); const t = setInterval(() => setAgora(Date.now()), 500); return () => clearInterval(t); }, [f?.inicio]);
  if (!f) return <section className="cartao" aria-labelledby="t-foco"><h2 id="t-foco">Sessão de estudo</h2>
    <form className="linha-form" key={vez ?? ""} onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget), modo = d.get("modo") as Foco["modo"];
      salvar({ ...c, foco: { materia: String(d.get("materia")).trim(), modo, duracao: Number(d.get("duracao")), tipo: d.get("tipo") as Registro["tipo"], inicio: Date.now(), acumulado: 0 } }); }}>
      <label>Matéria<input name="materia" list="lista-materias" required maxLength={120} defaultValue={vez ?? ""} /></label>
      <label>Tipo<select name="tipo">{TIPOS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
      <label>Contagem<select name="modo"><option value="cronometro">Cronômetro</option><option value="pomodoro">Pomodoro</option></select></label>
      <label>Duração do Pomodoro<select name="duracao">{[25, 40, 50].map((n) => <option key={n} value={n}>{n} min</option>)}</select></label>
      <button className="principal">Começar</button>
    </form></section>;
  const passado = decorrido(f, Math.max(agora, f.inicio ?? 0)), falta = f.modo === "pomodoro" ? f.duracao * 60_000 - passado : null, acabou = falta !== null && falta <= 0;
  // pomodoro conta no maximo a propria duracao; pausas nunca entram
  const minutos = Math.min(720, Math.round((falta === null ? passado : Math.min(passado, f.duracao * 60_000)) / 60_000));
  return <section className="cartao sessao" aria-labelledby="t-foco"><h2 id="t-foco">{f.materia}</h2>
    <p className="cronometro" role="timer" aria-label={falta === null ? "Tempo estudado" : "Tempo restante"}>{relogio(falta === null ? passado : Math.max(0, falta))}</p>
    <p role="status" className="suave">{acabou ? "Pomodoro completo. Guarde o tempo e faça uma pausa curta." : f.inicio === null ? "Em pausa. A pausa não conta." : "Contando."}</p>
    <div className="acoes esquerda">
      {!acabou && <button onClick={() => salvar({ ...c, foco: f.inicio === null ? { ...f, inicio: Date.now() } : { ...f, inicio: null, acumulado: decorrido(f, Date.now()) } })}>{f.inicio === null ? "Continuar" : "Pausar"}</button>}
      <button className="principal" disabled={minutos < 1} onClick={() => salvar({ ...registrar(c, { id: crypto.randomUUID(), materia: f.materia, minutos, tipo: f.tipo, origem: "sessao", quando: new Date().toISOString() }), foco: null })}>Guardar {tempo(minutos)}</button>
      <button className="discreto" onClick={() => salvar({ ...c, foco: null })}>Descartar</button>
    </div>
  </section>;
}
