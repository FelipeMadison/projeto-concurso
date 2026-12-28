/** Ajustes de revisao guardados neste computador. */
export type Revisoes = { metodo: "fsrs" | "fixo"; retencao: number; teto: number };
export const REVISOES_PADRAO: Revisoes = { metodo: "fsrs", retencao: 0.9, teto: 60 };
/** O que as agendas recebem: sem `retencao`, valem os prazos fixos; sem `teto`, nao ha limite no dia.
 *  `novos` sao os cartoes proprios que ainda nao foram vistos. */
export type Agendamento = { retencao?: number; teto?: number; novos?: number };

const entre = (v: unknown, min: number, max: number, padrao: number) => (typeof v === "number" && v >= min && v <= max ? v : padrao);
export function lerRevisoes(texto: string | null): Revisoes {
  try {
    const x = JSON.parse(texto ?? "null");
    return { metodo: x?.metodo === "fixo" ? "fixo" : "fsrs", retencao: entre(x?.retencao, 0.7, 0.97, 0.9), teto: Math.round(entre(x?.teto, 5, 500, 60)) };
  } catch { return REVISOES_PADRAO; }
}
export const paraAgenda = (r: Revisoes): Agendamento => ({ ...(r.metodo === "fsrs" && { retencao: r.retencao }), teto: r.teto });
