import { jaVistas, modoDe, resultados, type Resultado, type Situacao } from "./estado.ts";
import type { Config, Evento, Faixa } from "./tipos.ts";

export const SEM = "Sem matéria", MINIMO = 8;
/** Mesmo nome com outra caixa, acento ou espaco e a mesma materia. */
export const igual = (n: string) => n.normalize("NFD").replace(/\p{M}/gu, "").replace(/\s+/g, " ").trim().toLowerCase();
/** Materias que a pessoa costuma procurar juntas. So muda o filtro: cada questao continua na materia dela. */
export type Grupo = { nome: string; itens: string[] };
/** `tem` recebe o nome ja passado por `igual`. TI fica primeiro e com as mesmas 8. */
const lista = (...n: string[]) => { const s = new Set(n.map(igual)); return (k: string) => s.has(k); };
const GRUPOS: { nome: string; tem: (k: string) => boolean }[] = [
  { nome: "Tecnologia da Informação", tem: lista("Banco de Dados", "Ciência de Dados", "Desenvolvimento de Software", "Governança de TI", "Informática", "Infraestrutura de TI", "Redes de Computadores", "Segurança da Informação") },
  { nome: "Direito", tem: (k) => /\bdireitos?\b/.test(k) },
  { nome: "Saúde", tem: lista("Análises Clínicas", "Enfermagem", "Farmácia", "Fisioterapia", "Fonoaudiologia", "Medicina", "Medicina Legal", "Nutrição", "Odontologia", "Psicologia", "Radiologia", "Saúde Pública e SUS", "Terapia Ocupacional", "Vigilância Sanitária") },
  { nome: "Gestão, Fiscal e Controle", tem: lista("Administração Financeira e Orçamentária", "Administração Geral", "Administração Pública", "Auditoria", "Contabilidade Geral", "Contabilidade Pública", "Controle Externo", "Economia", "Gestão de Pessoas", "Gestão de Projetos e Processos", "Materiais e Logística") },
  { nome: "Engenharias", tem: (k) => k.startsWith("engenharia ") },
  { nome: "Básicas", tem: lista("Língua Portuguesa", "Português", "Matemática", "Raciocínio Lógico", "Informática", "Atualidades", "Ética Profissional", "Ética no Serviço Público") },
];
/** Os grupos com duas ou mais materias entre as que existem, com o nome escrito como na lista. */
export function gruposDe(existem: string[]): Grupo[] {
  return GRUPOS.map((g) => ({ nome: g.nome, itens: existem.filter((n) => g.tem(igual(n))) })).filter((g) => g.itens.length > 1);
}
/** Marca ou desmarca o grupo inteiro, sem mexer no resto. */
export function mudarGrupo(marcados: string[], g: Grupo, sim: boolean): string[] {
  const s = new Set(g.itens.map(igual)), resto = marcados.filter((x) => !s.has(igual(x))); return sim ? [...resto, ...g.itens] : resto;
}
export const inteiro = (marcados: string[], g: Grupo) => { const m = new Set(marcados.map(igual)); return g.itens.every((x) => m.has(igual(x))); };
export const limpo = (n: string) => n.normalize("NFC").replace(/\s+/g, " ").trim();

export function faixas(eventos: Evento[]): Faixa[] {
  let ultima: { seq: number; f: Faixa[] } | null = null;
  for (const e of eventos) if (e.tipo === "materias" && (!ultima || e.seq > ultima.seq)) ultima = { seq: e.seq, f: e.corpo.faixas };
  return ultima?.f ?? [];
}
export const materiaDe = (f: Faixa[], questao: number) => f.find((x) => questao >= x.de && questao <= x.ate && igual(x.nome) !== igual(SEM))?.nome ?? null;

/** Confere as linhas do formulario e devolve em ordem. Na duvida, explica em vez de corrigir sozinho. */
export function conferir(c: Config, linhas: { nome: string; de: string; ate: string }[]): { faixas: Faixa[] } | { erro: string } {
  const fim = c.primeira + c.quantidade - 1, lista: Faixa[] = [];
  for (const l of linhas) {
    const nome = limpo(l.nome), de = Number(l.de), ate = Number(l.ate);
    if (!nome && !l.de.trim() && !l.ate.trim()) continue;
    if (!nome) return { erro: "Falta o nome de uma matéria." };
    if ([...nome].length > 60) return { erro: `O nome "${[...nome].slice(0, 20).join("")}…" passa de 60 letras.` };
    if (igual(nome) === igual(SEM)) return { erro: `"${SEM}" é o nome das questões que sobram. Escolha outro.` };
    if (!/^\d+$/.test(l.de.trim()) || !/^\d+$/.test(l.ate.trim())) return { erro: `Informe a primeira e a última questão de ${nome}.` };
    if (de < c.primeira || ate > fim || de > ate) return { erro: `${nome}: use questões de ${c.primeira} a ${fim}, da menor para a maior.` };
    lista.push({ nome, de, ate });
  }
  lista.sort((a, b) => a.de - b.de);
  for (let i = 1; i < lista.length; i++) if (lista[i].de <= lista[i - 1].ate) return { erro: `A questão ${lista[i].de} está em ${lista[i - 1].nome} e em ${lista[i].nome}.` };
  return lista.length > 60 ? { erro: "São no máximo 60 linhas." } : { faixas: lista };
}

export type NaProva = { nome: string } & Record<Situacao, number>;
/** Uma prova, pelo resultado escolhido, na ordem em que as materias aparecem. */
export function porMateria(f: Faixa[], r: Resultado): NaProva[] {
  if (!f.length) return [];
  const m = new Map<string, NaProva>();
  for (const i of r.itens) {
    const nome = materiaDe(f, i.questao) ?? SEM, k = igual(nome); let x = m.get(k);
    if (!x) m.set(k, (x = { nome, acerto: 0, erro: 0, branco: 0, anulada: 0 })); x[i.situacao]++;
  }
  const l = [...m.values()], sobra = l.findIndex((x) => x.nome === SEM); if (sobra >= 0) l.push(...l.splice(sobra, 1));
  return l;
}

export type Geral = { nome: string; certas: number; total: number; repetidasCertas: number; repetidas: number; margem: [number, number] | null };
/** Intervalo de Wilson de 95%, de 0 a 1. */
export function wilson(certas: number, n: number): [number, number] {
  const z = 1.959964, p = certas / n, d = 1 + (z * z) / n, m = (p + (z * z) / (2 * n)) / d, r = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Math.max(0, m - r), Math.min(1, m + r)];
}
export type Praticada = { sha: string; config: Config; eventos: Evento[]; iguais?: Map<number, string> };
export type Tentativa = { nome: string; em: string; primeira: boolean; certa: boolean };
/** Cada tentativa corrigida. So a primeira vez de cada questao mede o dominio (mesma `h`, ou mesmo PDF e numero);
 *  provas refeitas e revisoes contam como repetidas. Anulada nao entra. */
export function tentativas(provas: Praticada[]): Tentativa[] {
  const feitas = provas.flatMap((p) => {
    const fim = p.eventos.find((e) => e.tipo === "conclusao"), ordem = [...p.eventos].sort((a, b) => a.seq - b.seq), vistas = jaVistas(ordem), itens = fim ? resultados(p.config, ordem).at(-1)?.itens : [...vistas.values()], f = faixas(p.eventos), vista = modoDe(p.eventos).vista, id = fim?.id ?? p.eventos[0]?.id ?? "";
    const chave = (q: number) => p.iguais?.get(q) ?? `${p.sha} ${q}`; return itens?.length ? [{ eventos: p.eventos, itens: itens.map((i) => { const em = vistas.get(i.questao)?.criadoEm ?? fim!.criadoEm; return { i, k: chave(i.questao), nome: materiaDe(f, i.questao), vista, em, quando: em + id }; }) }] : [];
  });
  const todos = feitas.flatMap((p) => p.itens).sort((a, b) => (a.quando < b.quando ? -1 : a.quando > b.quando ? 1 : 0)); // o numero dos eventos muda ao restaurar; a data nao
  const nomes = new Map<string, string>(), vistas = new Set<string>(), l: Tentativa[] = []; for (const x of todos) if (x.nome && !nomes.has(x.k)) nomes.set(x.k, x.nome);
  for (const { i, k, vista, em } of todos) { const nova = !vistas.has(k); vistas.add(k); if (i.situacao !== "anulada") l.push({ nome: nomes.get(k) ?? SEM, em, primeira: nova && !vista, certa: i.situacao === "acerto" }); } // vista mesmo anulada
  for (const p of feitas) { const certa = new Map(p.itens.map((x) => [x.i.questao, x])); for (const e of p.eventos) if (e.tipo === "revisao") { const x = certa.get(e.corpo.questao); if (x?.i.gabarito) l.push({ nome: nomes.get(x.k) ?? SEM, em: e.criadoEm, primeira: false, certa: e.corpo.letra === x.i.gabarito }); } }
  return l;
}
export function geral(provas: Praticada[]): Geral[] {
  const m = new Map<string, Geral>();
  for (const { nome, primeira, certa } of tentativas(provas)) { const k = igual(nome); let x = m.get(k); if (!x) m.set(k, (x = { nome, certas: 0, total: 0, repetidasCertas: 0, repetidas: 0, margem: null })); if (primeira) { x.total++; if (certa) x.certas++; } else { x.repetidas++; if (certa) x.repetidasCertas++; } }
  const l = [...m.values()]; for (const x of l) if (x.total >= MINIMO) x.margem = wilson(x.certas, x.total);
  const peso = (x: Geral) => (x.nome === SEM ? 2 : x.margem ? 0 : 1);
  return l.sort((a, b) => peso(a) - peso(b) || (a.margem && b.margem ? a.certas / a.total - b.certas / b.total : 0) || a.nome.localeCompare(b.nome, "pt-BR"));
}
