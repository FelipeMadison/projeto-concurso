import { sincronizar, useGuardado } from "../apoio/guarda.ts";
import { lerRevisoes, type Revisoes } from "../nucleo/preferencias.ts";
import { useState } from "react";
import type { Geral } from "../nucleo/tipos.ts";

const TEMAS = [["claro", "Claro"], ["sepia", "Sépia"], ["escuro", "Escuro"]] as const, LETRAS = [["normal", "Normal"], ["grande", "Grande"], ["maior", "Muito grande"]] as const;
const ler = (k: string, l: readonly (readonly [string, string])[]) => { try { const v = localStorage.getItem(k); return l.some(([x]) => x === v) ? v! : l[0][0]; } catch { return l[0][0]; } };
export const aplicarAparencia = () => { const d = document.documentElement.dataset; d.tema = ler("tema", TEMAS); d.letra = ler("letra", LETRAS); };

export function Aparencia() {
  const [, setVez] = useState(0), por = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sem espaco: vale so agora */ } aplicarAparencia(); sincronizar(k); setVez((n) => n + 1); };
  const grupo = (k: string, nome: string, l: readonly (readonly [string, string])[]) => <fieldset className="dias"><legend>{nome}</legend><div>{l.map(([v, t]) => <label key={v} className="escolha"><input type="radio" name={k} checked={ler(k, l) === v} onChange={() => { if (document.startViewTransition) document.startViewTransition(() => por(k, v)); else por(k, v); }} /><span>{t}</span></label>)}</div></fieldset>;
  return <section className="cartao"><h2>Aparência</h2>{grupo("letra", "Tamanho da letra", LETRAS)}{grupo("tema", "Cores", TEMAS)}</section>;
}

/** Esconde da lista os tipos de prova que a pessoa nao estuda. Nada e apagado. */
export function Colecoes({ nomes, gerais, gravar }: { nomes: string[]; gerais: Geral[]; gravar: (tipo: "colecoes", corpo: unknown) => Promise<void> }) {
  const [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), ocultas = gerais.filter((g) => g.tipo === "colecoes").at(-1)?.corpo.ocultas ?? [];
  return <section className="cartao"><h2>O que aparece na lista</h2><p className="suave">Desmarque o que você não estuda. Nada é apagado.</p>
    <fieldset className="dias" disabled={ocupado}><legend className="oculto">Tipos de prova</legend><div>{nomes.map((n) => <label key={n} className="escolha"><input type="checkbox" checked={!ocultas.includes(n)} onChange={async (e) => { setOcupado(true); setErro(""); try { await gravar("colecoes", { ocultas: e.target.checked ? ocultas.filter((x) => x !== n) : [...ocultas, n] }); } catch (x) { setErro(String(x)); } setOcupado(false); }} /><span>{n}</span></label>)}</div></fieldset>{erro && <p role="alert" className="erro">{erro}</p>}</section>;
}

export const Origem = () => <details className="cartao"><summary>De onde vêm as questões</summary>
  <p>Concursos: provas e gabaritos definitivos publicados pelo Cebraspe. OAB: acervo aberto de russ7, no Hugging Face. ENEM, Encceja, vestibulares, carreiras militares, escolas técnicas e olimpíadas: Banco de Questões de bsvaz, no Hugging Face. Residências em saúde: HealthQA-BR, de Larxel, licença CC BY 4.0, com adaptações. Enade, ENEM 2026 e Revalida 2025 e 2026: cadernos e gabaritos publicados pelo Inep.</p>
  <p>Materiais e redação: fichas, guias e exemplos próprios, feitos sobre leis e editais oficiais. Podem ter erros: confira a lei e o edital atuais antes da prova. As propostas de concursos e os padrões de resposta são do Cebraspe.</p>
  <p>Os direitos das provas são das bancas e dos autores citados. Uso para estudo pessoal, sem fins comerciais. A matéria pode ter sido estimada, e a lei pode ter mudado depois da prova.</p></details>;

/** Como as revisoes sao marcadas. Vale para questoes e cartoes; o historico nao muda. */
export function RevisoesAjustes() {
  const [r, gravar] = useGuardado("revisoes", lerRevisoes), [erro, setErro] = useState("");
  const mudar = (x: Revisoes) => { try { gravar(x); setErro(""); } catch { setErro("Não foi possível guardar neste computador."); } };
  return (
    <section className="cartao"><h2>Revisões</h2>
      <label>Como marcar a próxima revisão<select value={r.metodo} onChange={(e) => mudar({ ...r, metodo: e.target.value as Revisoes["metodo"] })}><option value="fsrs">Ajustada ao seu histórico (FSRS)</option><option value="fixo">Prazos fixos</option></select></label>
      {r.metodo === "fsrs" && <label>Quanto você quer lembrar na revisão<select value={r.retencao} onChange={(e) => mudar({ ...r, retencao: Number(e.target.value) })}>{[...new Set([0.8, 0.85, 0.9, 0.95, r.retencao])].sort().map((x) => <option key={x} value={x}>{Math.round(x * 100)}%{x === 0.9 ? " (recomendado)" : ""}</option>)}</select></label>}
      {r.metodo === "fsrs" && <label className="escolha"><input type="checkbox" checked={r.aposentarTresAcertos} onChange={(e) => mudar({ ...r, aposentarTresAcertos: e.target.checked })} /><span>Tirar da revisão depois de três acertos seguidos</span></label>}
      <label>Máximo de questões revistas por dia<select value={r.teto} onChange={(e) => mudar({ ...r, teto: Number(e.target.value) })}>{[...new Set([20, 40, 60, 100, 200, 500, r.teto])].sort((a, b) => a - b).map((x) => <option key={x} value={x}>{x}</option>)}</select></label>
      <p className="suave">Lembrar mais significa revisar mais vezes. O que passar do máximo fica para os dias seguintes, começando pelo mais atrasado.</p>
      {erro && <p role="alert" className="erro">{erro}</p>}
    </section>);
}
