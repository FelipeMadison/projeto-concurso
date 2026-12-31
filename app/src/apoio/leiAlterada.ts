/** Citacoes a leis no texto de uma questao e aviso quando a norma mudou depois do ano da prova. */
const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const lei = (n: string) => `\\blei(?:\\s+federal)?(?:\\s+n\\.?\\s*[o°º]?\\.?)?\\s*${n}\\b`;

// [sigla do texto em Materiais, como a norma e escrita (sem acento)]
const NORMAS: [string, RegExp][] = ([
  ["CF", "\\bconstituicao(?: federal| da republica)?|\\bcf(?:/(?:19)?88)?\\b|\\bcrfb\\b"],
  ["LINDB", "\\blindb\\b|lei de introducao as normas"],
  ["CC", "\\bcodigo civil\\b"],
  ["CPC", "\\bcodigo de processo civil\\b|\\bn?cpc\\b"],
  ["CP", "\\bcodigo penal\\b(?! militar)"],
  ["CPP", "\\bcodigo de processo penal\\b(?! militar)|\\bcpp\\b"],
  ["CLT", "\\bclt\\b|consolidacao das leis do trabalho"],
  ["CTN", "\\bctn\\b|codigo tributario nacional"],
  ["CDC", "\\bcdc\\b|codigo de defesa do consumidor"],
  ["CTB", "\\bctb\\b|codigo de transito"],
  ["LRF", "\\blrf\\b|lei de responsabilidade fiscal|lei complementar(?: n\\.?\\s*[o°º]?\\.?)?\\s*101\\b"],
  ["8112", lei("8\\.?112")],
  ["8666", lei("8\\.?666")],
  ["14133", lei("14\\.?133")],
  ["8429", `${lei("8\\.?429")}|lei de improbidade`],
  ["9784", lei("9\\.?784")],
  ["13709", `${lei("13\\.?709")}|\\blgpd\\b`],
  ["12527", `${lei("12\\.?527")}|lei de acesso a informacao`],
] as [string, string][]).map(([s, r]) => [s, new RegExp(r, "g")]);

const ARTIGO = /\bart(?:igo)?s?\b\.?\s*(\d{1,4}(?:\.\d{3})?(?:-[a-z])?)((?:\s*[o°º])?(?:\s*(?:,|e|a)\s*\d{1,4}\s*[o°º]?)*)/g;

export type Citacao = { sigla: string; artigo: string };

/** "art. 37 da CF", "arts. 5º e 6º da Constituição": artigo seguido, de perto, pela norma. */
export function citacoes(texto: string): Citacao[] {
  const t = semAcento(texto), normas = NORMAS.flatMap(([sigla, r]) => [...t.matchAll(r)].map((m) => ({ sigla, i: m.index }))).sort((a, b) => a.i - b.i);
  const achou = new Map<string, Citacao>();
  for (const m of t.matchAll(ARTIGO)) {
    const fim = m.index + m[0].length, norma = normas.find((n) => n.i >= fim && n.i - fim <= 90);
    // entre o artigo e a norma nao pode comecar outra frase nem outro artigo
    if (!norma || /\bart(?:igo|s)?\b|[.;:?!]\s/.test(t.slice(fim, norma.i))) continue;
    const numeros = [m[1], ...(m[2].match(/\d{1,4}/g) ?? [])];
    for (const n of numeros) { const artigo = n.replace(/\./g, "").toUpperCase(); achou.set(`${norma.sigla} ${artigo}`, { sigla: norma.sigla, artigo }); }
  }
  return [...achou.values()];
}

const citada = (texto: string, sigla: string) => new RegExp(NORMAS.find(([s]) => s === sigla)![1].source).test(texto);

// ano da reforma e quando ela atinge a questao
const REFORMAS: { ano: number; norma: string; atinge: (t: string, c: Citacao[]) => boolean }[] = [
  { ano: 2019, norma: "Constituição (EC 103/2019, previdência)", atinge: (_, c) => c.some((x) => x.sigla === "CF" && ["40", "201", "202", "203"].includes(x.artigo)) },
  { ano: 2021, norma: "Constituição (EC 109/2021, finanças públicas)", atinge: (_, c) => c.some((x) => x.sigla === "CF" && ["29-A", "163", "164-A", "165", "167", "168", "169"].includes(x.artigo)) },
  { ano: 2023, norma: "Reforma Tributária (EC 132/2023)", atinge: (t, c) => /\bicms\b|\biss(qn)?\b|\bipi\b|\bpis\b|\bcofins\b|sistema tributario nacional/.test(t) || c.some((x) => x.sigla === "CF" && Number(x.artigo) >= 145 && Number(x.artigo) <= 162) },
  { ano: 2019, norma: "Lei 8.112/1990", atinge: (t) => citada(t, "8112") },
  { ano: 2021, norma: "Lei 8.666/1993 (substituída pela Lei 14.133/2021)", atinge: (t) => citada(t, "8666") },
  { ano: 2021, norma: "Lei 8.429/1992 (Lei 14.230/2021)", atinge: (t) => citada(t, "8429") },
  { ano: 2015, norma: "Processo Civil (CPC/2015)", atinge: (t) => citada(t, "CPC") },
  { ano: 2017, norma: "CLT (reforma trabalhista, Lei 13.467/2017)", atinge: (t) => citada(t, "CLT") },
];

/** Normas reformadas depois do ano da prova. Sem ano, nao ha o que avisar. */
export function leiAlterada(texto: string, ano: number | null | undefined): string[] {
  if (!ano) return [];
  const t = semAcento(texto), c = citacoes(texto);
  return REFORMAS.filter((r) => ano < r.ano && r.atinge(t, c)).map((r) => r.norma);
}
