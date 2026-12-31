/** Junta os erros com materia, motivo, certeza e tempo, e transforma em caderno + cartoes. */
import { api } from "./api.ts";
import { guardar, lerGuardado } from "./guarda.ts";
import { criar, lerCadernos, MAX_CADERNOS } from "../nucleo/cadernosFixos.ts";
import { relatos } from "../nucleo/diagnostico.ts";
import { itensCirurgicos, type Falha } from "../nucleo/diagnosticoErro.ts";
import { jaVistas, resultados, tempos } from "../nucleo/estado.ts";
import { faixas, materiaDe, SEM } from "../nucleo/materias.ts";
import { comCartao, lerMeus, normalizar, rascunho } from "../nucleo/meusCartoes.ts";
import type { Tabela } from "../nucleo/tabela.ts";
import type { Lida } from "../nucleo/tipos.ts";

export const itensDe = (p: Lida) => resultados(p.caderno.config, p.eventos).at(-1)?.itens ?? [...jaVistas(p.eventos).values()];

export function falhasDe(provas: Lida[], t?: Tabela): Falha[] {
  return provas.flatMap((p) => {
    const id = p.caderno.id, itens = itensDe(p), ditos = relatos(p.eventos, { itens }), ms = tempos(p.eventos), f = faixas(p.eventos);
    return itens.filter((i) => i.situacao === "erro").map((i) => ({ caderno: id, questao: i.questao, causa: ditos.get(i.questao)?.causa || undefined, certeza: i.confianca, ms: ms.get(i.questao),
      materia: t?.col.materia.nomes[t.col.materia.v[t.lugar.get(`${id} ${i.questao}`) ?? -1]] ?? materiaDe(f, i.questao) ?? SEM }));
  });
}

/** Grava o caderno fixo (erro com certeza primeiro) e um cartao FSRS por erro. Nada e duplicado por questao. */
export async function gerarCorrecao(nome: string, falhas: Falha[], provas: Lida[]): Promise<string> {
  const itens = itensCirurgicos(falhas);
  if (!itens.length) throw new Error("Não há erros para corrigir.");
  const cadernos = lerCadernos(lerGuardado("cadernos-fixos"));
  if (cadernos.length >= MAX_CADERNOS) throw new Error(`O limite é de ${MAX_CADERNOS} cadernos. Apague um para criar outro.`);
  let cartoes = lerMeus(lerGuardado("cartoes-meus")), feitos = 0;
  for (const p of provas) {
    const quais = new Set(itens.filter(([c]) => c === p.caderno.id).map(([, q]) => q));
    if (!quais.size) continue;
    const textos = new Map((await api.textos(p.caderno.id)).map((x) => [x.questao, x])), materia = new Map(falhas.filter((f) => f.caderno === p.caderno.id).map((f) => [f.questao, f.materia]));
    for (const i of itensDe(p)) {
      const x = textos.get(i.questao);
      if (!quais.has(i.questao)) continue;
      const c = normalizar({ ...rascunho({ ...x, gabarito: i.gabarito, ce: x?.ce || p.caderno.config.alternativas === "CE" }, i.questao), materia: materia.get(i.questao), caderno: p.caderno.id, questao: i.questao });
      if (c) { cartoes = comCartao(cartoes, c); feitos++; }
    }
  }
  guardar("cartoes-meus", cartoes);
  guardar("cadernos-fixos", [...cadernos, criar(crypto.randomUUID(), nome, itens)]);
  return `Caderno “${nome}” criado com ${itens.length} ${itens.length === 1 ? "questão" : "questões"} e ${feitos} ${feitos === 1 ? "cartão" : "cartões"} para revisão. O caderno está em Questões, Cadernos fixos.`;
}
