import { jaVistas, modoDe, respostas, resultados, temChave } from "./estado.ts";
import { igual } from "./materias.ts";
import type { Evento, Item, Lida, Texto } from "./tipos.ts";

/** nova: sem resposta; guardada: respondida, falta conferir; reservada: simulado em andamento, nada aparece. */
export type Estado = "nova" | "guardada" | "certa" | "errada" | "anulada" | "reservada";
export type Vez = { estado: Estado; marcada: string | null; gabarito: string | null; vezes: number; conferida: boolean; primeira: boolean | null; certasR: number; totalR: number; quando: string; ultima: string };
/** `quando` e `ultima`: datas da primeira e da ultima tentativa; `primeira`: se acertou na primeira vez, ou nulo se nao conta; `certasR` e `totalR`: as repetidas, sempre separadas.
 *  Como esta cada questao de uma prova. Vale a tentativa mais nova; o gabarito so existe depois de conferida. */
export function situacoes({ caderno: c, eventos }: Lida): (q: number) => Vez {
  const fim = eventos.some((e) => e.tipo === "conclusao"), itens = new Map((fim ? resultados(c.config, eventos).at(-1)?.itens ?? [] : [...jaVistas(eventos).values()]).map((i) => [i.questao, i])), dadas = respostas(eventos), refeitas = new Map<number, (string | null)[]>(), quando = new Map<number, string>(), ultima = new Map<number, string>(), concluida = eventos.find((e) => e.tipo === "conclusao")?.criadoEm ?? "";
  for (const e of eventos) if (e.tipo === "conferida") for (const q of e.corpo.questoes) if (!quando.has(q)) quando.set(q, e.criadoEm);
  for (const e of [...eventos].sort((a, b) => a.seq - b.seq)) if (e.tipo === "revisao") { refeitas.set(e.corpo.questao, [...(refeitas.get(e.corpo.questao) ?? []), e.corpo.letra]); ultima.set(e.corpo.questao, e.criadoEm); }
  const { modo, vista } = modoDe(eventos), nada = { primeira: null, certasR: 0, totalR: 0, quando: "", ultima: "" }, reservada = !fim && modo === "simulado";
  return (q) => {
    const i = itens.get(q), r = refeitas.get(q) ?? []; if (reservada) return { estado: "reservada", marcada: null, gabarito: null, vezes: 0, conferida: false, ...nada };
    if (!i) { const m = dadas.get(q)?.letra ?? null; return { estado: m ? "guardada" : "nova", marcada: m, gabarito: null, vezes: 0, conferida: false, ...nada }; }
    const marcada = r.length ? r.at(-1)! : i.marcada, vezes = r.length + (i.marcada ? 1 : 0); if (i.gabarito === null) return { estado: "anulada", marcada, gabarito: null, vezes, conferida: true, ...nada, ultima: ultima.get(q) ?? quando.get(q) ?? concluida };
    const ok = i.marcada === i.gabarito, conta = { primeira: vista ? null : ok, certasR: r.filter((x) => x === i.gabarito).length + (vista && ok ? 1 : 0), totalR: r.length + (vista ? 1 : 0), quando: quando.get(q) ?? concluida, ultima: ultima.get(q) ?? quando.get(q) ?? concluida };
    return { estado: marcada === null ? (vezes ? "errada" : "nova") : marcada === i.gabarito ? "certa" : "errada", marcada, gabarito: i.gabarito, vezes, conferida: true, ...conta };
  };
}
export type Passo = { quando: string; marcada: string | null; certa: boolean; primeira: boolean };
/** Tentativas corrigidas de uma questao, da mais antiga para a mais nova, juntando as provas em que ela se repete. Simulado aberto fica de fora. */
export function historico(p: Lida, q: number, provas: Lida[]): Passo[] {
  const k = p.iguais?.get(q), l: (Passo & { vista: boolean })[] = [], onde: [Lida, number][] = [[p, q]]; if (k) for (const x of provas) if (x.caderno.id !== p.caderno.id) for (const [n, y] of x.iguais ?? []) if (y === k) onde.push([x, n]);
  for (const [x, n] of onde) {
    const v = situacoes(x)(n); if (!v.conferida || v.gabarito === null) continue; const fim = x.eventos.some((e) => e.tipo === "conclusao"), i = (fim ? resultados(x.caderno.config, x.eventos).at(-1)?.itens : [...jaVistas(x.eventos).values()])?.find((y) => y.questao === n);
    if (i && (i.marcada || fim)) l.push({ quando: v.quando, marcada: i.marcada, certa: i.marcada === v.gabarito, primeira: false, vista: modoDe(x.eventos).vista });
    for (const e of x.eventos) if (e.tipo === "revisao" && e.corpo.questao === n) l.push({ quando: e.criadoEm, marcada: e.corpo.letra, certa: e.corpo.letra === v.gabarito, primeira: false, vista: true });
  }
  l.sort((a, b) => (a.quando < b.quando ? -1 : a.quando > b.quando ? 1 : 0)); const um = l[0]?.vista ? undefined : l[0]; return l.map(({ vista: _, ...x }, i) => ({ ...x, primeira: l[i] === um }));
}
/** Pode ser conferida na propria lista: a prova tem gabarito e nao esta em blocos nem em simulado. */
export const confereNaHora = (eventos: Evento[]) => temChave(eventos) && modoDe(eventos).modo === "aprendizagem";

/** Provas ja comecadas na ordem do banco (a mais recente primeiro). As outras, do mesmo arquivo, na ordem em que estao nele. */
export function emOrdem(provas: Lida[]): Lida[] {
  const mexida = (p: Lida) => p.caderno.concluido || p.caderno.respondidas > 0, grupos = new Map<string, Lida[]>(); for (const p of provas) if (!mexida(p)) grupos.set(p.caderno.sha, [...(grupos.get(p.caderno.sha) ?? []), p]);
  return [...provas.filter(mexida), ...[...grupos.values()].flatMap((g) => g.sort((a, b) => a.caderno.config.primeira - b.caderno.config.primeira))];
}
/** Trechos seguidos da mesma materia, no formato que o desempenho ja usa. */
export function faixasDe(q: { questao: number; materia: string | null }[]): { nome: string; de: number; ate: number }[] {
  const l: { nome: string; de: number; ate: number }[] = [];
  for (const x of q) { const nome = [...(x.materia ?? "").replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim()].slice(0, 60).join("").trim(); if (!nome || igual(nome) === "sem materia") continue; const u = l.at(-1); if (u && igual(u.nome) === igual(nome) && u.ate === x.questao - 1) u.ate = x.questao; else l.push({ nome, de: x.questao, ate: x.questao }); }
  return l.length > 300 ? [] : l;
}

export type Pacote = { nome: string; alternativas: "ABCDE" | "ABCD" | "CE"; questoes: Texto[]; itens: Item[] | null }[];
const limpar = (v: unknown, max: number) => (typeof v === "string" ? [...v.normalize("NFC").replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, " ").trim()].slice(0, max).join("") : "") || null;
/** Arquivo com questoes prontas: { "provas": [ { "nome", "banca", "ano", "orgao", "questoes": [ { "enunciado", "alternativas", "gabarito", … } ] } ] }.
 *  Os numeros seguem de uma prova para a outra, porque o arquivo e um so. */
export function lerPacote(bruto: string): Pacote {
  const d = JSON.parse(bruto.replace(/^\uFEFF/, "")) as { provas?: Record<string, unknown>[] }; if (!Array.isArray(d.provas) || !d.provas.length) throw new Error("O arquivo não tem provas.");
  const saida: Pacote = []; let n = 1;
  d.provas.forEach((p, k) => {
    const todas = (Array.isArray(p.questoes) ? p.questoes : []) as Record<string, unknown>[];
    for (let i = 0; i < todas.length; i += 300) {
      const parte = todas.slice(i, i + 300), itens: Item[] = [], questoes = parte.map((x, j): Texto => {
        const alternativas = (Array.isArray(x.alternativas) ? x.alternativas : []).map((a) => limpar(a, 6000) ?? ""), ce = !alternativas.length, enunciado = limpar(x.enunciado, 30_000), questao = n + j, g = typeof x.gabarito === "string" ? x.gabarito.trim().toUpperCase() : null;
        if (!enunciado || alternativas.length === 1 || alternativas.length > 5) throw new Error(`Prova ${k + 1}, questão ${i + j + 1}: falta o enunciado ou as alternativas.`);
        if (g && g !== "X" && ![...(ce ? "CE" : "ABCDE".slice(0, alternativas.length))].includes(g)) throw new Error(`Prova ${k + 1}, questão ${i + j + 1}: a resposta "${g.slice(0, 5)}" não existe.`);
        if (g) itens.push({ questao, gabarito: g === "X" ? null : g, anulada: g === "X" });
        const ano = Number(x.ano ?? p.ano); return { questao, materia: limpar(x.materia, 300), assunto: limpar(x.assunto, 300), codigo: limpar(x.codigo, 300), banca: limpar(x.banca ?? p.banca, 300), orgao: limpar(x.orgao ?? p.orgao, 300), prova: limpar(x.prova ?? p.nome, 300), ano: Number.isInteger(ano) && ano >= 1900 && ano <= 2100 ? ano : null, apoio: limpar(x.apoio, 40_000), enunciado, alternativas, areas: [], figuras: [], figura: false, ce };
      });
      const base = limpar(p.nome, 100) ?? `Prova ${k + 1}`; saida.push({ nome: todas.length > 300 ? `${base} (parte ${i / 300 + 1})` : base, alternativas: questoes.every((q) => q.ce) ? "CE" : questoes.every((q) => !q.ce && q.alternativas.length <= 4) ? "ABCD" : "ABCDE", questoes, itens: itens.length === parte.length ? itens : null }); n += parte.length;
    }
  });
  if (!saida.length) throw new Error("O arquivo não tem questões."); if (n > 9999) throw new Error("O arquivo passa de 9.998 questões. Divida em arquivos menores.");
  return saida;
}
