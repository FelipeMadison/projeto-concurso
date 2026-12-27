import { useEffect, useState } from "react";
import { letras } from "../telas/Prova.tsx";
import { bloco } from "../nucleo/estado.ts";
import { CONFIANCA } from "../nucleo/diagnostico.ts";
import type { Config, Item, Modo } from "../nucleo/tipos.ts";

export type Marca = { letra: string | null; confianca: number | null };
/** Uma questao por vez e o mapa de todas. Questao conferida fica travada e mostra o certo; as outras nao dao nenhuma pista. */
export function Folha({ c, modo, pronta, marcas, vistas, questao: q, parada, ativar, marcar, conferir }: { c: Config; modo: Modo["modo"]; pronta: boolean; marcas: Map<number, Marca>; vistas: Map<number, Item>; questao: number; parada: boolean; ativar: (q: number) => void; marcar: (q: number, m: Marca) => void; conferir: (q: number[]) => void }) {
  const [confirma, setConfirma] = useState<number | null>(null), nome = (l: string) => letras(c).find(([x]) => x === l)?.[1] ?? l;
  const m = marcas.get(q), vista = vistas.get(q), b = bloco(c, q), ultima = c.primeira + c.quantidade - 1, vazias = b.filter((x) => !marcas.get(x)?.letra).length, travada = !!vista || parada;
  const escolher = (l: string) => marcar(q, { letra: l, confianca: m?.confianca ?? null }), acertou = (x: number) => { const v = vistas.get(x); return v && !v.anulada ? marcas.get(x)?.letra === v.gabarito : null; };
  // letra do teclado marca a questao atual, inclusive com o foco no PDF; campos de texto e atalhos ficam de fora
  useEffect(() => {
    const f = (e: KeyboardEvent) => { const a = e.target as HTMLElement, l = e.key.toUpperCase(); if (travada || e.repeat || e.ctrlKey || e.altKey || e.metaKey || a.closest("select, textarea, input:not([type=radio])") || !c.alternativas.includes(l) || l.length !== 1) return; e.preventDefault(); escolher(l); };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  });
  const conferirQuestao = modo === "aprendizagem" && pronta && !vista && !!m?.letra;
  return (
    <>
      <section className="atual" aria-label={`Questão ${q}`}>
        <fieldset key={q} disabled={travada} className="questao">
          <legend>Questão {q}</legend>
          <div className="opcoes">{letras(c).map(([l, t]) => <label key={l} className={`opcao${vista && !vista.anulada ? (vista.gabarito === l ? " certa" : " errada") : ""}`}><input type="radio" name={`q${q}`} checked={m?.letra === l} onChange={() => escolher(l)} /><span>{t}</span></label>)}</div>
        </fieldset>
        {vista ? <p className={`visto${acertou(q) === null ? "" : acertou(q) ? " bom" : m?.letra ? " ruim" : ""}`} role="status">{vista.anulada ? "Anulada" : acertou(q) ? "Certa" : `${m?.letra ? "Errada" : "Em branco"}. Resposta certa: ${nome(vista.gabarito!)}`}</p>
          : m?.letra ? <fieldset className="certeza" disabled={parada}><legend>Qual é a sua certeza? (opcional)</legend>
            <div className="opcoes">{CONFIANCA.map(([n, t]) => <label key={n} className="opcao"><input type="radio" name={`c${q}`} checked={m.confianca === n} onChange={() => marcar(q, { letra: m.letra, confianca: n })} /><span>{t}</span></label>)}
              <button className="discreto menor" onClick={() => marcar(q, { letra: null, confianca: null })} aria-label={`Limpar a questão ${q}`}>Limpar</button></div></fieldset>
          : <p className="suave menor">Clique na letra ou use o teclado.</p>}
        <div className="passos"><button disabled={q <= c.primeira} onClick={() => ativar(q - 1)}>Questão anterior</button>
          {conferirQuestao ? <button className="principal" disabled={parada} onClick={() => conferir([q])}>Conferir</button> : <button className="principal" disabled={q >= ultima} onClick={() => ativar(q + 1)}>Próxima questão</button>}</div>
        {modo === "treinamento" && pronta && !vista && <div className={confirma === b[0] ? "bloco" : "bloco quieto"}>{confirma === b[0] && vazias > 0 && <p role="status">{vazias === 1 ? "1 questão está" : `${vazias} questões estão`} em branco e não poderão mais ser respondidas.</p>}
          <button disabled={parada} onClick={() => { if (vazias && confirma !== b[0]) setConfirma(b[0]); else { setConfirma(null); conferir(b); } }}>{confirma === b[0] && vazias ? "Conferir mesmo assim" : `Conferir da ${b[0]} à ${b.at(-1)}`}</button></div>}
      </section>
      <section className="mapa-area"><h2>Todas as questões</h2>
        <div className="mapa">{Array.from({ length: c.quantidade }, (_, i) => c.primeira + i).map((x) => { const l = marcas.get(x)?.letra, a = acertou(x);
          return <button key={x} data-q={x} aria-current={x === q ? "true" : undefined} className={a === true ? "acertou" : a === false ? (l ? "errou" : "vazia") : l ? "respondida" : ""} aria-label={`Questão ${x}, ${l ? `resposta ${nome(l)}` : "sem resposta"}${a === null ? "" : a ? ", certa" : l ? ", errada" : ", conferida"}`} onClick={() => ativar(x)}><span>{x}</span>{l && <b>{l}</b>}</button>; })}</div>
      </section>
    </>);
}
