import { citacoes } from "../apoio/leiAlterada.ts";
import { useMaterial } from "../apoio/material.ts";
import { temResolucao, type Resolvidas } from "../nucleo/resolucao.ts";
import { Comentario, Resolucao } from "./Completa.tsx";
import type { Texto } from "../nucleo/tipos.ts";

const NOME: Record<string, string> = { CF: "Constituição", CC: "Código Civil", CP: "Código Penal", LRF: "LRF" };
const rotulo = (s: string) => NOME[s] ?? (/^\d+$/.test(s) ? `Lei ${Number(s).toLocaleString("pt-BR")}` : s);

/** Depois de responder: de onde vem a explicacao, da mais completa para a mais geral. */
export function Entenda({ t, caderno, q, gabarito, errada, verLei, verMaterial }: { t: Texto; caderno: string; q: number; gabarito: string | null; errada: boolean; verLei: (sigla: string, artigo: string) => void; verMaterial: (materia: string) => void }) {
  const { dado: lista } = useMaterial<Resolvidas>("resolucoes"), resolucao = gabarito !== null && temResolucao(lista, t.h);
  // a Lei 8.666 foi revogada e nao esta em Materiais
  const artigos = citacoes([t.enunciado, ...t.alternativas].join("\n")).filter((c) => c.sigla !== "8666").slice(0, 8);
  return (
    <details className="entenda menor" open={errada || undefined}>
      <summary>Entenda o gabarito</summary>
      {resolucao && <section aria-label="Camada 1: resolução comentada"><h3>Camada 1 · Resolução comentada</h3><Resolucao h={t.h} gabarito={gabarito} /></section>}
      {t.comentada && <section aria-label="Camada 2: justificativa oficial da banca"><h3>Camada 2 · Justificativa oficial da banca</h3><Comentario caderno={caderno} questao={q} /></section>}
      {artigos.length > 0 && <section aria-label="Camada 3: lei citada"><h3>Camada 3 · Lei citada na questão</h3><div className="acoes">{artigos.map((c) => <button type="button" key={`${c.sigla} ${c.artigo}`} onClick={() => verLei(c.sigla, c.artigo)}>Art. {c.artigo} · {rotulo(c.sigla)}</button>)}</div></section>}
      {t.materia && <section aria-label="Camada 4: ficha da matéria"><h3>Camada 4 · Ficha da matéria</h3><button type="button" className="discreto" onClick={() => verMaterial(t.materia!)}>{t.materia}{t.assunto ? ` · ${t.assunto}` : ""}</button></section>}
      {!resolucao && !t.comentada && !artigos.length && !t.materia && <p className="suave">Não há explicação guardada para esta questão. Confira o gabarito na prova.</p>}
    </details>
  );
}
