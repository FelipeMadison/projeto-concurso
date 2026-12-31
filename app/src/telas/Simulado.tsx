import { AREAS, AVISO, area, comparar } from "../apoio/notasCorte.ts";
import { falhasDe } from "../apoio/correcao.ts";
import { GerarCorrecao } from "../componentes/GerarCorrecao.tsx";
import { porBloco } from "../nucleo/diagnosticoErro.ts";
import { duracao } from "../nucleo/tempoMedio.ts";
import { useState } from "react";
import { guardar, lerGuardado } from "../apoio/guarda.ts";
import { resultados, tempos } from "../nucleo/estado.ts";
import { aplicarModelo, corrigirSimulado, lerModelos, modelo, problema, salvarModelo, type Modelo, type Nota, type Regra } from "../nucleo/simulado.ts";
import type { Lida } from "../nucleo/tipos.ts";

const num = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const CHAVE = "simulado-regras";
function regras(): Record<string, Regra> { try { const x = JSON.parse(lerGuardado(CHAVE) ?? "{}"); return x && typeof x === "object" ? x : {}; } catch { return {}; } }
const valida = (r: Regra | undefined) => (r && Array.isArray(r.blocos) && !problema(r) ? r : null);

/** Aprovacao por blocos, com os pesos e minimos do edital, sobre uma prova ja corrigida. */
/** Comparativo discreto do aproveitamento liquido com a faixa estimada de uma area. */
export function ComparaCorte({ percentual }: { percentual: number }) {
  const [id, setId] = useState(() => { try { return localStorage.getItem("corte-area") ?? ""; } catch { return ""; } }), a = area(id);
  return (
    <div className="menor">
      <label>Comparar com a área<select value={a ? id : ""} onChange={(e) => { setId(e.target.value); try { localStorage.setItem("corte-area", e.target.value); } catch { /* sem armazenamento, so nao lembra */ } }}>
        <option value="">Nenhuma</option>{AREAS.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></label>
      {a && <><p role="status">{comparar(percentual, a).texto}</p><p className="suave">{AVISO}</p></>}
    </div>
  );
}

export function SimuladoBlocos({ provas }: { provas: Lida[] }) {
  const corrigidas = provas.filter((p) => resultados(p.caderno.config, p.eventos).length), [id, setId] = useState("");
  const p = corrigidas.find((x) => x.caderno.id === id);
  if (!corrigidas.length) return <section className="secao"><h2>Aprovação por blocos</h2><p className="suave">Corrija uma prova para conferir pesos e nota mínima de cada bloco, como no edital.</p></section>;
  return (
    <section className="secao"><h2>Aprovação por blocos</h2>
      <p className="suave">Informe os pesos e mínimos do seu edital. A conta usa as respostas da prova corrigida e não muda a nota original.</p>
      <label>Prova corrigida<select value={id} onChange={(e) => setId(e.target.value)}><option value="">Escolha uma prova</option>{corrigidas.map((x) => <option key={x.caderno.id} value={x.caderno.id}>{x.caderno.config.nome}</option>)}</select></label>
      {p && <Regras key={p.caderno.id} p={p} />}
    </section>);
}

function Regras({ p }: { p: Lida }) {
  const { config: c, id } = p.caderno, itens = resultados(c, p.eventos).at(-1)!.itens;
  // os blocos sao digitados com o numero que aparece na prova
  const novo = (m: Modelo) => { const r = modelo(m, c.quantidade), d = c.primeira - 1; return { ...r, blocos: r.blocos.map((b) => ({ ...b, de: b.de + d, ate: b.ate + d })) }; };
  const [modelos, setModelos] = useState(() => lerModelos(lerGuardado("simulado-modelos"))), [nome, setNome] = useState("");
  const [r, setR] = useState<Regra>(() => valida(regras()[id]) ?? novo(c.alternativas === "CE" ? "certoErrado" : "basicos")), [falha, setFalha] = useState("");
  const mudar = (x: Regra) => { setR(x); if (!problema(x)) try { guardar(CHAVE, { ...regras(), [id]: x }); setFalha(""); } catch { setFalha("Não foi possível guardar estas regras neste computador."); } };
  const bloco = (i: number, campo: "nome" | "de" | "ate" | "peso" | "minimo", v: string) => mudar({ ...r, blocos: r.blocos.map((b, j) => (j === i ? { ...b, [campo]: campo === "nome" ? v : Number(v) } : b)) });
  const guardarModelos = (l: Regra[]) => { try { guardar("simulado-modelos", l); setModelos(l); setFalha(""); } catch { setFalha("Não foi possível guardar o modelo neste computador."); } };
  const salvo = modelos.find((m) => m.nome === r.nome);
  const proprio = (i: number, campo: "certo" | "erro", v: string) => mudar({ ...r, blocos: r.blocos.map((b, j) => (j === i ? { ...b, [campo]: v === "" ? undefined : Number(v) } : b)) });
  const erro = problema(r), res = erro ? null : corrigirSimulado(r, itens);
  const linha = (n: Nota) => <tr key={n.nome}><th scope="row">{n.nome}</th><td>{n.certas}</td><td>{n.erradas}</td><td>{n.brancos}</td><td>{n.anuladas}</td><td>{num(n.pontos)} de {num(n.maximo)}</td><td>{num(n.percentual)}% {n.minimo > 0 && <small className="suave">(mínimo {num(n.minimo)}%)</small>}</td><td className={n.aprovado ? "visto bom" : "visto ruim"}>{n.aprovado ? "Passou" : "Não passou"}</td></tr>;
  const campo = (rotulo: string, valor: number, aoMudar: (v: number) => void, passo = "0.5") => <label>{rotulo}<input type="number" min={0} step={passo} value={valor} onChange={(e) => aoMudar(Number(e.target.value))} /></label>;
  return (
    <div className="cartao">
      <div className="linha-form">
        <label>Modelo<select value="" onChange={(e) => { const v = e.target.value, m = modelos.find((x) => `meu:${x.nome}` === v); if (m) mudar(aplicarModelo(m, c.primeira)); else if (v) mudar(novo(v as Modelo)); }}><option value="">{r.nome}</option><option value="basicos">Básicos e específicos</option><option value="certoErrado">Certo ou errado com desconto</option><option value="unico">Bloco único</option>{modelos.length > 0 && <optgroup label="Meus modelos de edital">{modelos.map((m) => <option key={m.nome} value={`meu:${m.nome}`}>{m.nome}</option>)}</optgroup>}</select></label>
        {campo("Pontos por acerto", r.certo, (v) => mudar({ ...r, certo: v }), "0.25")}
        {campo("Desconto por erro", r.erro, (v) => mudar({ ...r, erro: v }), "0.25")}
        {campo("Mínimo no total (%)", r.minimoGeral, (v) => mudar({ ...r, minimoGeral: v }), "1")}
        <label>Anuladas<select value={r.anulada} onChange={(e) => mudar({ ...r, anulada: e.target.value as Regra["anulada"] })}><option value="ponto">Valem ponto</option><option value="fora">Não contam</option></select></label>
      </div>
      {r.blocos.map((b, i) => <fieldset key={i} className="linha-form"><legend>Bloco {i + 1}</legend>
        <label>Nome<input value={b.nome} maxLength={60} onChange={(e) => bloco(i, "nome", e.target.value)} /></label>
        {campo("Da questão", b.de, (v) => bloco(i, "de", String(v)), "1")}
        {campo("Até a questão", b.ate, (v) => bloco(i, "ate", String(v)), "1")}
        {campo("Peso", b.peso, (v) => bloco(i, "peso", String(v)))}
        {campo("Mínimo (%)", b.minimo, (v) => bloco(i, "minimo", String(v)), "1")}
        <label>Acerto no bloco<input type="number" min={0} step="0.25" value={b.certo ?? ""} placeholder={num(r.certo)} onChange={(e) => proprio(i, "certo", e.target.value)} /></label>
        <label>Desconto no bloco<input type="number" min={0} step="0.25" value={b.erro ?? ""} placeholder={num(r.erro)} onChange={(e) => proprio(i, "erro", e.target.value)} /></label>
        {r.blocos.length > 1 && <button className="discreto" onClick={() => mudar({ ...r, blocos: r.blocos.filter((_, j) => j !== i) })}>Tirar bloco</button>}
      </fieldset>)}
      {r.blocos.length < 8 && <button onClick={() => { const de = Math.max(c.primeira - 1, ...r.blocos.map((b) => b.ate)) + 1; mudar({ ...r, blocos: [...r.blocos, { nome: `Bloco ${r.blocos.length + 1}`, de, ate: Math.max(de, c.primeira + c.quantidade - 1), peso: 1, minimo: 0 }] }); }}>Acrescentar bloco</button>}
      <form className="linha-form" onSubmit={(e) => { e.preventDefault(); if (nome.trim() && !problema(r)) { const l = salvarModelo(modelos, nome, r, c.primeira); guardarModelos(l); mudar({ ...r, nome: nome.trim().slice(0, 60) }); setNome(""); } }}>
        <label>Salvar como modelo de edital<input value={nome} maxLength={60} placeholder="Ex.: Cebraspe C/E" onChange={(e) => setNome(e.target.value)} /></label>
        <button disabled={!nome.trim() || !!erro}>Salvar modelo</button>
        {salvo && <button type="button" className="discreto" onClick={() => guardarModelos(modelos.filter((m) => m.nome !== salvo.nome))}>Excluir o modelo “{salvo.nome}”</button>}
      </form>
      {falha && <p role="alert" className="erro">{falha}</p>}
      {erro ? <p role="alert" className="erro">{erro}</p> : res && <>
        <p role="status" className={res.aprovado ? "visto bom" : "visto ruim"}><strong>{res.aprovado ? "Aprovado nestas regras." : "Não passou nestas regras."}</strong> {res.motivos.join(". ")}</p>
        <table className="tabela esquerda"><thead><tr><th scope="col">Bloco</th><th scope="col">Certas</th><th scope="col">Erradas</th><th scope="col">Em branco</th><th scope="col">Anuladas</th><th scope="col">Pontos</th><th scope="col">Aproveitamento</th><th scope="col">Situação</th></tr></thead><tbody>{res.blocos.map(linha)}{linha(res.geral)}</tbody></table>
        <h3>Fadiga por bloco</h3>
        <table className="tabela esquerda"><thead><tr><th scope="col">Bloco</th><th scope="col">Acertos</th><th scope="col">Aproveitamento</th><th scope="col">Tempo médio</th><th scope="col">Alerta</th></tr></thead>
          <tbody>{porBloco(r.blocos, itens, tempos(p.eventos)).map((b) => <tr key={b.nome}><th scope="row">{b.nome}</th><td>{b.certas} de {b.total}</td><td>{num(100 * b.aproveitamento)}%</td><td>{b.tempoMedio ? duracao(b.tempoMedio) : "sem medida"}</td><td className={b.queda ? "visto ruim" : undefined}>{b.queda ? "Queda no final" : "—"}</td></tr>)}</tbody></table>
        <GerarCorrecao rotulo="Transformar erros em Caderno + Cartões FSRS" nome={`Erros de ${c.nome}`.slice(0, 80)} falhas={falhasDe([p])} provas={[p]} />
        <ComparaCorte percentual={res.geral.percentual} />
        {res.fora > 0 && <p className="suave">{res.fora === 1 ? "1 questão ficou" : `${res.fora} questões ficaram`} fora dos blocos e não {res.fora === 1 ? "entrou" : "entraram"} na conta.</p>}
      </>}
    </div>);
}
