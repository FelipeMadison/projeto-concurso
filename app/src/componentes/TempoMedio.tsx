import { useMemo } from "react";
import { tempos } from "../nucleo/estado.ts";
import { faixas, materiaDe, SEM } from "../nucleo/materias.ts";
import { duracao, medias } from "../nucleo/tempoMedio.ts";
import type { Tabela } from "../nucleo/tabela.ts";
import type { Lida } from "../nucleo/tipos.ts";

export function TempoMedio({ t, provas }: { t: Tabela; provas: Lida[] }) {
  const { geral, materias } = useMemo(() => medias(provas.flatMap((p) => {
    const f = faixas(p.eventos);
    return [...tempos(p.eventos)].map(([q, ms]) => ({ materia: t.col.materia.nomes[t.col.materia.v[t.lugar.get(`${p.caderno.id} ${q}`) ?? -1]] ?? materiaDe(f, q) ?? SEM, ms }));
  })), [t, provas]);
  return (
    <section className="cartao" aria-labelledby="t-tempo">
      <h2 id="t-tempo">Tempo por questão</h2>
      {!geral ? <p className="suave">Ainda não há tempo medido. Ele é contado quando você responde uma questão com o aplicativo em uso.</p> : <>
        <p>Em média, <strong>{duracao(geral.media)}</strong> por questão ({geral.questoes.toLocaleString("pt-BR")} {geral.questoes === 1 ? "medida" : "medidas"}).</p>
        <table className="tabela"><thead><tr><th scope="col">Matéria</th><th scope="col">Tempo médio</th><th scope="col">Questões</th></tr></thead><tbody>{materias.map((m) => <tr key={m.nome}><th scope="row">{m.nome}</th><td>{duracao(m.media)}</td><td>{m.questoes.toLocaleString("pt-BR")}</td></tr>)}</tbody></table>
      </>}
    </section>
  );
}
