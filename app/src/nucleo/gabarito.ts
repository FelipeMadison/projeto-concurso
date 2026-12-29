import type { Config, Item } from "./tipos.ts";
/** Gabarito achado dentro do proprio PDF: so vale completo e sem contradicao. */
export function acharGabarito(texto: string, c: Pick<Config, "primeira" | "quantidade" | "alternativas">): Item[] | null {
  const direto = lerGabarito(texto, c); if ("itens" in direto) return direto.itens;
  const m = new Map<number, string>(), ultima = c.primeira + c.quantidade - 1;
  for (const x of texto.normalize("NFKC").matchAll(/(?<![\d.,])0*(\d{1,4})\s*[:.)|\-–]?\s*(certo|errado|anulad[ao]|[A-EX*])(?![\p{L}\d])/giu)) {
    const q = Number(x[1]), p = x[2].toUpperCase(), l = p.length === 1 ? (p === "*" ? "X" : p) : p[0] === "A" ? "X" : p[0]; if (q < c.primeira || q > ultima || (l !== "X" && !c.alternativas.includes(l)) || (m.has(q) && m.get(q) !== l)) return null; m.set(q, l);
  }
  return m.size === c.quantidade ? [...m].sort((a, b) => a[0] - b[0]).map(([questao, l]) => ({ questao, gabarito: l === "X" ? null : l, anulada: l === "X" })) : null;
}
export type Leitura = { itens: Item[] } | { erro: string };
/** Le o gabarito colado. Na duvida, recusa e diz o motivo; nunca adivinha nem descarta texto. */
export function lerGabarito(texto: string, c: Pick<Config, "primeira" | "quantidade" | "alternativas">): Leitura {
  const erro = (m: string) => ({ erro: m }), ultima = c.primeira + c.quantidade - 1;
  if (texto.length > 20_000) return erro("O texto colado é grande demais para ser um gabarito.");
  let t = texto.normalize("NFKC").toUpperCase().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\r\n?/g, "\n").trim();
  if (c.alternativas === "CE") t = t.replace(/\bCERTO\b/g, "C").replace(/\bERRADO\b/g, "E");
  t = t.replace(/\bANULAD[AO]\b/g, "X");
  if (!t) return erro("Cole o gabarito.");
  const pares: [number, string][] = [];
  if (!/\d/.test(t)) {
    const letras = t.split(/[\s,;/]+/).filter(Boolean).join("");
    const ruim = [...letras].find((x) => !/[A-Z*]/.test(x)); if (ruim) return erro(`Não entendi "${ruim}". Use só as letras, ou X para anulada.`);
    if (letras.length !== c.quantidade) return erro(`A prova tem ${c.quantidade} questões e o gabarito colado tem ${letras.length}.`);
    [...letras].forEach((l, i) => pares.push([c.primeira + i, l]));
  } else {
    const linhas = t.split("\n").map((l) => l.trim()).filter(Boolean), campos = (l: string) => l.split(/[\s,;|]+/).filter(Boolean);
    const numeros = linhas.map((l) => campos(l).every((x) => /^\d+$/.test(x))), letras = linhas.map((l) => campos(l).every((x) => /^[A-Z*]$/.test(x)));
    if (linhas.length % 2 === 0 && linhas.every((_, i) => (i % 2 ? letras[i] : numeros[i]))) {
      for (let i = 0; i < linhas.length; i += 2) {
        const n = campos(linhas[i]), l = campos(linhas[i + 1]);
        if (n.length !== l.length) return erro(`Linha ${i + 2}: são ${n.length} números e ${l.length} respostas.`);
        n.forEach((x, j) => pares.push([Number(x), l[j]]));
      }
    } else {
      const re = /(\d+)(?:\s*[-:.)=|])?\s*([A-Z*])(?=$|[\s,;|])[\s,;|]*/y;
      while (re.lastIndex < t.length) {
        const i = re.lastIndex, m = re.exec(t);
        if (!m) return erro(`Não entendi "${t.slice(i).trim().split(/\s/).slice(0, 2).join(" ").slice(0, 24)}" (linha ${t.slice(0, i).split("\n").length}). Cole só números e respostas.`);
        pares.push([Number(m[1]), m[2]]);
      }
    }
  }
  const mapa = new Map<number, string>();
  for (const [q, l] of pares) {
    if (q < c.primeira || q > ultima) return erro(`A questão ${q} não faz parte desta prova (${c.primeira} a ${ultima}).`);
    if (mapa.has(q)) return erro(`A questão ${q} aparece mais de uma vez.`);
    if (l !== "X" && l !== "*" && !c.alternativas.includes(l)) return erro(`Questão ${q}: a resposta "${l}" não existe nesta prova.`);
    mapa.set(q, l);
  }
  const faltam = Array.from({ length: c.quantidade }, (_, i) => c.primeira + i).filter((q) => !mapa.has(q));
  if (faltam.length) return erro(`Faltam ${faltam.length} questões: ${faltam.slice(0, 8).join(", ")}${faltam.length > 8 ? "…" : ""}.`);
  return { itens: [...mapa].sort((a, b) => a[0] - b[0]).map(([questao, l]) => (l === "X" || l === "*" ? { questao, gabarito: null, anulada: true } : { questao, gabarito: l, anulada: false })) };
}
