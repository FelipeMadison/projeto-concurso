/** Grifos e anotacoes da Lei Seca, guardados neste computador. O artigo e achado pelo numero dele, que sobrevive a mudancas de redacao; sem numero, pelo comeco do texto. */
export type Cor = "amarelo" | "verde" | "azul";
export const CORES: Cor[] = ["amarelo", "verde", "azul"];
/** `i` e onde o trecho comeca no artigo, para nao grifar outra ocorrencia igual. */
export type Grifo = { t: string; c: Cor; i?: number };
export type NotaArtigo = { grifos: Grifo[]; nota: string };
export type NotasLei = Record<string, NotaArtigo>;
export const chaveArtigo = (sigla: string, texto: string) => `${sigla}|${texto.replace(/\s+/g, " ").trim().slice(0, 60)}`;
const NUMERO = /^\s*Art(?:igo|\.)?\s*(\d[\d.]*)\s*(?:[º°]|o\b)?(-[A-Z]{1,2})?/;
const SUMULA_N = /^\s*S[úu]mula(?:\s+Vinculante)?\s*(?:n[º°.]*\s*)?(\d+)/i;
/** Chave estavel de cada artigo. Numero repetido na mesma norma (como no ADCT) ganha a ordem: #2, #3. */
export function chavesArtigos(sigla: string, textos: string[]): string[] {
  const vezes = new Map<string, number>();
  return textos.map((x) => {
    const a = NUMERO.exec(x), s = a ? null : SUMULA_N.exec(x);
    if (!a && !s) return chaveArtigo(sigla, x);
    const base = `${sigla}|${a ? `art:${a[1].replace(/\./g, "")}${a[2] ?? ""}` : `sum:${s![1]}`}`, n = (vezes.get(base) ?? 0) + 1;
    vezes.set(base, n);
    return n > 1 ? `${base}#${n}` : base;
  });
}
/** Como o artigo e citado ("Art. 37-A", "Súmula 12") e a busca que acha as questoes; null se o texto nao tem numero. */
export function citacao(sigla: string, texto: string): { chave: string; busca: string } | null {
  const a = NUMERO.exec(texto);
  if (a) {
    const n = a[1].replace(/\./g, ""), ordinal = Number(n) < 10 ? "º" : "", sufixo = a[2] ?? "";
    return { chave: `Art. ${n}${ordinal}${sufixo}`, busca: `"art ${n}${ordinal}${sufixo.replace("-", " ")}" ${sigla}` };
  }
  const s = SUMULA_N.exec(texto), tribunal = /TCU|STJ|STF/i.exec(sigla)?.[0] ?? "";
  return s ? { chave: `Súmula ${s[1]}`, busca: `"súmula ${s[1]}" ${tribunal}`.trim() } : null;
}
export function lerNotas(texto: string | null): NotasLei {
  try { const x = JSON.parse(texto ?? "{}"); return x && typeof x === "object" && !Array.isArray(x) ? x : {}; } catch { return {}; }
}
/** Notas do artigo; o registro antigo, pelo comeco do texto, continua valendo. */
export const notaDe = (n: NotasLei, chave: string, antiga?: string): NotaArtigo | undefined => n[chave] ?? (antiga ? n[antiga] : undefined);
/** Sem grifo nem anotacao o artigo sai do registro. */
export function comNota(n: NotasLei, chave: string, v: NotaArtigo, antiga = chave): NotasLei {
  const { [chave]: _, [antiga]: __, ...resto } = n;
  return v.grifos.length || v.nota.trim() ? { ...resto, [chave]: v } : resto;
}
/** Divide o texto em pedacos, marcando os grifados. Trechos que se cruzam: vale o que comeca antes. */
export function partes(texto: string, grifos: Grifo[]): { t: string; c?: Cor }[] {
  const achados = grifos.flatMap((g) => { const i = !g.t ? -1 : g.i !== undefined && texto.startsWith(g.t, g.i) ? g.i : texto.indexOf(g.t); return i < 0 ? [] : [{ i, f: i + g.t.length, c: g.c }]; }).sort((a, b) => a.i - b.i);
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
