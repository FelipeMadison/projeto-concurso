/** Grifos e anotacoes da Lei Seca, guardados neste computador. O artigo e achado pelo comeco do texto, que sobrevive a renumeracoes na lista. */
export type Cor = "amarelo" | "verde" | "azul";
export const CORES: Cor[] = ["amarelo", "verde", "azul"];
export type Grifo = { t: string; c: Cor };
export type NotaArtigo = { grifos: Grifo[]; nota: string };
export type NotasLei = Record<string, NotaArtigo>;
export const chaveArtigo = (sigla: string, texto: string) => `${sigla}|${texto.replace(/\s+/g, " ").trim().slice(0, 60)}`;
export function lerNotas(texto: string | null): NotasLei {
  try { const x = JSON.parse(texto ?? "{}"); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; } catch { return {}; }
}
/** Sem grifo nem anotacao o artigo sai do registro. */
export function comNota(n: NotasLei, chave: string, v: NotaArtigo): NotasLei {
  const { [chave]: _, ...resto } = n;
  return v.grifos.length || v.nota.trim() ? { ...resto, [chave]: v } : resto;
}
/** Divide o texto em pedacos, marcando os grifados. Trechos que se cruzam: vale o que comeca antes. */
export function partes(texto: string, grifos: Grifo[]): { t: string; c?: Cor }[] {
  const achados = grifos.flatMap((g) => { const i = g.t ? texto.indexOf(g.t) : -1; return i < 0 ? [] : [{ i, f: i + g.t.length, c: g.c }]; }).sort((a, b) => a.i - b.i);
  const r: { t: string; c?: Cor }[] = [];
  let p = 0;
  for (const a of achados) {
    if (a.i < p) continue;
    if (a.i > p) r.push({ t: texto.slice(p, a.i) });
    r.push({ t: texto.slice(a.i, a.f), c: a.c }); p = a.f;
  }
  if (p < texto.length) r.push({ t: texto.slice(p) });
  return r;
}
export const SUMULA = /^(S(UM|V)|JUR|TCU|STJ|STF)/i;
