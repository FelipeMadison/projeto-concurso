import { createEmptyCard, fsrs, Rating } from "ts-fsrs";
import { dia } from "./revisao.ts";

export type Passo = { certa: boolean; quando: string };

/** Proxima data pelo FSRS, recalculada do historico inteiro: nada novo e gravado e mudar a retencao vale na hora.
 *  Sem passos curtos e sem sorteio: o mesmo historico da sempre a mesma data. */
export function vencimento(passos: Passo[], retencao: number): string | null {
  if (!passos.length) return null;
  const f = fsrs({ request_retention: retencao, enable_fuzz: false, enable_short_term: false });
  let cartao = createEmptyCard(new Date(dia(passos[0].quando) + "T12:00")), ultimo = passos[0].quando, anterior = dia(passos[0].quando);
  for (const p of passos) {
    const d = dia(p.quando) < anterior ? anterior : dia(p.quando); // relogio atrasado nao volta no tempo
    cartao = f.next(cartao, new Date(d + "T12:00"), p.certa ? Rating.Good : Rating.Again).card; anterior = d; ultimo = d + "T12:00";
  }
  return dia(ultimo, Math.max(1, cartao.scheduled_days));
}
