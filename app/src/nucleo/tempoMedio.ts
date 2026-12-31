/** Tempo ativo medio por questao resolvida, geral e por materia. */
export type Medida = { materia: string; ms: number };
export type Media = { nome: string; media: number; questoes: number };

export function medias(medidas: Medida[]): { geral: Media | null; materias: Media[] } {
  const soma = new Map<string, [number, number]>(); let ms = 0, n = 0;
  for (const m of medidas) {
    if (!(m.ms > 0)) continue;
    const x = soma.get(m.materia) ?? [0, 0]; soma.set(m.materia, [x[0] + m.ms, x[1] + 1]); ms += m.ms; n++;
  }
  return { geral: n ? { nome: "Geral", media: ms / n, questoes: n } : null, materias: [...soma].map(([nome, [t, q]]) => ({ nome, media: t / q, questoes: q })).sort((a, b) => b.media - a.media) };
}

export const duracao = (ms: number) => { const s = Math.max(1, Math.round(ms / 1000)); return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`; };
