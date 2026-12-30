import { createEmptyCard, fsrs, Rating, type Card } from "ts-fsrs";
import { dia } from "./revisao.ts";

/** 1 Errei, 2 Dificil, 3 Bom, 4 Facil. Sem nota vale o resultado: acerto = Bom, erro = Errei. */
export type Nota = 1 | 2 | 3 | 4;
export type Passo = { certa: boolean; quando: string; nota?: Nota };
const NOTAS = { 1: Rating.Again, 2: Rating.Hard, 3: Rating.Good, 4: Rating.Easy } as const;
/** Sem passos curtos e sem sorteio: o mesmo historico da sempre a mesma data. */
const motor = (retencao: number) => fsrs({ request_retention: retencao, enable_fuzz: false, enable_short_term: false });
const meio = (d: string) => new Date(d + "T12:00");

function percorrer(passos: Passo[], retencao: number): { cartao: Card; anterior: string } | null {
  if (!passos.length) return null;
  const f = motor(retencao);
  let anterior = dia(passos[0].quando), cartao = createEmptyCard(meio(anterior));
  for (const p of passos) {
    anterior = dia(p.quando) < anterior ? anterior : dia(p.quando); // relogio atrasado nao volta no tempo
    cartao = f.next(cartao, meio(anterior), NOTAS[p.certa ? p.nota ?? 3 : 1]).card; // resposta errada e sempre Errei
  }
  return { cartao, anterior };
}
/** Proxima data pelo FSRS, recalculada do historico inteiro: mudar a retencao vale na hora. */
export function vencimento(passos: Passo[], retencao: number): string | null {
  const r = percorrer(passos, retencao);
  return r && dia(r.anterior + "T12:00", Math.max(1, r.cartao.scheduled_days));
}
/** Dias ate voltar em cada uma das quatro notas, se a resposta for dada em `quando` depois de `antes`. */
export function previa(antes: Passo[], retencao: number, quando: string): [number, number, number, number] {
  const f = motor(retencao), r = percorrer(antes, retencao), hoje = r && r.anterior > dia(quando) ? r.anterior : dia(quando), cartao = r?.cartao ?? createEmptyCard(meio(hoje));
  return ([1, 2, 3, 4] as const).map((n) => Math.max(1, f.next(cartao, meio(hoje), NOTAS[n]).card.scheduled_days)) as [number, number, number, number];
}
