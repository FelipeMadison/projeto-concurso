import { useMemo } from "react";
import { falhasDe } from "../apoio/correcao.ts";
import { duracao } from "../nucleo/tempoMedio.ts";
import { CAUSAS, CONFIANCA } from "../nucleo/diagnostico.ts";
import { ondePerde } from "../nucleo/diagnosticoErro.ts";
import type { Tabela } from "../nucleo/tabela.ts";
import type { Lida } from "../nucleo/tipos.ts";
import { GerarCorrecao } from "./GerarCorrecao.tsx";

const causa = (c: string) => CAUSAS.find(([v]) => v === c)?.[1] ?? "Sem motivo marcado";
const certeza = (n: number) => CONFIANCA.find(([v]) => v === n)?.[1] ?? "Não informada";

export function OndePerde({ t, provas }: { t: Tabela; provas: Lida[] }) {
  const falhas = useMemo(() => falhasDe(provas, t), [t, provas]), grupos = useMemo(() => ondePerde(falhas), [falhas]);
  return (
    <section className="cartao" aria-labelledby="t-perde">
      <h2 id="t-perde">Onde você mais perde ponto</h2>
      {!grupos.length ? <p className="suave">Ainda não há erros corrigidos. Resolva questões e o cruzamento aparece aqui.</p> : <>
        <div className="rolagem" role="region" aria-label="Erros cruzados" tabIndex={0}><table className="tabela esquerda"><thead><tr><th scope="col">Matéria</th><th scope="col">Motivo</th><th scope="col">Certeza</th><th scope="col">Tempo</th><th scope="col">Erros</th></tr></thead>
          <tbody>{grupos.slice(0, 8).map((g, i) => <tr key={i}><th scope="row">{g.materia}</th><td>{causa(g.causa)}</td><td>{certeza(g.certeza)}</td><td>{g.ritmo}{g.falhas[0].ms && g.total === 1 ? ` (${duracao(g.falhas[0].ms)})` : ""}</td><td>{g.total}</td></tr>)}</tbody></table></div>
        <GerarCorrecao rotulo="Gerar caderno cirúrgico de correção" nome={`Correção cirúrgica ${new Date().toLocaleDateString("pt-BR")}`} falhas={falhas} provas={provas} />
      </>}
    </section>);
}
