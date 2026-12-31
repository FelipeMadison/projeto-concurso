/** Faixas de referencia de aproveitamento liquido por area. Sao estimativas gerais, nao o corte de nenhum edital. */
export type Area = { id: string; nome: string; de: number; ate: number };
export const AREAS: Area[] = [
  { id: "tribunais", nome: "Tribunais", de: 70, ate: 85 },
  { id: "fiscal", nome: "Fiscal", de: 65, ate: 80 },
  { id: "policial", nome: "Policial (PF, PRF e civis)", de: 55, ate: 75 },
  { id: "controle", nome: "Controle (TCU e tribunais de contas)", de: 65, ate: 80 },
  { id: "administrativo", nome: "Administrativo", de: 65, ate: 85 },
  { id: "ti", nome: "Tecnologia da informação", de: 55, ate: 75 },
];
export const AVISO = "Referência histórica estimada, não é o corte oficial do edital. O corte real muda com a banca, o cargo, as vagas e a dificuldade da prova.";

export type Comparacao = { situacao: "abaixo" | "dentro" | "acima"; texto: string };
export function comparar(percentual: number, area: Area): Comparacao {
  const p = Math.round(Math.min(100, Math.max(0, percentual))), faixa = `${area.de}% a ${area.ate}%`;
  const pontos = (n: number) => `${n} ${n === 1 ? "ponto percentual" : "pontos percentuais"}`;
  if (p < area.de) return { situacao: "abaixo", texto: `Seus ${p}% estão ${pontos(area.de - p)} abaixo da faixa de ${faixa}.` };
  if (p > area.ate) return { situacao: "acima", texto: `Seus ${p}% estão ${pontos(p - area.ate)} acima da faixa de ${faixa}.` };
  return { situacao: "dentro", texto: `Seus ${p}% estão dentro da faixa de ${faixa}.` };
}
export const area = (id: string) => AREAS.find((a) => a.id === id);
