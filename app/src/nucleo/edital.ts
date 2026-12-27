/** Edital verticalizado: eventos so de acrescimo, o ultimo vale. */
import { limparLinha } from "./escrita.ts";
export type TopicoEdital = { id: string; nome: string };
export type MateriaEdital = { nome: string; peso: number | null; topicos: TopicoEdital[] };
export type EditalDados = { id: string; nome: string; banca: string; prova: string | null; arquivado: boolean; materias: MateriaEdital[] };
export type Etapa = "teoria" | "questoes" | "revisao";
export type Marca = { edital: string; topico: string; etapa: Etapa; feito: boolean };
export const ETAPAS: Etapa[] = ["teoria", "questoes", "revisao"];
export const LIMITES = { nome: 120, banca: 80, materias: 40, topicos: 200, topico: 300, peso: 1000 };

export const chaveMarca = (edital: string, topico: string, etapa: Etapa) => `${edital}\n${topico}\n${etapa}`;
export function lerEditais(gerais: readonly { seq: number; tipo: string; corpo: unknown }[]): { editais: EditalDados[]; marcas: Set<string> } {
  const editais = new Map<string, EditalDados>(), marcas = new Set<string>();
  for (const g of [...gerais].sort((a, b) => a.seq - b.seq)) {
    if (g.tipo === "edital") { const e = g.corpo as EditalDados; editais.set(e.id, e); }
    else if (g.tipo === "edital_marca") { const m = g.corpo as Marca, k = chaveMarca(m.edital, m.topico, m.etapa); if (m.feito) marcas.add(k); else marcas.delete(k); }
  }
  return { editais: [...editais.values()], marcas };
}

export type Contagem = { total: number } & Record<Etapa, number>;
export function contar(edital: string, topicos: TopicoEdital[], marcas: Set<string>): Contagem {
  const n = (e: Etapa) => topicos.filter((t) => marcas.has(chaveMarca(edital, t.id, e))).length;
  return { total: topicos.length, teoria: n("teoria"), questoes: n("questoes"), revisao: n("revisao") };
}
const temPesos = (e: EditalDados) => e.materias.length > 0 && e.materias.every((m) => m.peso !== null && m.peso > 0);
/** Contagem de topicos e fracao (0 a 1) por etapa; a fracao so pondera quando todas as materias tem peso. */
export function cobertura(e: EditalDados, marcas: Set<string>) {
  const materias = e.materias.map((m) => contar(e.id, m.topicos, marcas)), ponderada = temPesos(e);
  const soma = (f: (c: Contagem, i: number) => number) => materias.reduce((s, c, i) => s + f(c, i), 0);
  const geral: Contagem = { total: soma((c) => c.total), teoria: soma((c) => c.teoria), questoes: soma((c) => c.questoes), revisao: soma((c) => c.revisao) };
  const fracao = Object.fromEntries(ETAPAS.map((et) => [et, ponderada ? soma((c, i) => (c.total ? (e.materias[i].peso! * c[et]) / c.total : 0)) / soma((_, i) => e.materias[i].peso!) : geral.total ? geral[et] / geral.total : 0])) as Record<Etapa, number>;
  return { materias, geral, fracao, ponderada };
}

export type Proximo = { materia: string; topico: TopicoEdital; motivo: string };
/** Ate `n` topicos sem teoria: um por materia, na ordem de peso x parte que falta; depois repete a volta. */
export function proximos(e: EditalDados, marcas: Set<string>, n = 3): Proximo[] {
  const ponderada = temPesos(e);
  const filas = e.materias.map((m) => {
    const falta = m.topicos.filter((t) => !marcas.has(chaveMarca(e.id, t.id, "teoria"))), total = m.topicos.length, pct = total ? Math.round((100 * (total - falta.length)) / total) : 0;
    return { m, falta, nota: (ponderada ? m.peso! : 1) * (total ? falta.length / total : 0), peso: ponderada ? m.peso! : 0, motivo: `${ponderada ? `peso ${String(m.peso).replace(".", ",")} e ` : ""}${pct}% da matéria com teoria` };
  }).filter((f) => f.falta.length).sort((a, b) => b.nota - a.nota || b.peso - a.peso);
  const r: Proximo[] = [];
  for (let volta = 0; r.length < n && filas.some((f) => f.falta.length > volta); volta++) for (const f of filas) if (r.length < n && f.falta[volta]) r.push({ materia: f.m.nome, topico: f.falta[volta], motivo: f.motivo });
  return r;
}

/** Dias de calendario ate a prova (negativo depois dela). */
export function diasAte(prova: string, agora = new Date()): number {
  const [a, m, d] = prova.split("-").map(Number);
  return Math.round((Date.UTC(a, m - 1, d) - Date.UTC(agora.getFullYear(), agora.getMonth(), agora.getDate())) / 86400000);
}

export const normal = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").replace(/[\s.;,:]+$/, "").trim();
// numero de item: "1.", "2)", "1.1" ou "1" solto (estilo Cebraspe). Ate 2 digitos por nivel: nao pega "8.112" nem ano.
const MARCADOR = /(?<=^|\s)(\d{1,2}(?:\.\d{1,2})*)([.)]?)\s+(?=(\S))/g;
// numero logo depois destas palavras e citacao ("art. 5", "Lei nº 12"), nao item
const CITACAO = /(?:^|[\s(])(?:arts?\.|artigos?|n\.|n[º°]\.?|leis?|decretos?|incisos?|§+|s[úu]mulas?|resolu[çc][ãa]o|portaria|t[íi]tulos?|cap[íi]tulos?|de|do|da|e|a|ou)\s*$/i;
function quebrarLinha(linha: string): string[] {
  const fundo: number[] = []; let n = 0; // profundidade de parenteses: nada quebra la dentro
  for (const c of linha) { fundo.push(n); if (c === "(") n++; else if (c === ")" && n) n--; }
  const cortes: [number, number][] = [];
  for (const m of linha.matchAll(MARCADOR)) {
    const antes = linha.slice(0, m.index), inicio = !antes.trim(), depoisDePonto = /[.;:]\s*$/.test(antes), niveis = m[1].includes("."), letra = m[3];
    if (fundo[m.index] || CITACAO.test(antes)) continue;
    if (!inicio && !/^[\p{Lu}"“(]/u.test(letra)) continue;
    if (!inicio && !m[2] && !niveis && !depoisDePonto) continue;
    cortes.push([m.index, m.index + m[0].length]);
  }
  for (let i = 0; i < linha.length; i++) if (linha[i] === ";" && !fundo[i]) cortes.push([i, i + 1]);
  cortes.sort((a, b) => a[0] - b[0]);
  const partes: string[] = []; let de = 0;
  for (const [a, b] of cortes) { partes.push(linha.slice(de, a)); de = b; }
  return [...partes, linha.slice(de)];
}
/** Conteudo programatico colado -> um topico por item. */
export function quebrar(texto: string): string[] {
  const vistos = new Set<string>();
  return texto.split(/\r?\n/).flatMap(quebrarLinha).map((s) => s.replace(/\s+/g, " ").replace(/^[\s\-–—•·*]+/, "").replace(/[\s.;,:]+$/, "").trim())
    .filter((s) => { const k = normal(s); if (!k || vistos.has(k)) return false; vistos.add(k); return true; });
}

/** Mantem o id (e as marcas) dos topicos cujo texto continua o mesmo. */
export function reconciliar(nomes: string[], antigos: TopicoEdital[], novoId: () => string): TopicoEdital[] {
  const livres = new Map(antigos.map((t) => [normal(t.nome), t.id])), vistos = new Set<string>();
  return nomes.map((n) => n.trim()).filter((n) => { const k = normal(n); if (!n || vistos.has(k)) return false; vistos.add(k); return true; })
    .map((nome) => ({ id: livres.get(normal(nome)) ?? novoId(), nome }));
}

const erroDoPeso = (p: number | null) => (p === null ? "" : !(Number.isFinite(p) && p > 0) ? "O peso precisa ser maior que zero, ou fique em branco." : p > LIMITES.peso ? `O peso pode ser de no máximo ${LIMITES.peso}.` : "");
export const lerPeso = (s: string): number | null => (s.trim() ? Number(s.trim().replace(",", ".")) : null);
/** Aviso para o campo de peso, enquanto se escreve. */
export const problemaPeso = (s: string) => erroDoPeso(lerPeso(s));

const limpo = (s: string) => limparLinha(s).trim();
/** O banco recusa tabulacao e outros controles, comuns em texto copiado de PDF. */
export const limparEdital = (e: EditalDados): EditalDados => ({ ...e, nome: limpo(e.nome), banca: limpo(e.banca), materias: e.materias.map((m) => ({ ...m, nome: limpo(m.nome), topicos: m.topicos.map((t) => ({ ...t, nome: limpo(t.nome) })).filter((t) => t.nome) })) });

export type RascunhoMateria = { chave: string; nome: string; peso: string; antigos: TopicoEdital[]; lista: (TopicoEdital & { marcado: boolean })[] | null; texto: string };
/** O formulario como esta na tela, para nao se perder ao trocar de aba. */
export type RascunhoEdital = { id: string; nome: string; banca: string; prova: string; colaNome: string; cola: string; lista: RascunhoMateria[] };
export function lerRascunho(json: string | null): RascunhoEdital | null {
  const textos = (x: any, k: string[]) => !!x && k.every((c) => typeof x[c] === "string");
  const topicos = (l: any) => Array.isArray(l) && l.every((t) => textos(t, ["id", "nome"]));
  try {
    const r = JSON.parse(json ?? "null");
    return textos(r, ["id", "nome", "banca", "prova", "colaNome", "cola"]) && Array.isArray(r.lista) && r.lista.every((m: any) => textos(m, ["chave", "nome", "peso", "texto"]) && topicos(m.antigos) && (m.lista === null || topicos(m.lista))) ? r : null;
  } catch { return null; }
}

export function validar(e: EditalDados): string[] {
  const r: string[] = [], nomes = new Set<string>(), fora = (s: string, max: number) => !s.trim() || s.length > max;
  if (fora(e.nome, LIMITES.nome)) r.push(`Informe o nome do concurso, com até ${LIMITES.nome} caracteres.`);
  if (e.banca.length > LIMITES.banca) r.push(`A banca pode ter até ${LIMITES.banca} caracteres.`);
  if (e.prova !== null && (!/^\d{4}-\d\d-\d\d$/.test(e.prova) || new Date(`${e.prova}T00:00:00Z`).toJSON()?.slice(0, 10) !== e.prova)) r.push("A data da prova não é válida.");
  if (!e.materias.length) r.push("Adicione pelo menos uma matéria.");
  if (e.materias.length > LIMITES.materias) r.push(`O edital aceita até ${LIMITES.materias} matérias.`);
  for (const m of e.materias) {
    const quem = m.nome.trim() || "Matéria sem nome";
    if (fora(m.nome, LIMITES.nome)) r.push(`${quem.slice(0, 40)}: o nome precisa ter de 1 a ${LIMITES.nome} caracteres.`);
    if (nomes.has(normal(m.nome))) r.push(`${quem}: matéria repetida.`);
    nomes.add(normal(m.nome));
    const peso = erroDoPeso(m.peso); if (peso) r.push(`${quem}: ${peso[0].toLowerCase()}${peso.slice(1)}`);
    if (!m.topicos.length) r.push(`${quem}: marque ou escreva pelo menos um tópico.`);
    if (m.topicos.length > LIMITES.topicos) r.push(`${quem}: até ${LIMITES.topicos} tópicos (há ${m.topicos.length}).`);
    const longo = m.topicos.find((t) => fora(t.nome, LIMITES.topico));
    if (longo) r.push(`${quem}: divida o tópico que começa com “${longo.nome.slice(0, 40)}” (máximo de ${LIMITES.topico} caracteres).`);
  }
  return r;
}
