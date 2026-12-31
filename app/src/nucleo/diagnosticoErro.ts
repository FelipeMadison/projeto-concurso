/** Onde o ponto se perde: fadiga por bloco no simulado e cruzamento dos erros para o caderno de correcao. */
export type Bloco = { nome: string; de: number; ate: number };
export type Falha = { caderno: string; questao: number; materia: string; causa?: string; certeza?: number | null; ms?: number };
export const QUEDA_PONTOS = 0.15, QUEDA_TEMPO = 1.5, LIMITE_CIRURGICO = 100;
const media = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

export function porBloco(blocos: Bloco[], itens: { questao: number; situacao: string }[], tempos: ReadonlyMap<number, number>) {
  const validos = itens.filter((i) => i.situacao !== "anulada");
  if (!validos.length) return [];
  // sem blocos na regra, a prova e dividida em quartos na ordem das questoes
  if (!blocos.length) {
    const q = validos.map((i) => i.questao).sort((a, b) => a - b), t = Math.ceil(q.length / 4);
    blocos = Array.from({ length: Math.ceil(q.length / t) }, (_, i) => { const x = q.slice(i * t, (i + 1) * t); return { nome: `Questões ${x[0]} a ${x.at(-1)}`, de: x[0], ate: x.at(-1)! }; });
  }
  const l = blocos.map((b) => {
    const x = validos.filter((i) => i.questao >= b.de && i.questao <= b.ate), certas = x.filter((i) => i.situacao === "acerto").length;
    return { nome: b.nome, certas, total: x.length, aproveitamento: x.length ? certas / x.length : 0, tempoMedio: media(x.map((i) => tempos.get(i.questao) ?? 0).filter(Boolean)) };
  }).filter((b) => b.total);
  // a primeira metade da prova e a referencia; so a segunda pode acusar cansaco
  const meio = Math.ceil(l.length / 2), base = media(l.slice(0, meio).map((b) => b.aproveitamento)), ritmo = media(l.slice(0, meio).map((b) => b.tempoMedio).filter(Boolean));
  return l.map((b, i) => ({ ...b, queda: i >= meio && (base - b.aproveitamento >= QUEDA_PONTOS || (ritmo > 0 && b.tempoMedio >= ritmo * QUEDA_TEMPO)) }));
}
export type Ritmo = "rápido" | "no ritmo" | "demorado" | "sem tempo medido";
export type Grupo = { materia: string; causa: string; certeza: number; ritmo: Ritmo; total: number; falhas: Falha[] };
export function ondePerde(falhas: Falha[]): Grupo[] {
  const t = falhas.map((f) => f.ms ?? 0).filter(Boolean).sort((a, b) => a - b), meio = t[Math.floor(t.length / 2)] ?? 0;
  const ritmo = (ms?: number): Ritmo => (!ms ? "sem tempo medido" : ms < meio / 2 ? "rápido" : ms > meio * 1.5 ? "demorado" : "no ritmo");
  const m = new Map<string, Grupo>();
  for (const f of falhas) {
    const g = { materia: f.materia, causa: f.causa ?? "", certeza: f.certeza ?? 0, ritmo: ritmo(f.ms) }, k = JSON.stringify(g);
    const x = m.get(k) ?? { ...g, total: 0, falhas: [] };
    x.total++; x.falhas.push(f); m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.total - a.total || b.certeza - a.certeza);
}
/** Errar com certeza vem primeiro (o conceito esta trocado), depois os grupos que mais tiram ponto. Sem repetir. */
export function itensCirurgicos(falhas: Falha[]): [string, number][] {
  const ordem = ondePerde(falhas).flatMap((g) => g.falhas.map((f) => ({ f, certeza: g.certeza === 3 ? 1 : 0, total: g.total })));
  ordem.sort((a, b) => b.certeza - a.certeza || b.total - a.total);
  return [...new Map(ordem.map(({ f }) => [`${f.caderno} ${f.questao}`, [f.caderno, f.questao] as [string, number]])).values()].slice(0, LIMITE_CIRURGICO);
}
