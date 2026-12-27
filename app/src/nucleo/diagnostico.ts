import type { Resultado } from "./estado.ts";
import type { Causa, Evento, Relato } from "./tipos.ts";

export const CAUSAS: [Causa, string][] = [["nao_sabia", "Não sabia o conteúdo"], ["esqueci", "Já soube, mas esqueci"], ["confundi", "Fiquei entre duas alternativas"], ["leitura", "Entendi o enunciado de outro jeito"], ["tempo", "Faltou tempo"], ["outro", "Outro motivo"]];
export const CONFIANCA = [[1, "Chute"], [2, "Dúvida"], [3, "Certeza"]] as const;
/** O que ajuda em cada causa, sem julgar quem errou. */
export const PROXIMO: Record<Causa, string> = { nao_sabia: "Estude a teoria antes de refazer.", esqueci: "A revisão espaçada cuida disso.", confundi: "Compare as duas alternativas e anote a diferença.", leitura: "Refaça marcando o que o enunciado pede.", tempo: "Treine com o tempo do simulado.", outro: "" };

/** Hipotese do aplicativo, so pela resposta e pela confianca informada. Tempo curto nunca vira falta de atencao. */
export function hipotese(i: Resultado["itens"][number]): string | null {
  if (i.situacao === "branco") return "Possível conteúdo novo ou falta de tempo.";
  if (i.situacao !== "erro") return null;
  return i.confianca === 1 ? "Possível conteúdo ainda não estudado." : i.confianca === 2 ? "Possível confusão entre alternativas parecidas." : i.confianca === 3 ? "Possível conceito trocado: você tinha certeza." : null;
}
/** Ultimo relato de cada questao, so enquanto a letra certa for a mesma de quando foi escrito. */
export function relatos(eventos: Evento[], r: Pick<Resultado, "itens">) {
  const certa = new Map(r.itens.map((i) => [i.questao, i.gabarito])), m = new Map<number, Relato>();
  for (const e of [...eventos].sort((a, b) => a.seq - b.seq)) if (e.tipo === "relato" && e.corpo.certa === certa.get(e.corpo.questao)) m.set(e.corpo.questao, e.corpo);
  for (const [q, x] of m) if (!x.causa && !x.texto) m.delete(q);
  return m;
}
export const semRelato = (eventos: Evento[], r: Resultado) => { const m = relatos(eventos, r); return r.itens.filter((i) => (i.situacao === "erro" || i.situacao === "branco") && !m.has(i.questao)).length; };
