import { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { api } from "../apoio/api.ts";
import { letrasDe } from "../componentes/Completa.tsx";
import { VirarCartao } from "../componentes/VirarCartao.tsx";
import { jaVistas, resultados } from "../nucleo/estado.ts";
import { errosDe, LIMITE_ERROS } from "../nucleo/cadernoErros.ts";
import { faixas, materiaDe } from "../nucleo/materias.ts";
import type { Lida, Texto } from "../nucleo/tipos.ts";

const nome = (l: string | null, ce: boolean) => (!l ? "em branco" : ce ? (l === "C" ? "Certo" : "Errado") : l);

/** Questoes erradas, com o enunciado, para rever na tela ou no papel. O gabarito sai no fim da impressao. */
export function CadernoErros({ provas }: { provas: Lida[] }) {
  const [abre, setAbre] = useState(false), [textos, setTextos] = useState<Map<string, Texto> | null>(null), [erro, setErro] = useState(""), [vez, setVez] = useState(0), [quantas, setQuantas] = useState(10), [imprimindo, setImprimindo] = useState(false), [materia, setMateria] = useState(""), [banca, setBanca] = useState("");
  const erros = useMemo(() => errosDe(provas.map((p) => ({ caderno: p.caderno, itens: resultados(p.caderno.config, p.eventos).at(-1)?.itens ?? [...jaVistas(p.eventos).values()], eventos: p.eventos }))), [provas]);
  const porProva = useMemo(() => new Map(provas.map((p) => [p.caderno.id, faixas(p.eventos)])), [provas]);
  const ids = [...new Set(erros.slice(0, LIMITE_ERROS).map((e) => e.caderno.id))].join("\n");
  useEffect(() => {
    if (!abre) return; let vivo = true; setErro("");
    Promise.all((ids ? ids.split("\n") : []).map((id) => api.textos(id).then((l) => l.map((t) => [`${id} ${t.questao}`, t] as const)))).then((l) => { if (vivo) setTextos(new Map(l.flat())); }, (e) => { if (vivo) setErro(String(e)); });
    return () => { vivo = false; };
  }, [abre, ids, vez]);
  useEffect(() => { const f = () => setImprimindo(false); addEventListener("afterprint", f); return () => removeEventListener("afterprint", f); }, []);
  // a materia marcada na propria prova vale quando o texto nao traz uma
  const dados = erros.slice(0, LIMITE_ERROS).map((e) => { const t = textos?.get(`${e.caderno.id} ${e.questao}`); return { e, t, materia: t?.materia ?? materiaDe(porProva.get(e.caderno.id) ?? [], e.questao) ?? "", banca: t?.banca ?? "" }; });
  const opcoes = (k: "materia" | "banca") => [...new Set(dados.map((d) => d[k]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const filtrados = dados.filter((d) => (!materia || d.materia === materia) && (!banca || d.banca === banca));
  const lista = filtrados.slice(0, imprimindo ? LIMITE_ERROS : quantas);
  const filtro = (rotulo: string, k: "materia" | "banca", valor: string, mudar: (v: string) => void) => <label>{rotulo}<select value={valor} onChange={(e) => { mudar(e.target.value); setQuantas(10); }}><option value="">Todas</option>{opcoes(k).map((v) => <option key={v}>{v}</option>)}</select></label>;
  const imprimir = () => { flushSync(() => setImprimindo(true)); document.body.classList.add("imprimindo-erros"); window.print(); document.body.classList.remove("imprimindo-erros"); };
  return <section className="cartao caderno-erros" aria-labelledby="t-erros">
    <h2 id="t-erros">Caderno de erros</h2>
    {!erros.length ? <p className="suave">Nenhum erro registrado ainda. As questões que você errar aparecem aqui.</p> : <>
      <p className="suave">{erros.length === 1 ? "1 questão errada." : `${erros.length} questões erradas.`}{erros.length > LIMITE_ERROS && ` Aqui entram as ${LIMITE_ERROS} mais recentes.`}</p>
      {!abre ? <div className="acoes esquerda"><button onClick={() => setAbre(true)}>Abrir caderno</button></div> : erro ? <p role="alert" className="erro">{erro} <button onClick={() => setVez((v) => v + 1)}>Tentar de novo</button></p> : !textos ? <p role="status">Abrindo…</p> : <>
        <div className="acoes esquerda"><button className="principal" disabled={!filtrados.length} onClick={imprimir}>Imprimir</button><button onClick={() => setAbre(false)}>Fechar caderno</button></div>
        <div className="linha-form so-tela">{filtro("Matéria", "materia", materia, setMateria)}{filtro("Banca", "banca", banca, setBanca)}</div>
        {(materia || banca) && <p role="status" className="suave so-tela">{filtrados.length === 1 ? "1 questão neste filtro." : `${filtrados.length} questões neste filtro.`}</p>}
        <ol className="erros-lista">{lista.map(({ e, t }) => {
          return <li key={`${e.caderno.id} ${e.questao}`}>
            <h3>{e.caderno.config.nome}, questão {e.questao}</h3>
            {t ? <>{t.apoio && <p className="apoio-erro">{t.apoio}</p>}<p>{t.enunciado}</p>{!e.ce && <ul>{letrasDe(t, e.caderno.config).filter(([, x]) => x).map(([l, x]) => <li key={l}><b>{l})</b> {x}</li>)}</ul>}</> : <p className="suave">O texto desta questão não está disponível. Abra a prova para ver.</p>}
            <div className="so-tela"><p className="menor">Você marcou {nome(e.marcada, e.ce)}; a resposta é <b>{nome(e.gabarito, e.ce)}</b>.</p><VirarCartao t={t} caderno={e.caderno.id} questao={e.questao} gabarito={e.gabarito} /></div>
          </li>; })}</ol>
        {!imprimindo && filtrados.length > quantas && quantas < LIMITE_ERROS && <div className="acoes esquerda so-tela"><button onClick={() => setQuantas((n) => n + 20)}>Mostrar mais</button></div>}
        <div className="so-papel gabarito-erros"><h2>Gabarito</h2><ol>{lista.map(({ e }) => <li key={`${e.caderno.id} ${e.questao}`}>Questão {e.questao}, {e.caderno.config.nome}: {nome(e.gabarito, e.ce)}</li>)}</ol></div>
      </>}
    </>}
  </section>;
}
