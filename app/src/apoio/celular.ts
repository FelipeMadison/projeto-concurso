/** Ida e volta com o companheiro de celular: texto no caderno exportado e respostas trazidas de volta. */
import type { CadernoFixo } from "../nucleo/cadernosFixos.ts";
import { confereNaHora, situacoes } from "../nucleo/lista.ts";
import { modoDe } from "../nucleo/estado.ts";
import type { Evento, Lida, Texto } from "../nucleo/tipos.ts";

export type QuestaoCelular = {
  caderno: string; numero: number; enunciado: string; alternativas: string[]; gabarito: string | null;
  materia: string | null; assunto: string | null; apoio: string | null; ce: boolean; figura: boolean;
};
type Leitura = {
  prova: (caderno: string) => Lida | null;
  textos: (caderno: string) => Promise<(Texto | null)[]>;
  textosDe: (itens: [string, number][]) => Promise<(Texto | null)[]>;
  doAcervo: (caderno: string) => boolean;
};

/** O gabarito so vai nas questoes que o aplicativo ja mostra: as ja conferidas. */
export async function questoesPara(c: CadernoFixo, l: Leitura): Promise<QuestaoCelular[]> {
  const achados = new Map<string, Texto>();
  const acervo = c.itens.filter(([u]) => l.doAcervo(u));
  if (acervo.length) (await l.textosDe(acervo)).forEach((t, i) => { if (t) achados.set(`${acervo[i][0]} ${acervo[i][1]}`, t); });
  for (const u of new Set(c.itens.filter(([u]) => !l.doAcervo(u)).map(([u]) => u)))
    for (const t of await l.textos(u)) if (t) achados.set(`${u} ${t.questao}`, t);
  const vez = new Map<string, ReturnType<typeof situacoes> | null>();
  return c.itens.flatMap(([u, n]) => {
    const t = achados.get(`${u} ${n}`); if (!t) return [];
    if (!vez.has(u)) { const p = l.prova(u); vez.set(u, p ? situacoes(p) : null); }
    return [{
      caderno: u, numero: n, enunciado: t.enunciado || "Questão em imagem: veja no computador.", alternativas: t.alternativas ?? [],
      gabarito: vez.get(u)?.(n).gabarito ?? null, materia: t.materia ?? null, assunto: t.assunto ?? null, apoio: t.apoio ?? null, ce: !!t.ce, figura: !!t.figura,
    }];
  });
}

export type RespostaCelular = { caderno: string; numero: number; marcada: string; em: string };
const texto = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;

export function lerRespostas(conteudo: string): RespostaCelular[] {
  let x: { tipo?: unknown; versao?: unknown; respostas?: unknown } | null;
  try { x = JSON.parse(conteudo); } catch { throw new Error("O arquivo está incompleto ou com erro."); }
  if (x?.tipo !== "respostas-caderno" || x.versao !== 1 || !Array.isArray(x.respostas)) throw new Error("Este arquivo não é o de respostas gerado no celular.");
  const unicas = new Map<string, RespostaCelular>();
  for (const r of x.respostas as Partial<RespostaCelular>[])
    if (r && texto(r.caderno, 80) && Number.isInteger(r.numero) && r.numero! > 0 && texto(r.marcada, 1) && /^[A-E]$/.test(r.marcada) && texto(r.em, 40))
      unicas.set(`${r.caderno} ${r.numero}`, { caderno: r.caderno, numero: r.numero!, marcada: r.marcada, em: r.em });
  if (!unicas.size) throw new Error("O arquivo não tem nenhuma resposta.");
  return [...unicas.values()];
}

/** Identificador calculado pela propria resposta: importar o mesmo arquivo de novo nao grava outra vez. */
export async function idDe(tipo: string, r: RespostaCelular): Promise<string> {
  const h = [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(JSON.stringify([tipo, r.caderno, r.numero, r.marcada, r.em]))))]
    .slice(0, 16).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

type Gravacao = {
  prova: (caderno: string) => Lida | null;
  adotar: (caderno: string) => Promise<unknown>;
  eventos: (caderno: string) => Promise<Evento[]>;
  registrar: (id: string, caderno: string, tipo: string, corpo: unknown) => Promise<unknown>;
  mudou: (prova: Lida, eventos: Evento[]) => unknown;
};
export type Resumo = { gravadas: number; repetidas: number; mantidas: number; ignoradas: number };

export async function aplicarRespostas(respostas: RespostaCelular[], g: Gravacao): Promise<Resumo> {
  const resumo: Resumo = { gravadas: 0, repetidas: 0, mantidas: 0, ignoradas: 0 };
  for (const u of new Set(respostas.map((r) => r.caderno))) {
    const desta = respostas.filter((r) => r.caderno === u), p = g.prova(u);
    if (!p) { resumo.ignoradas += desta.length; continue; }
    const { primeira, quantidade, alternativas } = p.caderno.config;
    const validas = desta.filter((r) => r.numero >= primeira && r.numero < primeira + quantidade && alternativas.includes(r.marcada));
    resumo.ignoradas += desta.length - validas.length;
    if (!validas.length) continue;
    if (!p.caderno.criadoEm) await g.adotar(u);
    const antes = await g.eventos(u), fim = antes.some((e) => e.tipo === "conclusao");
    // simulado em andamento: as respostas so entram pela propria prova
    if (!fim && modoDe(antes).modo === "simulado") { resumo.ignoradas += validas.length; continue; }
    const vez = situacoes({ ...p, eventos: antes }), ids = new Set(antes.map((e) => e.id)), pagina = p.caderno.pagina >= 1 ? p.caderno.pagina : 1;
    let mexeu = false;
    for (const r of validas) {
      const v = vez(r.numero), id = await idDe("resposta", r);
      let nova = false;
      if (ids.has(id) || v.marcada === r.marcada) { resumo.repetidas++; }
      else if (fim || v.conferida) { await g.registrar(id, u, "revisao", { questao: r.numero, letra: r.marcada, pagina }); resumo.gravadas++; mexeu = true; continue; }
      else if (v.marcada) { resumo.mantidas++; continue; } // resposta guardada no computador nao e trocada
      else { await g.registrar(id, u, "resposta", { questao: r.numero, letra: r.marcada, confianca: null, pagina }); resumo.gravadas++; nova = mexeu = true; }
      // tambem completa uma importacao anterior que parou entre responder e conferir
      if (!fim && !v.conferida && confereNaHora(antes) && (nova || (ids.has(id) && v.marcada === r.marcada))) { await g.registrar(await idDe("conferida", r), u, "conferida", { questoes: [r.numero] }); mexeu = true; }
    }
    if (mexeu) await g.mudou(p, await g.eventos(u));
  }
  return resumo;
}

/** Pacotes de estudo para o celular (sem agendamento: la e so revisao rapida). */
export const exportarCartoes = (meus: { id: string; materia: string; topico: string; frente: string; verso: string; nota: string }[]) =>
  ({ tipo: "cartoes", versao: 1, cartoes: meus.map((c) => ({ id: c.id, materia: c.materia, frente: c.frente, verso: c.nota ? `${c.verso}\n\n${c.nota}` : c.verso })) });
export const exportarLei = (l: { sigla: string; nome: string; artigos: [string, string][] }) => ({ tipo: "lei-seca", versao: 1, sigla: l.sigla, nome: l.nome, artigos: l.artigos });

/** Endereco que vai no QR: a versao de celular publicada, apontando para este computador na rede local. */
export const PWA = "https://felipemadison.github.io/projeto-concurso/";
export const linkCelular = (t: { api_url: string; token: string }) => `${PWA}?sync=${encodeURIComponent(t.api_url)}&t=${encodeURIComponent(t.token)}`;
