/** Prioridade das materias do edital: peso × erro × proximidade da prova. */
import { diasAte, type EditalDados } from "./edital.ts";

export type Acerto = { nome: string; certas: number; total: number };
export type Prioridade = { nome: string; pontos: number; peso: number; acerto: number | null; dias: number | null };

const chave = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

/** Ordenada da mais urgente para a menos. Edital arquivado ou com prova passada nao conta. */
export function prioridades(editais: EditalDados[], acertos: Acerto[], agora: Date): Prioridade[] {
  const da = new Map(acertos.map((a) => [chave(a.nome), a])), melhor = new Map<string, Prioridade>();
  for (const e of editais) {
    if (e.arquivado) continue;
    const dias = e.prova ? diasAte(e.prova, agora) : null; if (dias !== null && dias < 0) continue;
    const urgencia = dias === null ? 1 : 1 + 2 * Math.max(0, 1 - dias / 180);
    for (const m of e.materias) {
      const peso = m.peso && m.peso > 0 ? m.peso : 1, a = da.get(chave(m.nome)), acerto = a?.total ? a.certas / a.total : null;
      // sem tentativas, vale meio a meio
      const pontos = peso * (1.05 - (acerto ?? 0.5)) * urgencia, antes = melhor.get(chave(m.nome));
      if (!antes || pontos > antes.pontos) melhor.set(chave(m.nome), { nome: m.nome, pontos, peso, acerto, dias });
    }
  }
  return [...melhor.values()].sort((a, b) => b.pontos - a.pontos || a.nome.localeCompare(b.nome));
}

/** Termo curto para buscar as questoes de um topico: o comeco do nome, ate a primeira pontuacao. */
export const termoDoTopico = (nome: string) => (nome.split(/[:;,.(]|\s[-–]\s/).map((x) => x.trim()).find((x) => x.length >= 2) ?? "").slice(0, 60);
