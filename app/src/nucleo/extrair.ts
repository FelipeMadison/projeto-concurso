import type { Area, Texto } from "./tipos.ts";
/** Pedaco de texto do PDF: `y` e a linha de base contada do alto da pagina, em pontos. */
export type Pedaco = { t: string; x: number; y: number; w: number; h: number };
export type Pagina = { n: number; largura: number; altura: number; itens: Pedaco[]; imagens: [number, number, number, number][] };
type Linha = { t: string; x: number; fim: number; y: number; h: number; pag: number; col: number; de: number; ate: number; solta: string | null; junto: boolean };
export type Lidas = { questoes: Texto[]; faltam: number[]; gabarito: string; ce: boolean; quatro: boolean; recomeca: boolean };

const SOBE: Record<string, string> = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "−": "⁻", "–": "⁻", n: "ⁿ", x: "ˣ", o: "º", a: "ª", "º": "º", "ª": "ª", "°": "°" };
const DESCE: Record<string, string> = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "−": "₋" };
const troca = (t: string, m: Record<string, string>, sinal: string) => ([...t].every((c) => m[c]) ? [...t].map((c) => m[c]).join("") : `${sinal}(${t})`);
const mediana = (l: number[]) => { const o = [...l].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; };
const plano = (t: string) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Junta pedacos vizinhos em linhas. Potencia e indice nao podem virar numero comum: 10² nao e 102. */
function emLinhas(itens: Pedaco[], pag: number, col: number, de: number, ate: number): Linha[] {
  const grupos: { y: number; h: number; l: Pedaco[] }[] = [];
  for (const i of [...itens].sort((a, b) => b.h - a.h || a.y - b.y)) { // os maiores definem a linha; os pequenos se encaixam nela
    const g = grupos.find((g) => Math.abs(g.y - i.y) < g.h * (i.h < g.h * 0.85 ? 0.62 : 0.4)); if (g) g.l.push(i); else grupos.push({ y: i.y, h: i.h, l: [i] });
  }
  return grupos.sort((a, b) => a.y - b.y).map((g) => {
    const l = g.l.sort((a, b) => a.x - b.x); let t = "", fim = l[0].x, solta: string | null = null;
    l.forEach((i, k) => {
      const menor = i.h < g.h * 0.85, s = i.t.trim(), vao = i.x - fim;
      const peca = menor && k && s && /[\p{L}\d)\]⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣ]$/u.test(t) && g.y - i.y > g.h * 0.18 ? troca(s, SOBE, "^") : menor && k && s && i.y - g.y > g.h * 0.08 && /[\p{L}\d)₀₁₂₃₄₅₆₇₈₉₊₋]$/u.test(t) ? troca(s, DESCE, "_") : i.t;
      if (k === 1 && /^[A-Ea-e]$/.test(t.trim()) && vao > g.h * 0.45) solta = t.trim();
      if (k && vao > g.h * 0.16 && !/\s$/.test(t) && !/^\s/.test(peca)) t += " ";
      t += peca; fim = Math.max(fim, i.x + i.w);
    });
    t = t.replace(/[\u24B6-\u24E9]/g, (c) => c.normalize("NFKC")).replace(/[\u00a0\s]+/g, " ").trim();
    return { t, x: l[0].x, fim, y: g.y, h: g.h, pag, col, de, ate, solta: solta ?? (/^[A-Ea-e]$/.test(t) ? t : null), junto: false };
  }).filter((l) => l.t);
}
/** Procura a calha entre duas colunas. Linha que atravessa a pagina separa o que vem antes do que vem depois. */
function colunas(p: Pagina): Linha[] {
  const itens = p.itens.filter((i) => i.t.trim() && i.h > 3), brutas = emLinhas(itens, p.n, 0, 0, p.largura); if (!brutas.length) return [];
  const x0 = Math.min(...itens.map((i) => i.x)), x1 = Math.max(...itens.map((i) => i.x + i.w)), uma = () => brutas.map((l) => ({ ...l, de: x0, ate: x1 }));
  const cruza = (i: Pedaco, g: number) => i.x < g - 3 && i.x + i.w > g + 3; let melhor: { g: number; c: number } | null = null;
  for (let g = x0 + (x1 - x0) * 0.36; g <= x0 + (x1 - x0) * 0.64; g += 2) { const c = new Set(itens.filter((i) => cruza(i, g)).map((i) => Math.round(i.y))).size; if (!melhor || c < melhor.c || (c === melhor.c && Math.abs(g - (x0 + x1) / 2) < Math.abs(melhor.g - (x0 + x1) / 2))) melhor = { g, c }; }
  const { g, c } = melhor!, esq = itens.filter((i) => i.x + i.w <= g + 3), dir = itens.filter((i) => i.x >= g - 3), alturas = (l: Pedaco[]) => new Set(l.map((i) => Math.round(i.y))).size;
  // numa coluna de verdade, muitas linhas da direita comecam no mesmo lugar
  const inicios = new Map<number, number>(); for (const l of emLinhas(dir, p.n, 1, g, x1)) { const k = Math.round(l.x / 4); inicios.set(k, (inicios.get(k) ?? 0) + 1); }
  const nd = alturas(dir), alinhadas = Math.max(0, ...[...inicios].map(([k, n]) => n + (inicios.get(k + 1) ?? 0)));
  if (alturas(esq) < 5 || nd < 5 || c > (alturas(esq) + nd) * 0.12 || alinhadas < nd * 0.4) return uma();
  const meio = itens.filter((i) => cruza(i, g)), largas = emLinhas(itens.filter((i) => meio.some((c) => Math.abs(c.y - i.y) <= 2)), p.n, 0, x0, x1), saida: Linha[] = []; let antes = -Infinity;
  for (const fim of [...largas.map((l) => l.y), Infinity]) {
    const faixa = (l: Pedaco[]) => l.filter((i) => i.y > antes + 2 && i.y < fim - 2);
    saida.push(...emLinhas(faixa(esq), p.n, 1, x0, g), ...emLinhas(faixa(dir), p.n, 2, g, x1)); const l = largas.find((l) => l.y === fim); if (l) saida.push(l); antes = fim;
  }
  return saida;
}
/** Cabecalho e rodape se repetem no mesmo lugar das paginas, mudando so os numeros. Numero sozinho so sai se acompanhar a contagem das paginas. */
function semMoldura(paginas: Pagina[], linhas: Linha[]): Linha[] {
  const alt = new Map(paginas.map((p) => [p.n, p.altura])), borda = (l: Linha) => l.y < alt.get(l.pag)! * 0.11 || l.y > alt.get(l.pag)! * 0.91, folio = (l: Linha) => /^(?:p[aá]g(?:ina)?\.?\s*)?[-–]?\s*(\d{1,3})\s*[-–]?(?:\s*(?:\/|de)\s*\d+)?$/i.exec(l.t);
  // numero igual em todas as paginas, ou que anda junto com elas; "10 dias" e "30 dias" sao texto de questao
  const chaves = (l: Linha) => { const f = folio(l), y = Math.round(l.y / 8); return f ? [`n ${Number(f[1]) - l.pag}`] : [`${plano(l.t)} ${y}`, `${plano(l.t).replace(/\d+/g, (n) => `#${Number(n) - l.pag}`)} ${y}`]; }, vistas = new Map<string, Set<number>>(), minimo = Math.max(2, Math.min(3, paginas.length * 0.5));
  for (const l of linhas) if (borda(l)) for (const k of chaves(l)) vistas.set(k, (vistas.get(k) ?? new Set()).add(l.pag));
  return linhas.filter((l) => !borda(l) || INICIO[0].test(l.t) || INICIO[1].test(l.t) || FORTE.test(l.t) || !(chaves(l).some((k) => vistas.get(k)!.size >= minimo) || /^https?:\/\/\S+$/.test(l.t) || /^p[aá]g(ina)?\.?\s*\d/i.test(l.t)));
}

const INICIO = [
  /^0*(\d{1,4})\s*[|.)–-]?\s*(Q\s?\d{3,9})\b\s*/, // 1  Q2196640  Materia > Assunto
  /^quest[ãa]o\s*(?:n[º°o.]*\s*)?0*(\d{1,3})\b\s*[-–:.)]*\s*/i,
  /^0*(\d{1,3})\s*[.)–-]+\s*(?=\D|$)/,
  /^0*(\d{1,3})(?:\s+(?=[^\d\s%,.;)])|$)/,
];
const FORTE = /^(?:\(\s*([A-Ea-e])\s*\)|([A-Ea-e])\s*[).–-])\s*(?=\S|$)/;
const letraDe = (l: Linha) => { const m = FORTE.exec(l.t); return m ? (m[1] ?? m[2]).toUpperCase() : l.solta?.toUpperCase() ?? null; };

/** Escolhe a sequencia 1, 2, 3… que melhor explica o texto: numeros soltos e listas dentro do enunciado ficam de fora. */
function sequencia(l: Linha[], r: RegExp): { cadeia: { i: number; n: number }[]; pontos: number } {
  const cand = l.flatMap((x, i) => { const m = r.exec(x.t); return m ? [{ i, n: Number(m[1]) }] : []; }).filter((c) => c.n > 0), as: number[] = [0];
  for (const x of l) as.push(as.at(-1)! + (letraDe(x) === "A" ? 1 : 0));
  const pt = cand.map(() => 0), pai = cand.map(() => -1), porN = new Map<number, number[]>(); let fim = -1;
  const vale = (de: number, ate: number) => { const k = as[ate] - as[de]; return k === 1 ? 3 : k === 0 ? 1 : Math.max(-3, 3 - 2 * (k - 1)); };
  cand.forEach((c, j) => {
    pt[j] = c.n === 1 ? 0.5 : 0;
    for (let d = 1; d <= 4; d++) for (const a of porN.get(c.n - d) ?? []) { const s = pt[a] + vale(cand[a].i, c.i) - (d - 1) * 2; if (s > pt[j]) { pt[j] = s; pai[j] = a; } }
    porN.set(c.n, [...(porN.get(c.n) ?? []), j]);
  });
  let pontos = -Infinity; cand.forEach((c, j) => { const s = pt[j] + Math.min(3, vale(c.i, l.length)); if (s > pontos) { pontos = s; fim = j; } });
  const cadeia: { i: number; n: number }[] = []; for (let j = fim; j >= 0; j = pai[j]) cadeia.unshift(cand[j]);
  return { cadeia, pontos };
}

const COMPOSTA = /(^|\s)(arco|couve|beija|para|porta|m[ée]dico|greco|luso|afro|ex|vice|p[óo]s|pr[ée]|pr[óo]|rec[ée]m|al[ée]m|aqu[ée]m|boa|m[áa]|bem|n[ãa]o|segunda|ter[çc]a|quarta|quinta|sexta|decreto|norma|guarda|sal[áa]rio|medida|primeir[oa]|diretora?|secret[áa]ri[oa]|procuradora?|s[óo]cio|t[ée]cnico|pol[íi]tico|econ[ôo]mico)-$/i;
/** micro-ondas, anti-inflamatorio, anti-higienico: prefixo antes de h ou da mesma vogal guarda o hifen. */
const PREFIXO = /(?:^|\s)\p{L}*(?:([aeiou])-(?:\1|h)|(?:super|hiper|inter)-[hr])$/iu;
const PRONOME = /^(se|lo|la|los|las|lhe|lhes|me|te|nos|vos|o|a|os|as|no|na)\b/;
/** Refaz os paragrafos: quebra so onde o original quebra de proposito. */
export function paragrafos(l: { t: string; x: number; fim: number; y: number; h: number; ate: number; de: number; pag: number; col: number }[], passo: number): string {
  let s = "";
  l.forEach((x, i) => {
    const a = l[i - 1]; if (!a) { s = x.t; return; }
    const mesma = a.pag === x.pag && a.col === x.col, direita = Math.max(a.de + (a.ate - a.de) * 0.9, ...l.filter((y) => y.pag === a.pag && y.col === a.col).map((y) => y.fim));
    const curta = a.fim < direita - (a.ate - a.de) * 0.14, vao = mesma && x.y - a.y > passo * 1.45, item = (/[.;:)]$/.test(a.t) && /^(est[áa]o? corret|est[áa] incorret|[ée] correto|s[ãa]o corret|assinale|quais |a sequ[êe]ncia|a alternativa|a op[çc][ãa]o|marque)/i.test(x.t)) || /^([IVX]{1,4}\s*[.)–-]|[•▪●–—-]\s|\(\s*\)|\d{1,2}[.)]\s)/.test(x.t);
    if (vao || curta || item) s += "\n" + x.t;
    else if (/\p{Ll}-$/u.test(s) && /^\p{Ll}/u.test(x.t)) s = PRONOME.test(x.t) || COMPOSTA.test(s) || PREFIXO.test(s.slice(-12) + x.t.slice(0, 1)) ? s + x.t : s.slice(0, -1) + x.t;
    else s += " " + x.t;
  });
  return s.trim();
}

const APOIO = /^(textos?\b|leia\b|aten[cç][aã]o\b|para responder|as quest[oõ]es|considere o (texto|trecho|fragmento)|utilize o texto|observe o texto|responda [aà]s|o texto (a seguir|abaixo)|nas quest[oõ]es)/i;
const FAIXA = /quest[oõ]es?\s*(?:n[úu]meros?\s*)?(?:de\s*)?(\d{1,3})\s*(?:a|à|e|até|-|–)\s*(\d{1,3})/i;
const FIGURA = /\b(figuras?|gr[aá]ficos?|imagem|imagens|charges?|tirinhas?|tabelas?|quadros? (a seguir|abaixo)|diagramas?|mapas?|sublinhad[ao]s?|grifad[ao]s?|em destaque|destacad[ao]s?|negrito)\b/i;
const NOMES = /^(l[ií]ngua|portugu[eê]s|matem[aá]tica|racioc[ií]nio|inform[aá]tica|no[cç][oõ]es|direito|conhecimentos?|legisla[cç][aã]o|atualidades|administra[cç][aã]o|contabilidade|hist[oó]ria|geografia|ci[eê]ncias?|biologia|f[ií]sica|qu[ií]mica|filosofia|sociologia|economia|estat[ií]stica|[eé]tica|reda[cç][aã]o oficial|arquivologia|auditoria|finan[cç]as|sa[uú]de|sus\b|pedagog|did[aá]tica|educa[cç][aã]o|engenharia|tecnologia|seguran[cç]a|gest[aã]o|pol[ií]ticas|interpreta[cç][aã]o|espanhol|ingl[eê]s|enfermagem|medicina|psicologia|servi[cç]o social|lei\b|c[oó]digo|estatuto)/i;
const MENORES = new Set(["de", "da", "do", "das", "dos", "e", "em", "a", "o", "ao", "à", "para", "com", "no", "na"]);
/** Titulo de materia no meio da prova: linha curta, sozinha, em maiusculas ou com nome conhecido. */
function materiaEm(l: Linha): string | null {
  const t = l.t.replace(/\s*[:.–-]\s*$/, "").replace(/^(disciplina|mat[eé]ria|prova de|bloco \w+\s*[-–:])\s*:?\s*/i, "").trim();
  if (t.length < 3 || t.length > 60 || /[?!;]|\d{3}/.test(t) || !NOMES.test(t)) return null;
  const alta = t === t.toUpperCase(); if (!alta && (t.split(" ").length > 6 || !/^\p{Lu}/u.test(t) || t.split(" ").some((p) => !MENORES.has(p) && !/^\p{Lu}/u.test(p)))) return null;
  return alta ? t.toLowerCase().split(" ").map((p, i) => (i && MENORES.has(p) ? p : p.charAt(0).toUpperCase() + p.slice(1))).join(" ") : t;
}

/** A, B, C, D (E) em ordem. Fica com a ultima sequencia completa, para nao confundir com itens do enunciado. */
function alternativas(l: Linha[]): number[] {
  let melhor: number[] = [];
  l.forEach((x, i) => {
    if (letraDe(x) !== "A") return; const s = [i];
    for (let j = i + 1; j < l.length && s.length < 5; j++) { const k = letraDe(l[j]); if (k === "ABCDE"[s.length] && !!FORTE.exec(l[j].t) === !!FORTE.exec(x.t) && (l[j].col !== x.col || l[j].pag !== x.pag || Math.abs(l[j].x - x.x) < (FORTE.test(x.t) ? 60 : 14))) s.push(j); }
    if (s.length >= 2 && s.length >= melhor.length) melhor = s;
  });
  return melhor;
}
/** Varias alternativas na mesma linha: (A) 10 (B) 20 (C) 30 */
function embutidas(t: string): { antes: string; alt: string[] } | null {
  for (const r of [/\(\s*([A-E])\s*\)/g, /(?:^|\s)([a-e])\)/g, /(?:^|\s)([A-E])\)/g]) {
    const m = [...t.matchAll(r)]; for (let i = m.length - 1; i >= 0; i--) {
      if (m[i][1].toUpperCase() !== "A") continue; const s = [m[i]]; for (const x of m.slice(i + 1)) if (x[1].toUpperCase() === "ABCDE"[s.length]) s.push(x);
      if (s.length >= 4) return { antes: t.slice(0, s[0].index).trim(), alt: s.map((x, k) => t.slice(x.index + x[0].length, s[k + 1]?.index).trim()) };
    }
  }
  return null;
}
const semMarca = (l: Linha) => { const m = FORTE.exec(l.t); return { ...l, t: (m ? l.t.slice(m[0].length) : l.t.replace(/^[A-Ea-e]\s*/, "")).trim() }; };

/** Le as questoes completas. O que nao for reconhecido com clareza aparece em `faltam`, nunca e inventado. */
export function extrair(paginas: Pagina[]): Lidas {
  const l = semMoldura(paginas, paginas.flatMap(colunas)), tudo = lerTrecho(paginas, l); let melhor = tudo;
  // varias provas no mesmo arquivo: a numeracao volta ao 1. Cada parte e lida sozinha e as questoes seguem numeradas em ordem
  for (const r of INICIO) {
    const cand = l.flatMap((x, i) => { const m = r.exec(x.t); return m ? [{ i, n: Number(m[1]) }] : []; }), as = (a: number, b: number) => l.slice(a, b).filter((x) => letraDe(x) === "A").length;
    const uns = cand.filter((c) => c.n === 1 && cand.some((d) => d.n === 2 && d.i > c.i && as(c.i, d.i) === 1)).filter((c, k, t) => !k || as(t[k - 1].i, c.i) >= 2); if (uns.length < 2) continue;
    const partes = uns.map((u, k) => lerTrecho(paginas, l.slice(k ? u.i : 0, uns[k + 1]?.i))), total = partes.reduce((n, p) => n + p.questoes.length, 0); if (total <= melhor.questoes.length) continue;
    let base = 0; const questoes: Texto[] = [], faltam: number[] = []; for (const p of partes) { if (!p.questoes.length) continue; const d = base + 1 - p.questoes[0].questao; for (const q of p.questoes) questoes.push({ ...q, questao: q.questao + d }); faltam.push(...p.faltam.map((n) => n + d)); base = questoes.at(-1)!.questao; }
    melhor = { questoes, faltam, gabarito: "", ce: partes.every((p) => p.ce || !p.questoes.length), quatro: questoes.every((q) => !q.ce && q.alternativas.length <= 4), recomeca: true };
  }
  return melhor;
}
function lerTrecho(paginas: Pagina[], l: Linha[]): Lidas {
  const nada = { questoes: [], faltam: [], gabarito: "", ce: false, quatro: false, recomeca: false }; if (l.length < 3) return nada;
  const passos = l.flatMap((x, i) => { const a = l[i - 1], d = a && a.pag === x.pag && a.col === x.col ? x.y - a.y : 0; return d > 2 ? [d] : []; }), passo = Math.max(mediana(l.map((x) => x.h)) * 1.05, Math.min(mediana(passos), mediana(l.map((x) => x.h)) * 1.7));
  const vao = (i: number) => { const a = l[i - 1], b = l[i]; return !a || a.pag !== b.pag || a.col !== b.col ? 0 : (b.y - a.y) / passo; };
  // gabarito no fim do proprio arquivo
  let corte = l.length; for (let i = l.length - 1; i > l.length * 0.4; i--) if (/^(gabaritos?( (oficial|preliminar|definitivo))*|respostas?( corretas?)?)\s*:?$/i.test(l[i].t) || /^(gabarito|respostas)\s*:?\s*0*1\s*[:.)-]/i.test(l[i].t)) { corte = i; break; }
  const corpo = l.slice(0, corte), gabarito = l.slice(corte).map((x) => x.t).join("\n").replace(/^(gabaritos?( (oficial|preliminar|definitivo))*|respostas?( corretas?)?)\s*:?\s*/i, "").trim();
  const julgam = /\bjulgue\b/i.test(corpo.map((x) => x.t).join(" "));
  const ops = INICIO.map((r, k) => ({ r, k, ...sequencia(corpo, r) })).filter((o) => o.cadeia.length); if (!ops.length) return nada;
  // rotulo explicito vence numero solto quando explica quase o mesmo
  const topo = Math.max(...ops.map((o) => o.pontos)), op = ops.find((o) => o.pontos >= topo * 0.85)!, { r, k: forma } = op; let { cadeia } = op;
  if (forma >= 2 && cadeia.length < 2 && !alternativas(corpo.slice(cadeia[0].i)).length) return nada;
  const trechos = cadeia.map((c, j) => ({ ...c, l: corpo.slice(c.i, cadeia[j + 1]?.i ?? corpo.length) })), comAlt = trechos.filter((t) => alternativas(t.l).length >= 4 || embutidas(t.l.map((x) => x.t).join(" "))).length;
  const ce = comAlt < trechos.length * 0.3 && (julgam || /\bcerto\b[\s\S]{0,40}\berrado\b/i.test(corpo.map((x) => x.t).join(" ")));
  if (!ce && comAlt < Math.max(1, trechos.length * 0.4)) return nada;

  const usadas = new Map(corpo.map((x, i) => [x, i])), questoes: Texto[] = []; let materia: string | null = null, apoio: { t: string; de: number; ate: number; livre: boolean } | null = null;
  /** O que sobra entre uma questao e outra: titulo de materia e texto de apoio das proximas. */
  const sobra = (s: Linha[], n: number) => {
    const resto = s.filter((x) => { const m = x.t.length <= 60 ? materiaEm(x) : null; if (m) { materia = m; if (apoio?.livre) apoio = null; } return !m; }); if (!resto.length) return;
    const t = paragrafos(resto, passo); if (t.length < 25) return; const f = FAIXA.exec(t); apoio = f ? { t, de: Number(f[1]), ate: Number(f[2]), livre: false } : { t, de: n, ate: n, livre: true };
  };
  const inicio = corpo.slice(0, cadeia[0].i); let ini = inicio.length; // da capa, so interessa o que esta logo antes da primeira questao
  const pg0 = corpo[cadeia[0].i].pag; // na pagina anterior, so vale texto que diz para quais questoes serve
  for (let i = inicio.length - 1; i >= 0 && i > inicio.length - 90 && inicio[i].pag >= pg0 - 1; i--) { const x = inicio[i], perto = inicio.slice(i, i + 3).map((y) => y.t).join(" "); if (x.pag === pg0 ? APOIO.test(x.t) || materiaEm(x) || (ce && /julgue/i.test(x.t)) : APOIO.test(x.t) && (FAIXA.test(perto) || /para responder|responda/i.test(perto))) ini = i; }
  if (ini < inicio.length) sobra(inicio.slice(ini), cadeia[0].n);

  trechos.forEach(({ n, l: todas }, j) => {
    const cab = r.exec(todas[0].t)!, q: Texto = { questao: n, materia, assunto: null, codigo: forma === 0 ? cab[2].replace(/\s/g, "") : null, banca: null, orgao: null, prova: null, ano: null, apoio: null, enunciado: "", alternativas: [], areas: [], figuras: [], figura: false, ce };
    let ls = [{ ...todas[0], t: todas[0].t.slice(cab[0].length).trim(), solta: null }, ...todas.slice(1)]; const origem = todas; let k0 = 0;
    // ficha do site: Materia > Assunto e a linha Ano / Banca / Orgao / Prova
    const iAno = ls.slice(0, 6).findIndex((x) => /\bAno:\s*\d{4}/i.test(x.t));
    if (iAno >= 0) {
      const topico = ls.slice(0, iAno).map((x) => x.t).join(" ").trim(); let f = iAno + 1; const h = ls[iAno].h, base = usadas.get(origem[iAno])!;
      const largo = Math.max(...ls.slice(0, 40).map((x) => x.fim)); // a ficha so continua em linha com rotulo, ou quando a anterior encheu a largura
      while (f < ls.length && f < iAno + 6 && (/^(?:Ano|Bancas?|[ÓO]rg[ãa]os?|Provas?):/i.test(ls[f].t) || ls[f - 1].fim > largo - (ls[f].ate - ls[f].de) * 0.16) && vao(base + f - iAno) < 1.4 && Math.abs(ls[f].h - h) < h * 0.07) f++;
      // sem espaco nem letra diferente nao da para saber onde a ficha acaba: fica com a linha dela
      if (f >= iAno + 6 || (f < ls.length && letraDe(ls[f]) === "A")) f = iAno + 1;
      if (f > iAno + 1 && ls[f] && vao(base + f - iAno) < 1.15 && Math.abs(ls[f].h - h) < h * 0.07) q.figura = true; // sem divisao visivel: mostra tambem o original
      const ficha = ls.slice(iAno, f).map((x) => x.t).join(" "), pega = (a: string) => new RegExp(`(?:${a}):\\s*(.*?)\\s*(?=(?:Ano|Bancas?|[ÓO]rg[ãa]os?|Provas?):|$)`, "i").exec(ficha)?.[1].trim() || null;
      q.ano = Number(/\bAno:\s*(\d{4})/i.exec(ficha)?.[1]) || null; q.banca = pega("Bancas?"); q.orgao = pega("[ÓO]rg[ãa]os?"); q.prova = pega("Provas?");
      if (topico) { const [m, ...a] = topico.split(/\s*>\s*/); q.materia = m.trim() || null; q.assunto = a.join(" > ").trim() || null; }
      k0 = f;
    } else if (/>/.test(ls[0].t) && forma === 0) { const [m, ...a] = ls[0].t.split(/\s*>\s*/); q.materia = m.trim(); q.assunto = a.join(" > ").trim() || null; k0 = 1; }
    ls = ls.slice(k0).filter((x, i) => x.t || i); const desloca = todas.length - ls.length, idx = (i: number) => usadas.get(todas[i + desloca])!;
    const alt = ce ? [] : alternativas(ls); let fim = ls.length, corta = -1;
    if (ce) { for (let i = 1; i < ls.length; i++) { const muda = ls[i].col !== ls[i - 1].col || ls[i].pag !== ls[i - 1].pag, novo = /^texto\b/i.test(ls[i].t) || /\bjulgue\b/i.test(ls.slice(i).map((x) => x.t).join(" ")); if (materiaEm(ls[i]) || (novo && (vao(idx(i)) > 1.3 || (muda && /[.!?;:"”)]$/.test(ls[i - 1].t) && /^[\p{Lu}"“]/u.test(ls[i].t))))) { corta = i; break; } } }
    else if (alt.length) {
      const dist = alt.slice(1).map((a) => vao(idx(a))), entre = Math.max(1.5, ...dist);
      for (let i = alt.at(-1)! + 1; i < ls.length; i++) if (vao(idx(i)) > entre * 1.15 || (vao(idx(i)) > 1.45 && entre < 1.6) || APOIO.test(ls[i].t) || materiaEm(ls[i])) { corta = i; break; }
    }
    if (corta > 0) fim = corta;
    const meu = ls.slice(0, fim), junto = paragrafos(meu.filter((x) => x.t), passo), emb = ce ? null : embutidas(junto); let resumo: string;
    if (alt.length >= 2 && !(emb && emb.alt.length > alt.length)) {
      resumo = paragrafos(meu.slice(0, alt[0]).filter((x) => x.t), passo); q.alternativas = alt.map((a, i) => { const p = meu.slice(a, alt[i + 1] ?? fim).map((x, k) => (k ? x : semMarca(x))).filter((x) => x.t); return p.length ? paragrafos(p, passo) : ""; });
    } else { resumo = emb ? emb.antes : junto; q.alternativas = emb?.alt ?? []; }
    const semCE = q.alternativas.length ? resumo : resumo.replace(/\s*(?:\(\s*\)|[○◯⭘]|\bC)?\s*\bcerto\s*(?:\(\s*\)|[○◯⭘]|\bE)?\s*errado\s*$/i, "").trim(); q.enunciado = semCE; if (semCE !== resumo) q.ce = true;
    const ap = apoio; if (ap && ((n >= ap.de && n <= ap.ate) || (ap.livre && (ce || /\btextos?\b/i.test(q.enunciado))))) q.apoio = ap.t.slice(0, 40_000);
    if (!q.materia) q.materia = materia;
    // onde a questao esta no papel, por coluna
    const caixas = new Map<string, [number, number, number, number, number]>();
    for (const x of todas.slice(0, fim + desloca)) { const c = `${x.pag} ${x.col}`, a = caixas.get(c), y = x.y - x.h * 1.15, b = x.y + x.h * 0.5; caixas.set(c, a ? [a[0], a[1], Math.min(a[2], y), a[3], Math.max(a[4], b)] : [x.pag, x.de, y, x.ate, b]); }
    const prox = todas[fim + desloca] ?? corpo[cadeia[j + 1]?.i ?? -1], ult = todas[fim + desloca - 1];
    q.areas = [...caixas.values()].slice(0, 20).map(([p, a, y, b, f]) => {
      const pg = paginas.find((x) => x.n === p)!, teto = prox && prox.pag === p && prox.col === ult.col && prox.y > f ? prox.y - prox.h * 1.2 : pg.altura * 0.94;
      for (const [ix, iy, iw, ih] of pg.imagens) if (iw > 18 && ih > 18 && ix + iw / 2 > a && ix + iw / 2 < b && iy + ih / 2 > y && iy < teto && iy + ih <= teto + 6) { q.figuras.push([p, ix, iy, iw, ih].map((v) => Math.round(Math.max(0, v) * 10) / 10) as Area); f = Math.max(f, Math.min(teto, iy + ih + 2)); }
      return [p, a - 3, Math.max(0, y), b - a + 6, f - Math.max(0, y)].map((v, i) => (i ? Math.round(Math.max(0, v) * 10) / 10 : v)) as Area;
    });
    if (FIGURA.test(q.enunciado) || (!q.ce && (q.alternativas.length < 4 || q.alternativas.some((a) => !a))) || !q.enunciado) q.figura = true;
    q.enunciado = q.enunciado.slice(0, 30_000); q.alternativas = q.alternativas.map((a) => a.slice(0, 6000)); for (const c of ["materia", "assunto", "banca", "orgao", "prova"] as const) q[c] = q[c]?.slice(0, 300) ?? null;
    q.figuras = q.figuras.slice(0, 20); questoes.push(q); if (corta > 0) sobra(ls.slice(corta), n + 1);
  });
  const nums = new Set(cadeia.map((c) => c.n)), faltam: number[] = []; for (let n = cadeia[0].n; n < cadeia.at(-1)!.n; n++) if (!nums.has(n)) faltam.push(n);
  return { recomeca: false, questoes, faltam, gabarito, ce, quatro: !ce && questoes.every((q) => q.alternativas.length <= 4) };
}

const BANCAS: [RegExp, string][] = [[/\bcebraspe\b/i, "Cebraspe"], [/\bcespe\b/i, "Cebraspe (Cespe)"], [/funda[cç][aã]o get[uú]lio vargas|\bfgv\b/i, "FGV"], [/funda[cç][aã]o carlos chagas|\bfcc\b/i, "FCC"], [/\bvunesp\b/i, "Vunesp"], [/\bcesgranrio\b/i, "Cesgranrio"], [/\bibfc\b/i, "IBFC"], [/\bquadrix\b/i, "Quadrix"], [/\bidecan\b/i, "Idecan"], [/\baocp\b/i, "Instituto AOCP"], [/\bfadesp\b/i, "Fadesp"], [/\bfundatec\b/i, "Fundatec"], [/\bconsulplan\b/i, "Consulplan"], [/\biades\b/i, "Iades"], [/\bfunrio\b/i, "Funrio"], [/\bfepese\b/i, "Fepese"], [/\bobjetiva concursos\b/i, "Objetiva"], [/\bselecon\b/i, "Selecon"], [/\binep\b/i, "Inep"], [/\bfuncab\b/i, "Funcab"], [/\bibade\b/i, "Ibade"], [/\bcomperve\b/i, "Comperve"], [/\besaf\b/i, "Esaf"], [/\bnc[- ]?ufpr\b/i, "NC-UFPR"]];
/** Banca, ano e orgao da capa. So responde quando ha uma unica possibilidade. */
export function capa(paginas: Pagina[], nome: string): { banca: string | null; ano: number | null; orgao: string | null } {
  const linhas = paginas.slice(0, 2).flatMap(colunas), t = nome.replace(/[_-]+/g, " ") + "\n" + linhas.map((l) => l.t).join("\n"), b = [...new Set(BANCAS.filter(([r]) => r.test(t)).map(([, n]) => n.split(" (")[0]))];
  const anos = (s: string) => [...new Set([...s.matchAll(/(?<!\d)(?:19[89]\d|20[0-4]\d)(?!\d)/g)].map((m) => Number(m[0])))], doNome = anos(nome), daCapa = anos(paginas.slice(0, 1).flatMap(colunas).slice(0, 25).map((l) => l.t).filter((x) => !/constitui|\blei\b|decreto|resolu/i.test(x)).join("\n"));
  const o = linhas.slice(0, 25).map((l) => l.t).filter((x) => /^(prefeitura|tribunal|minist[eé]rio|secretaria|universidade|instituto (federal|nacional)|pol[ií]cia|c[aâ]mara|assembleia|governo|banco|empresa|companhia|conselho|defensoria|procuradoria|senado|superintend[eê]ncia|ag[eê]ncia)\b/i.test(x) && x.length < 90);
  return { banca: b.length === 1 ? b[0] : null, ano: doNome.length === 1 ? doNome[0] : daCapa.length === 1 ? daCapa[0] : null, orgao: new Set(o.map(plano)).size === 1 ? o[0] : null };
}
