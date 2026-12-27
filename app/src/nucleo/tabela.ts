import { respostas } from "./estado.ts";
import { situacoes, type Estado, type Vez } from "./lista.ts";
import { igual, materiaDe } from "./materias.ts";
import type { Caderno, Evento, Faixa, Indice, Lida } from "./tipos.ts";

/** Uma prova do acervo: identificador, nome, banca, orgao, ano, colecao, quantidade, letras e primeira questao. */
export type ProvaAcervo = [uid: string, nome: string, banca: number, orgao: number, ano: number | null, colecao: number, quantidade: number, alternativas: "ABCDE" | "ABCD" | "CE", primeira: number];
/** Em `p`, `n` e `m`, a posicao i e a questao i + 1 do acervo: prova, numero nela e materia. */
export type Acervo = { colecoes: string[]; materias: string[]; bancas: string[]; orgaos: string[]; provas: ProvaAcervo[]; p: number[]; n: number[]; m: number[]; /** questoes de certo ou errado dentro de provas de multipla escolha */ x?: number[] };
/** `ks`: para cada caderno feito do acervo, o numero no caderno e a questao do acervo. */
export type Base = { acervo: Acervo | null; proprias: Indice[]; ks: Map<string, [number, number][]> };
export type Campo = "colecao" | "materia" | "assunto" | "banca" | "orgao" | "ano" | "prova" | "formato";
export const CAMPOS: Campo[] = ["colecao", "materia", "assunto", "banca", "orgao", "ano", "prova", "formato"];
export type Ordem = "" | "recentes" | "antigas" | "acaso";
const ESTADOS = ["novas", "certas", "erradas", "primeira", "favoritas", "teimosas", "convicta", "chute", "anotadas", "escondidas"] as const;
/** Situacoes em que a questao volta sem mostrar a resposta, para tentar de novo. */
export const REFAZ = new Set<string>(["erradas", "primeira", "teimosas", "convicta", "chute"]);
export type Filtros = Record<Campo, string[]> & { estado: "" | (typeof ESTADOS)[number]; resolucao: boolean; busca: string; ordem: Ordem; semente: number };
export const SEM_FILTRO: Filtros = { colecao: [], materia: [], assunto: [], banca: [], orgao: [], ano: [], prova: [], formato: [], estado: "", resolucao: false, busca: "", ordem: "", semente: 1 };
export const semFiltro = (f: Filtros) => CAMPOS.every((c) => !f[c].length) && !f.estado && !f.resolucao && !f.busca.trim();
export const POR_PAGINA = 10, MINHAS = "Minhas provas", CE = "Certo ou errado", ME = "Múltipla escolha";
export type Ref = { c: string; q: number };
type Coluna = { v: Int32Array; nomes: string[]; codigo: Map<string, number> };
export type Tabela = { base: Base; total: number; donos: Indice[]; repetidas: number; col: Record<Campo, Coluna>; lugar: Map<string, number>; uids: Map<number, string[]>; provaDe: Map<string, number>; /** linhas do acervo que tambem estao em provas da pessoa, com os nomes delas */ minhas: Map<number, Set<number>> };

/** Junta as questoes da pessoa (primeiro) e as do acervo em colunas de numeros: 200 mil linhas filtram em poucos milissegundos. */
export function tabela(base: Base, nomes: Map<string, string>, certoErrado: Set<string> = new Set(), materias: Map<string, Faixa[]> = new Map()): Tabela {
  const a = base.acervo, donos: Indice[] = [], lugar = new Map<string, number>(), porH = new Map<string, number>(), noAcervo: [string, number][] = [], minhas = new Map<number, Set<number>>(); let repetidas = 0;
  for (const i of base.proprias) {
    const r = `${i.c} ${i.q}`; if (a && i.k && i.k <= a.p.length) { noAcervo.push([r, i.k]); repetidas++; continue; }
    const j = i.h ? porH.get(i.h) : undefined; if (j !== undefined) { lugar.set(r, j); repetidas++; continue; }
    if (i.h) porH.set(i.h, donos.length); lugar.set(r, donos.length); donos.push(i);
  }
  const P = donos.length, total = P + (a?.p.length ?? 0); for (const [r, k] of noAcervo) lugar.set(r, P + k - 1);
  const nova = (): Coluna => ({ v: new Int32Array(total).fill(-1), nomes: [], codigo: new Map() }), col = Object.fromEntries(CAMPOS.map((c) => [c, nova()])) as Record<Campo, Coluna>;
  const por = (c: Coluna, nome: string | null) => { if (!nome) return -1; const k = igual(nome); let x = c.codigo.get(k); if (x === undefined) { c.codigo.set(k, (x = c.nomes.length)); c.nomes.push(nome); } return x; };
  donos.forEach((i, l) => { const x: Record<Campo, string | null> = { colecao: MINHAS, materia: materiaDe(materias.get(i.c) ?? [], i.q) ?? i.m, assunto: i.a, banca: i.b, orgao: i.o, ano: i.ano === null ? null : String(i.ano), prova: nomes.get(i.c) ?? i.p, formato: i.ce ?? certoErrado.has(i.c) ? CE : ME }; for (const c of CAMPOS) col[c].v[l] = por(col[c], x[c]); });
  const uids = new Map<number, string[]>(), provaDe = new Map<string, number>();
  if (a) {
    const m = a.materias.map((x) => por(col.materia, x)), ps = a.provas.map((p, i) => { provaDe.set(p[0], i); const nome = por(col.prova, p[1]); uids.set(nome, [...(uids.get(nome) ?? []), p[0]]); return [por(col.colecao, a.colecoes[p[5]]), por(col.banca, a.bancas[p[2]] ?? null), por(col.orgao, a.orgaos[p[3]] ?? null), por(col.ano, p[4] === null ? null : String(p[4])), nome, por(col.formato, p[7] === "CE" ? CE : ME)]; });
    for (let i = 0; i < a.p.length; i++) { const l = P + i, p = ps[a.p[i]]; col.materia.v[l] = a.m[i] < 0 ? -1 : m[a.m[i]]; col.colecao.v[l] = p[0]; col.banca.v[l] = p[1]; col.orgao.v[l] = p[2]; col.ano.v[l] = p[3]; col.prova.v[l] = p[4]; col.formato.v[l] = p[5]; }
    const ce = a.x?.length ? por(col.formato, CE) : -1; for (const k of a.x ?? []) if (k <= a.p.length) col.formato.v[P + k - 1] = ce;
  }
  if (noAcervo.length) { por(col.colecao, MINHAS); for (const [r, k] of noAcervo) { const l = P + k - 1, n = por(col.prova, nomes.get(r.slice(0, r.lastIndexOf(" "))) ?? null); if (!minhas.has(l)) minhas.set(l, new Set()); if (n >= 0) minhas.get(l)!.add(n); } }
  return { base, total, donos, repetidas, col, lugar, uids, provaDe, minhas };
}
/** Linha da tabela de uma questao do acervo; -1 quando ela foi anulada e nao entra na lista. */
export const linhaDe = (t: Tabela, k: number) => (k <= t.total - t.donos.length ? t.donos.length + k - 1 : -1);
/** Onde a questao esta por padrao: na prova da pessoa ou na prova mais nova do acervo. */
export function padrao(t: Tabela, linha: number): Ref {
  const P = t.donos.length; if (linha < P) return { c: t.donos[linha].c, q: t.donos[linha].q };
  const a = t.base.acervo!; return { c: a.provas[a.p[linha - P]][0], q: a.n[linha - P] };
}
/** Caderno de uma prova do acervo que ainda nao foi comecada: existe so na tela, ate a primeira resposta. */
export function virtual(t: Tabela, uid: string): Lida | null {
  const i = t.provaDe.get(uid), p = i === undefined ? undefined : t.base.acervo!.provas[i]; if (!p) return null;
  const caderno: Caderno = { id: uid, sha: "", config: { nome: p[1], primeira: p[8], quantidade: p[6], alternativas: p[7], descontoErro: p[7] === "CE" ? 1 : 0, anuladaPontua: true }, criadoEm: "", respondidas: 0, concluido: false, temPdf: true, pagina: 1, questao: p[8] };
  const eventos: Evento[] = [{ seq: 1, id: "", criadoEm: "", tipo: "modo", corpo: { modo: "aprendizagem", minutos: null, vista: false } }, { seq: 2, id: "", criadoEm: "", tipo: "chave", corpo: { total: p[6], itens: [] } }];
  return { caderno, eventos };
}
/** A mesma questao em dois cadernos tem a mesma marca: assim, a primeira vez so conta uma vez. */
export function iguaisDe(base: Base): Map<string, Map<number, string>> {
  const m = new Map<string, Map<number, string>>(); for (const i of base.proprias) if (i.h || i.k) m.set(i.c, (m.get(i.c) ?? new Map()).set(i.q, i.k ? `k${i.k}` : i.h!));
  for (const [c, l] of base.ks) m.set(c, new Map(l.map(([q, k]) => [q, `k${k}`]))); return m;
}
/** Prova que a pessoa abriu, montou ou trouxe. As do acervo que so receberam respostas pela lista ficam de fora. */
export function propria(p: Lida, base: Base): boolean {
  if (!base.acervo?.provas.some((x) => x[0] === p.caderno.id)) return true;
  const m = p.eventos.filter((e) => e.tipo === "modo"); return p.caderno.concluido || m.length > 1 || m.some((e) => e.tipo === "modo" && e.corpo.modo !== "aprendizagem");
}

export type Onde = Ref & { vez: Vez; certas1: number; total1: number; certasR: number; totalR: number; quando: string; /** certeza dita na primeira vez */ conf: number | null; anotada: boolean };
export type Quadro = { estado: Uint8Array; onde: Map<number, Onde>; reservadas: number };
const CODIGO: Record<Estado, number> = { nova: 0, guardada: 1, certa: 2, errada: 3, anulada: 4, reservada: 5 };
/** Como esta cada questao. Vale o caderno em que ela foi respondida; em simulado aberto, some de todas as copias. */
export function situar(t: Tabela, provas: Lida[]): Quadro {
  const estado = new Uint8Array(t.total), onde = new Map<number, Onde>(), proprias = new Map<string, number[]>(); const jaVira = new Map<number, string>(); let reservadas = 0; for (const i of t.base.proprias) proprias.set(i.c, [...(proprias.get(i.c) ?? []), i.q]);
  for (const p of provas) {
    const c = p.caderno.id, ks = t.base.ks.get(c), mexida = p.eventos.some((e) => ["resposta", "conferida", "revisao", "conclusao"].includes(e.tipo)); const s = situacoes(p), ditas = respostas(p.eventos), notas = new Map<number, boolean>(); for (const e of p.eventos) if (e.tipo === "relato") notas.set(e.corpo.questao, !!(e.corpo.texto || e.corpo.causa)); if (!mexida && s(p.caderno.config.primeira).estado !== "reservada") continue;
    const linhas: [number, number][] = ks ? ks.map(([q, k]) => [q, linhaDe(t, k)]) : (proprias.get(c) ?? []).map((q) => [q, t.lugar.get(`${c} ${q}`) ?? -1]);
    for (const [q, l] of linhas) {
      if (l < 0) continue; const vez = s(q); if (vez.estado === "reservada") { if (estado[l] !== 5) { estado[l] = 5; reservadas++; } continue; }
      const n = { certas1: vez.primeira === true ? 1 : 0, total1: vez.primeira === null ? 0 : 1, certasR: vez.certasR, totalR: vez.totalR, quando: vez.quando, conf: ditas.get(q)?.confianca ?? null, anotada: !!notas.get(q) }, a = onde.get(l);
      // a primeira vez e a de data mais antiga, seja de que prova for; as outras viram repetidas
      if (a) { a.anotada ||= n.anotada; a.certasR += n.certasR; a.totalR += n.totalR; if (n.total1 && a.total1) { const antes = n.quando <= a.quando; /* no empate vale a ordem do banco: a mais antiga vem por ultimo */ a.certasR += antes ? a.certas1 : n.certas1; a.totalR++; if (antes) { a.certas1 = n.certas1; a.quando = n.quando; a.conf = n.conf; } } else if (n.total1) { a.certas1 = n.certas1; a.total1 = 1; a.quando = n.quando; a.conf = n.conf; } }
      const vale = (x: Vez) => (x.estado === "nova" ? 0 : x.conferida ? 2 : 1); // o estado mostrado e o da tentativa mais nova
      if (!a || vale(vez) > vale(a.vez) || (vale(vez) === vale(a.vez) && vez.ultima > a.vez.ultima)) onde.set(l, { ...(a ?? n), c, q, vez }); if (estado[l] !== 5) estado[l] = CODIGO[onde.get(l)!.vez.estado];
      if (vez.conferida && vez.gabarito !== null && vez.primeira === null) { const antes = jaVira.get(l); if (antes === undefined || vez.quando < antes) jaVira.set(l, vez.quando); }
    }
  }
  // prova que a pessoa ja tinha visto: quem vem depois dela nao e primeira vez, como no Desempenho
  for (const [l, em] of jaVira) { const a = onde.get(l); if (a?.total1 && em <= a.quando) { a.certasR += a.certas1; a.totalR++; a.certas1 = a.total1 = 0; } }
  return { estado, onde, reservadas };
}
export type Extra = { achadas?: Uint8Array | null; favoritas?: Set<number>; ocultas?: Set<string>; /** questoes que a pessoa escondeu */ escondidas?: Set<number>; naProva?: Set<number> | null; /** linhas com resolucao comentada */ comentadas?: Set<number> };
export type Resumo = { resolvidas: number; certas1: number; total1: number; certasR: number; totalR: number };
export type Resultado = { linhas: number[]; contagem: Record<Campo, Int32Array>; resumo: Resumo };
/** Acertos das questoes da lista. A primeira vez e as repetidas ficam sempre separadas. */
export function resumir(s: Quadro, linhas: number[]): Resumo {
  const r: Resumo = { resolvidas: 0, certas1: 0, total1: 0, certasR: 0, totalR: 0 }; if (!s.onde.size) return r;
  for (const l of linhas) { const o = s.estado[l] === 5 ? undefined : s.onde.get(l); if (o) { if (o.vez.vezes) r.resolvidas++; r.certas1 += o.certas1; r.total1 += o.total1; r.certasR += o.certasR; r.totalR += o.totalR; } } return r;
}
/** Linhas das questoes guardadas por prova e numero, como as favoritas. O que nao existe mais fica de fora. */
export function achar(t: Tabela, refs: Ref[]): number[] {
  const saida: number[] = [], falta = new Map<string, Set<number>>();
  for (const { c, q } of refs) { const l = t.lugar.get(`${c} ${q}`) ?? (() => { const k = t.base.ks.get(c)?.find(([n]) => n === q)?.[1]; return k ? linhaDe(t, k) : undefined; })(); if (l !== undefined) { if (l >= 0) saida.push(l); } else falta.set(c, (falta.get(c) ?? new Set()).add(q)); }
  const a = t.base.acervo; if (a && falta.size) { const p = new Map([...falta].flatMap(([c, n]) => { const i = t.provaDe.get(c); return i === undefined ? [] : [[i, n] as const]; })); if (p.size) for (let i = 0; i < a.p.length; i++) if (p.get(a.p[i])?.has(a.n[i])) saida.push(t.donos.length + i); }
  return saida;
}
const SO_HISTORICO: Record<string, (o: Onde) => boolean> = {
  primeira: (o) => !!o.total1 && !o.certas1, teimosas: (o) => (o.total1 - o.certas1) + (o.totalR - o.certasR) > 1, anotadas: (o) => o.anotada,
  convicta: (o) => !!o.total1 && !o.certas1 && o.conf === 3, chute: (o) => !!o.certas1 && (o.conf === 1 || o.conf === 2),
};
/** Uma passada so: separa as linhas e conta o que sobraria em cada opcao de cada filtro. */
export function filtrar(t: Tabela, s: Quadro, f: Filtros, x: Extra = {}): Resultado {
  const cs = CAMPOS.map((c) => { const { v, nomes, codigo } = t.col[c]; let ok: Uint8Array | null = null; if (f[c].length) { ok = new Uint8Array(nomes.length); for (const n of f[c]) { const k = codigo.get(igual(n)); if (k !== undefined) ok[k] = 1; } } return { v, ok, conta: new Int32Array(nomes.length) }; }), PROVA = CAMPOS.indexOf("prova"), COL = CAMPOS.indexOf("colecao"), minha = t.col.colecao.codigo.get(igual(MINHAS)) ?? -1;
  const fora = new Uint8Array(t.col.colecao.nomes.length); t.col.colecao.nomes.forEach((n, i) => { if (x.ocultas?.has(n) && !f.colecao.some((y) => igual(y) === igual(n))) fora[i] = 1; });
  const quer = ({ novas: 0, certas: 2, erradas: 3 } as Record<string, number>)[f.estado] ?? null, historico = SO_HISTORICO[f.estado], linhas: number[] = [];
  for (let l = 0; l < t.total; l++) {
    const e = s.estado[l]; if (e === 5 || (quer !== null && e !== quer) || (x.achadas && !x.achadas[l]) || (f.resolucao && !x.comentadas?.has(l)) || (f.estado === "favoritas" && !x.favoritas?.has(l)) || !!x.escondidas?.has(l) !== (f.estado === "escondidas")) continue;
    if (historico) { const o = s.onde.get(l); if (!o || !historico(o)) continue; }
    const eu = t.minhas.size ? t.minhas.get(l) : undefined; let falhou = -1, n = 0; for (let c = 0; c < cs.length && n < 2; c++) { const { ok, v } = cs[c]; if (ok && !(c === PROVA && x.naProva ? x.naProva.has(l) : v[l] >= 0 && ok[v[l]]) && !(eu && (c === COL ? ok[minha] : c === PROVA && [...eu].some((y) => ok[y])))) { n++; falhou = c; } }
    if (n > 1) continue; if (!eu && fora[cs[COL].v[l]]) { if (n === 0) cs[COL].conta[cs[COL].v[l]]++; continue; }
    if (eu && (n === 0 || falhou === COL)) cs[COL].conta[minha]++; if (eu && (n === 0 || falhou === PROVA)) for (const y of eu) if (y !== cs[PROVA].v[l]) cs[PROVA].conta[y]++;
    if (n === 1) { const { v, conta } = cs[falhou]; if (v[l] >= 0) conta[v[l]]++; continue; }
    for (const { v, conta } of cs) if (v[l] >= 0) conta[v[l]]++; linhas.push(l);
  }
  return { linhas, contagem: Object.fromEntries(CAMPOS.map((c, i) => [c, cs[i].conta])) as Record<Campo, Int32Array>, resumo: resumir(s, linhas) };
}
/** O que da para escolher em um filtro, com a quantidade. O que ja esta marcado continua na lista, mesmo com zero. */
export function opcoes(t: Tabela, r: Resultado, f: Filtros, c: Campo): [string, number][] {
  const l: [string, number][] = [], m = new Set(f[c].map(igual)); t.col[c].nomes.forEach((n, i) => { const q = r.contagem[c][i]; if (q || m.has(igual(n))) l.push([n, q]); });
  return l.sort((a, b) => (c === "ano" ? b[0].localeCompare(a[0]) : c === "colecao" ? b[1] - a[1] : a[0].localeCompare(b[0], "pt-BR", { numeric: true })));
}
/** Le filtros guardados em outra versao sem quebrar a tela. */
export function lerFiltros(v: unknown): Filtros {
  const x = (v ?? {}) as Partial<Record<string, unknown>>, f: Filtros = { ...SEM_FILTRO }; for (const c of CAMPOS) if (Array.isArray(x[c])) f[c] = (x[c] as unknown[]).filter((y): y is string => typeof y === "string").slice(0, 60);
  if ((ESTADOS as readonly string[]).includes(String(x.estado))) f.estado = x.estado as Filtros["estado"]; f.resolucao = x.resolucao === true; if (typeof x.busca === "string") f.busca = x.busca.slice(0, 200); if (["recentes", "antigas", "acaso"].includes(String(x.ordem))) f.ordem = x.ordem as Ordem; if (Number.isInteger(x.semente)) f.semente = x.semente as number; return f;
}
/** Sorteia sem repetir. `acaso` devolve um numero de 0 a 1. */
export function sortear<T>(l: T[], n: number, acaso: () => number = Math.random): T[] { const a = [...l]; for (let i = 0; i < Math.min(n, a.length); i++) { const j = i + Math.floor(acaso() * (a.length - i)); [a[i], a[j]] = [a[j], a[i]]; } return a.slice(0, n); }
const semear = (n: number) => () => { n = (n + 0x6d2b79f5) | 0; let t = Math.imul(n ^ (n >>> 15), 1 | n); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/** Ordem da lista. A mesma semente embaralha sempre igual, para nada se repetir ao trocar de pagina. Sem ano, vai para o fim. */
export function ordenar(t: Tabela, linhas: number[], f: Pick<Filtros, "ordem" | "semente">): number[] {
  if (!f.ordem) return linhas; if (f.ordem === "acaso") return sortear(linhas, linhas.length, semear(f.semente));
  const { v, nomes } = t.col.ano, anos = nomes.map(Number), grupos = new Map<number, number[]>(); for (const l of linhas) { const a = v[l] < 0 ? 0 : anos[v[l]] || 0; let g = grupos.get(a); if (!g) grupos.set(a, (g = [])); g.push(l); }
  return [...grupos].sort(([a], [b]) => (!a ? 1 : !b ? -1 : f.ordem === "recentes" ? b - a : a - b)).flatMap(([, g]) => g);
}
/** Quantas sortear de cada grupo para somar `n`, o mais igual possivel, sem passar do que existe. */
export function dividir(n: number, tem: number[]): number[] {
  const d = tem.map(() => 0); let falta = Math.min(n, tem.reduce((a, b) => a + b, 0)); while (falta > 0) for (let i = 0; i < tem.length && falta > 0; i++) if (d[i] < tem[i]) { d[i]++; falta--; } return d;
}
export type Grupo = { nome: string; certas: number; total: number; repetidasCertas: number; repetidas: number };
/** Acertos por banca, tipo de prova ou outro filtro. A primeira vez e as repetidas ficam separadas. */
export function porCampo(t: Tabela, s: Quadro, c: Campo): Grupo[] {
  const m = new Map<number, Grupo>(), { v, nomes } = t.col[c]; for (const [l, o] of s.onde) { if (v[l] < 0 || s.estado[l] === 5 || !(o.total1 + o.totalR)) continue; let g = m.get(v[l]); if (!g) m.set(v[l], (g = { nome: nomes[v[l]], certas: 0, total: 0, repetidasCertas: 0, repetidas: 0 })); g.certas += o.certas1; g.total += o.total1; g.repetidasCertas += o.certasR; g.repetidas += o.totalR; }
  return [...m.values()].sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome, "pt-BR"));
}
