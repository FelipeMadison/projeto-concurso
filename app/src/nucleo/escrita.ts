import type { Geral } from "./tipos.ts";
/** Uma redacao da pessoa. Cada gravacao guarda tudo; vale a ultima. `notas`: quesito, nota que a pessoa deu, maximo. */
export type Redacao = { redacao: string; proposta: number | null; guia: string; tema: string; texto: string; linhas: number | null; segundos: number; notas: [string, number | null, number | null][]; pronta: boolean; sim: boolean };
export type Guardada = Redacao & { em: string };
/** O banco recusa o registro com qualquer controle que nao seja \n. Em campo de uma linha, todos viram espaco. */
export const limparLinha = (s: string) => s.replace(/\p{Cc}/gu, " ");
export const limparTexto = (s: string) => s.replace(/\r\n/g, "\n").replace(/\t/g, " ").replace(/(?!\n)\p{Cc}/gu, "");
export const chaveQuesito = (c: string) => limparLinha(c.slice(0, 300));
/** O que vai para o banco. Serve tambem para rascunho antigo, gravado antes desta limpeza. */
export const limparRedacao = (r: Redacao): Redacao => ({
  ...r, tema: limparLinha(r.tema), texto: limparTexto(r.texto), notas: r.notas.map(([c, v, m]) => [limparLinha(c), v, m]),
  linhas: r.linhas !== null && r.linhas >= 1 && r.linhas <= 300 ? Math.round(r.linhas) : null, segundos: Math.min(360_000, Math.max(0, Math.round(r.segundos) || 0)),
});
/** Por que o banco recusaria, dito pelo nome do campo. Vazio quando cabe. */
export function problemaRedacao(r: Redacao): string {
  const n = (s: string) => [...s].length;
  if (n(r.tema) > 12_000) return "O tema passa de 12.000 caracteres. Encurte o tema.";
  if (n(r.texto) > 30_000) return "O texto passa de 30.000 caracteres. Encurte o texto.";
  if (n(r.guia) > 60) return "O guia da prova não é válido. Escolha outro em “Guia da prova”.";
  if (r.notas.length > 20) return "A avaliação aceita até 20 quesitos.";
  if (r.notas.some(([c, v, m]) => n(c) > 300 || [v, m].some((x) => x !== null && !(x >= 0 && x <= 1000)))) return "A avaliação tem um quesito com nota fora de 0 a 1000 ou nome longo demais.";
  // o mesmo teto do banco, em bytes do registro: letra acentuada vale 2, alguns sinais valem 3
  if (new TextEncoder().encode(JSON.stringify(r)).length > 80_000) return "O texto e o tema juntos passam do tamanho que pode ser guardado. Encurte um deles.";
  return "";
}

/** Rascunho local: uma chave por redacao. A chave sem id e a das versoes anteriores, e continua sendo lida. */
const LOCAL = "redacao-aberta";
type Gaveta = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">;
function ler(g: Gaveta, chave: string): Redacao | null {
  try { const x = JSON.parse(g.getItem(chave) ?? "null"); return x && typeof x.redacao === "string" && typeof x.tema === "string" && typeof x.texto === "string" && Array.isArray(x.notas) && x.texto.trim() ? x : null; } catch { return null; }
}
export function rascunhos(g: Gaveta): Redacao[] {
  const chaves = Array.from({ length: g.length }, (_, i) => g.key(i)!).filter((k) => k.startsWith(`${LOCAL}:`));
  // a antiga entra primeiro: havendo as duas, vale a chave nova
  return [...new Map([LOCAL, ...chaves].flatMap((k) => { const x = ler(g, k); return x ? [[x.redacao, x] as const] : []; })).values()];
}
export const guardarRascunho = (g: Gaveta, r: Redacao) => g.setItem(`${LOCAL}:${r.redacao}`, JSON.stringify(r));
export function largarRascunho(g: Gaveta, r: Redacao) {
  g.removeItem(`${LOCAL}:${r.redacao}`);
  if (ler(g, LOCAL)?.redacao === r.redacao) g.removeItem(LOCAL);
}

/** Letras que cabem em uma linha manuscrita comum. E uma aproximacao: a letra de cada um muda. */
export const POR_LINHA = 72;

export function linhasDe(texto: string): number {
  return texto.trim() ? texto.trimEnd().split("\n").reduce((s, p) => {
    let n = 1, c = 0; for (const w of p.split(/\s+/).filter(Boolean)) { if (c && c + 1 + w.length > POR_LINHA) { n++; c = 0; } c += (c ? 1 : 0) + w.length; } return s + (p.trim() ? n : 0);
  }, 0) : 0;
}
export const palavrasDe = (t: string) => t.match(/[\p{L}\p{N}]+(?:[-’'][\p{L}\p{N}]+)*/gu) ?? [];
export const paragrafosDe = (t: string) => t.split("\n").map((x) => x.trim()).filter(Boolean);
const COMUNS = new Set("que para com uma como mais mas por dos das nos nas são ser não seu sua seus suas pelo pela pelos pelas entre isso esse essa este esta quando também sobre ainda assim porque pois onde qual cada até foi tem ter há aos sem muito".split(" "));
const chata = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

/** O que da para conferir sem interpretar o texto. Nao e nota. */
export function conferir(texto: string, enunciado: string, max: number | null): string[] {
  const r: string[] = [], n = linhasDe(texto), ps = paragrafosDe(texto); if (!ps.length) return r;
  if (max && n > max) r.push(`O texto passa do limite: cerca de ${n} linhas para ${max}.`);
  const longo = ps.findIndex((p) => linhasDe(p) > 12); if (longo >= 0) r.push(`O parágrafo ${longo + 1} tem mais de 12 linhas. Veja se cabem dois.`);
  if (ps.length === 1 && n > 12) r.push("O texto está em um parágrafo só.");
  const conta = new Map<string, number>(); for (const w of palavrasDe(texto.toLowerCase())) if (w.length > 4 && !COMUNS.has(w)) conta.set(w, (conta.get(w) ?? 0) + 1);
  const rep = [...conta].filter(([, k]) => k >= 6).sort((a, b) => b[1] - a[1]).slice(0, 3); if (rep.length) r.push(`Palavras muito repetidas: ${rep.map(([w, k]) => `${w} (${k} vezes)`).join(", ")}.`);
  // oito palavras seguidas iguais as do enunciado
  const e = ` ${palavrasDe(chata(enunciado)).join(" ")} `, p = palavrasDe(chata(texto)); for (let i = 0; i + 8 <= p.length; i++) if (e.includes(` ${p.slice(i, i + 8).join(" ")} `)) { r.push(`Há trecho igual ao do enunciado: “${palavrasDe(texto).slice(i, i + 8).join(" ")}…”. Linha copiada costuma ser descontada.`); break; }
  return r;
}

const ultimos = <T,>(l: T[], chave: (x: T) => string) => [...new Map(l.map((x) => [chave(x), x])).values()];
/** Redacoes que valem, da mais nova para a mais antiga. */
export const redacoes = (gerais: Geral[]): Guardada[] => ultimos(gerais.flatMap((g) => (g.tipo === "redacao" ? [{ ...g.corpo, em: g.criadoEm }] : [])), (x) => x.redacao).filter((x) => x.sim).sort((a, b) => b.em.localeCompare(a.em));
/** Topicos marcados como estudados, por materia. */
export function estudados(gerais: Geral[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>(); for (const g of gerais) if (g.tipo === "topico") { const s = m.get(g.corpo.materia) ?? new Set<string>(); if (g.corpo.sim) s.add(g.corpo.topico); else s.delete(g.corpo.topico); m.set(g.corpo.materia, s); } return m;
}
/** Regra do Cebraspe: conteudo menos k vezes erros por linha escrita. Nunca abaixo de zero. */
export const notaCebraspe = (conteudo: number, erros: number, linhas: number, k: number) => (linhas > 0 ? Math.max(0, conteudo - (k * erros) / linhas) : 0);

/** Texto partido nos trechos anotados, na ordem em que aparecem. `n` e a posicao da anotacao. */
export function marcar(texto: string, anotacoes: { trecho: string }[]): { t: string; n: number | null }[] {
  const onde = anotacoes.map((a, n) => ({ n, de: texto.indexOf(a.trecho), k: a.trecho.length })).filter((x) => x.de >= 0).sort((a, b) => a.de - b.de), r: { t: string; n: number | null }[] = []; let i = 0;
  for (const x of onde) { if (x.de < i) continue; if (x.de > i) r.push({ t: texto.slice(i, x.de), n: null }); r.push({ t: texto.slice(x.de, x.de + x.k), n: x.n }); i = x.de + x.k; }
  if (i < texto.length) r.push({ t: texto.slice(i), n: null }); return r;
}
/** Artigo pelo numero ("art 5", "5º", "37") ou por palavras. Devolve as posicoes. */
export function acharArtigos(artigos: [string, string][], busca: string): number[] {
  const b = chata(busca).trim(); if (!b) return artigos.map((_, i) => i);
  const num = b.match(/^(?:art(?:igo)?s?\.?\s*)?(\d[\d.]*)(?:\s*[ºo°])?(?:\s*-?\s*([a-z]{1,2}))?$/);
  if (num) { const q = num[1].replace(/\./g, "") + (num[2] ? `-${num[2]}` : ""); const l = artigos.flatMap(([, x], i) => { const m = chata(x).match(/^\s*art\.?\s*(\d[\d.]*)\s*[ºo°]?\.?(?:\s*-\s*([a-z]{1,2})\b)?/); if (!m) return []; const n = m[1].replace(/\./g, ""); return n + (m[2] ? `-${m[2]}` : "") === q || (!num[2] && n === q) ? [i] : []; }); if (l.length) return l; }
  const w = b.split(/[^a-z0-9]+/).filter(Boolean); return artigos.flatMap(([t, x], i) => { const y = chata(`${t} ${x}`); return w.every((k) => y.includes(k)) ? [i] : []; });
}

/** Grava um de cada vez, na ordem pedida. So conta como salvo o que a gravacao confirmou.
 *  `pendente`: o inicial e um rascunho que o banco ainda nao tem. */
export function salvador<T extends { texto: string; sim: boolean }>(inicial: T, gravar: (x: T) => Promise<void>, pendente = false) {
  let salvo = inicial, falhou = pendente, nunca = pendente, fila: Promise<unknown> = Promise.resolve();
  return {
    salvo: () => salvo,
    /** se o salvamento automatico ainda tem o que fazer */
    devendo: (x: T) => falhou || x.texto !== salvo.texto,
    /** falso quando nao havia o que gravar; rejeita quando a gravacao falha */
    guardar(x: T): Promise<boolean> {
      const p = fila.then(async () => {
        if (!nunca && JSON.stringify(x) === JSON.stringify(salvo)) { falhou = false; return false; }
        if (x.sim && !x.texto.trim()) return false;
        // retirada que falhou nao se repete sozinha: a pessoa e avisada e decide
        try { await gravar(x); } catch (f) { if (x.sim) falhou = true; throw f; }
        salvo = x; falhou = false; nunca = false; return true;
      });
      fila = p.catch(() => {}); return p;
    },
  };
}

/** Soma da propria pessoa. So ha total quando todos os criterios tem nota. */
export function estimativa(criterios: string[], notas: Redacao["notas"]): { feitas: number; total: number | null } {
  const l = criterios.flatMap((c) => { const v = notas.find((x) => x[0] === chaveQuesito(c))?.[1]; return v == null ? [] : [v]; });
  return { feitas: l.length, total: l.length === criterios.length ? l.reduce((s, v) => s + v, 0) : null };
}

/** Uma versao por vez que a pessoa terminou o texto, da primeira para a ultima. Terminar sem mudar o texto so atualiza a avaliacao. */
export function versoes(gerais: Geral[], redacao: string): Guardada[] {
  const l: Guardada[] = [];
  for (const g of [...gerais].sort((a, b) => a.seq - b.seq)) {
    if (g.tipo !== "redacao" || g.corpo.redacao !== redacao || !g.corpo.pronta || !g.corpo.sim || !g.corpo.texto.trim()) continue;
    const c = g.corpo, u = l.at(-1);
    if (u?.texto === c.texto) l[l.length - 1] = c.notas.length ? { ...c, em: u.em } : u; else l.push({ ...c, em: g.criadoEm });
  }
  return l;
}

export type Parte = { m: "=" | "-" | "+"; t: string };
export type Trecho = { tipo: "igual" | "saiu" | "entrou" | "mudou"; partes: Parte[] };
/** Maior tabela (palavras de um lado vezes as do outro) que se compara palavra por palavra. */
const LIMITE = 4_000_000;

/** Sequencia comum mais longa. `null` quando os dois lados sao grandes demais. */
function alinhar(a: string[], b: string[]): Parte[] | null {
  let i = 0, fa = a.length, fb = b.length; while (i < fa && i < fb && a[i] === b[i]) i++; while (fa > i && fb > i && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
  const x = a.slice(i, fa), y = b.slice(i, fb), n = x.length, m = y.length, w = m + 1; if (n * m > LIMITE) return null;
  const t = new Uint32Array((n + 1) * w); for (let p = n - 1; p >= 0; p--) for (let q = m - 1; q >= 0; q--) t[p * w + q] = x[p] === y[q] ? t[(p + 1) * w + q + 1] + 1 : Math.max(t[(p + 1) * w + q], t[p * w + q + 1]);
  const r: Parte[] = a.slice(0, i).map((v) => ({ m: "=", t: v })); let p = 0, q = 0, saem: Parte[] = [], entram: Parte[] = [];
  const soltar = () => { for (const v of saem) r.push(v); for (const v of entram) r.push(v); saem = []; entram = []; };
  while (p < n || q < m) {
    if (p < n && q < m && x[p] === y[q]) { soltar(); r.push({ m: "=", t: x[p] }); p++; q++; }
    else if (q >= m || (p < n && t[(p + 1) * w + q] >= t[p * w + q + 1])) saem.push({ m: "-", t: x[p++] });
    else entram.push({ m: "+", t: y[q++] });
  }
  soltar(); for (const v of a.slice(fa)) r.push({ m: "=", t: v }); return r;
}
const juntar = (l: Parte[]) => l.reduce<Parte[]>((r, x) => { const u = r.at(-1); if (u?.m === x.m) u.t += ` ${x.t}`; else r.push({ ...x }); return r; }, []);

/** O quanto dois paragrafos tem de palavras em comum, de 0 a 1. */
function parecidos(a: string[], b: string[]): number {
  const k = new Map<string, number>(); for (const w of a) k.set(w, (k.get(w) ?? 0) + 1);
  let c = 0; for (const w of b) { const n = k.get(w); if (n) { c++; k.set(w, n - 1); } } return (2 * c) / (a.length + b.length);
}

/** Paragrafo a paragrafo: o que saiu e o que entrou, por palavra. `grosso` quando algum trecho foi grande demais para isso. */
export function comparar(antes: string, depois: string): { paragrafos: Trecho[]; grosso: boolean } {
  const palavras = (t: string) => paragrafosDe(t).map((p) => p.split(/\s+/)), a = palavras(antes), b = palavras(depois), n = a.length, m = b.length;
  // com paragrafos demais, so se emparelham os identicos
  const nota = n * m > 40_000 ? (i: number, j: number) => (a[i].join(" ") === b[j].join(" ") ? 1 : 0) : (i: number, j: number) => parecidos(a[i], b[j]);
  const s = a.map((_, i) => b.map((_, j) => nota(i, j))), t = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  const par = (i: number, j: number) => (s[i][j] >= 0.35 ? t[i + 1][j + 1] + s[i][j] : -1);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) t[i][j] = Math.max(t[i + 1][j], t[i][j + 1], par(i, j));
  const paragrafos: Trecho[] = []; let i = 0, j = 0, grosso = false;
  const so = (tipo: "saiu" | "entrou", p: string[]) => paragrafos.push({ tipo, partes: [{ m: tipo === "saiu" ? "-" : "+", t: p.join(" ") }] });
  while (i < n || j < m) {
    if (i < n && j < m && t[i][j] === par(i, j)) {
      let l = alinhar(a[i], b[j]); if (!l) { grosso = true; l = [{ m: "-", t: a[i].join(" ") }, { m: "+", t: b[j].join(" ") }]; }
      paragrafos.push({ tipo: l.every((x) => x.m === "=") ? "igual" : "mudou", partes: juntar(l) }); i++; j++;
    } else if (j >= m || (i < n && t[i][j] === t[i + 1][j])) so("saiu", a[i++]); else so("entrou", b[j++]);
  }
  return { paragrafos, grosso };
}
