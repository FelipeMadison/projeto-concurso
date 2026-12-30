import { vencimento, type Passo } from "./fsrs.ts";
import type { Agendamento } from "./preferencias.ts";
import { jaVistas, respostas, resultados } from "./estado.ts";
import type { Caderno, Config, Evento, Geral, Lida, Revisao } from "./tipos.ts";

/** Dias ate a proxima vez: depois do erro, de um acerto e de dois. O terceiro acerto seguido encerra. */
export const INTERVALOS = [2, 7, 21];
export type Revisar = { questao: number; vence: string | null; pagina: number; marcada: string | null; gabarito: string; inseguro?: true };

/** Dia do calendario deste computador, como AAAA-MM-DD, com dias somados. */
export function dia(quando: Date | string, mais = 0) {
  const d = new Date(quando), x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + mais, 12);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
}
/** Um acerto so conta quando o prazo chegou: refazer no mesmo dia nao adianta a revisao. Errar de novo, mesmo a que ja tinha saido ou a que foi acertada na prova, traz de volta.
 *  Questoes erradas ou em branco pelo gabarito mais novo; antes de concluir, so as ja conferidas. `vence` nulo: ja saiu da revisao.
 *  Se a letra certa de uma questao muda, a contagem dela recomeca na data do gabarito novo.
 *  Com `inseguros`, o acerto marcado como chute ou duvida segue a mesma contagem das erradas.
 *  Com `retencao`, as datas vem do FSRS sobre o mesmo historico e a questao nao sai da revisao: os intervalos so crescem. */
export function agenda(c: Config, eventos: Evento[], inseguros = false, retencao?: number, extra: Pick<Agendamento, "notas" | "aposentar"> & { passos?: Map<number, Passo[]> } = {}): Revisar[] {
  const ordem = [...eventos].sort((a, b) => a.seq - b.seq), versoes = resultados(c, ordem), ultima = versoes.at(-1), vistas = jaVistas(ordem), base0 = ultima?.itens ?? [...vistas.values()].sort((a, b) => a.questao - b.questao);
  const chaves = ordem.filter((e) => e.tipo === "gabarito"), fim = ordem.find((e) => e.tipo === "conclusao"), dadas = respostas(ordem, fim?.corpo.limiteSeq);
  const porQuestao = new Map<number, { id: string; seq: number; criadoEm: string; corpo: Revisao }[]>();
  for (const e of ordem) if (e.tipo === "revisao") porQuestao.set(e.corpo.questao, [...(porQuestao.get(e.corpo.questao) ?? []), e]);
  const lista: Revisar[] = []; let perto = 1; // pagina da resposta anterior: ponto de partida para a que nunca foi marcada
  base0.forEach((it, i) => {
    const pagina = dadas.get(it.questao)?.pagina ?? perto; perto = pagina;
    if (it.situacao === "anulada") return;
    let v = versoes.length - 1; while (v > 0 && versoes[v - 1].itens[i].gabarito === it.gabarito) v--;
    // conferida durante a prova: o prazo conta dali, e concluir depois nao recomeca a contagem
    const vista = vistas.get(it.questao), desde = vista && v <= 0 && vista.gabarito === it.gabarito ? vista : chaves[v];
    const feitas = porQuestao.get(it.questao) ?? [], fora = INTERVALOS.length, inseguro = inseguros && it.situacao === "acerto" && (it.confianca === 1 || it.confianca === 2); let certas = it.situacao === "acerto" && !inseguro ? fora : 0, base = desde.criadoEm, errou = it.situacao !== "acerto" || inseguro;
    const passos: Passo[] = [{ certa: false, quando: desde.criadoEm }];
    for (const e of feitas) if (e.seq > desde.seq) passos.push({ certa: e.corpo.letra === it.gabarito, quando: e.criadoEm, nota: extra.notas?.[e.id] });
    for (const e of feitas) if (e.seq > desde.seq) { if (e.corpo.letra !== it.gabarito) { certas = 0; base = e.criadoEm; errou = true; } else if (certas < fora && dia(e.criadoEm) >= dia(base, INTERVALOS[certas])) { certas++; base = e.criadoEm; } }
    if (!errou) return;
    extra.passos?.set(it.questao, passos);
    lista.push({ questao: it.questao, vence: retencao ? (extra.aposentar && certas >= INTERVALOS.length ? null : vencimento(passos, retencao)) : certas < INTERVALOS.length ? dia(base, INTERVALOS[certas]) : null, pagina: feitas.at(-1)?.corpo.pagina ?? pagina, marcada: it.marcada, gabarito: it.gabarito!, ...(inseguro && { inseguro }) });
  });
  return lista;
}
/** Preferencia mais nova de incluir acertos por chute ou duvida; desligada por padrao. */
export const insegurosDe = (g: Geral[]) => (g as { tipo: string; corpo: unknown }[]).reduce((v, e) => (e.tipo === "revisao_opcoes" ? (e.corpo as { inseguros: boolean }).inseguros === true : v), false);
export type ParaRever = Revisar & { caderno: Caderno; vence: string };
export type Situacao = { hoje: ParaRever[]; proxima: string | null; semPdf: string[]; adiadas: number };
/** Respostas de revisao (questoes e cartoes) ja dadas no dia: contam para o limite diario. */
export const revistasNoDia = (provas: Lida[], gerais: Geral[], hoje: string) => provas.reduce((n, p) => n + p.eventos.filter((e) => e.tipo === "revisao" && dia(e.criadoEm) === hoje).length, 0) + (gerais as { tipo: string; criadoEm: string }[]).filter((e) => e.tipo === "cartao" && dia(e.criadoEm) === hoje).length;
/** O que rever hoje; o plano e a tela usam esta mesma selecao. Junta as provas concluidas e o que foi conferido na lista.
 *  Questao que esta em duas provas volta uma vez so. Prova sem o PDF espera, sem ocupar a vez das outras. */
export function levantar(provas: Lida[], gerais: Geral[] = [], hoje = dia(new Date()), ajustes: Agendamento = {}): Situacao {
  const s: Situacao = { hoje: [], proxima: null, semPdf: [], adiadas: 0 }, postas = new Set<string>(), inseguros = insegurosDe(gerais);
  for (const { caderno, eventos, iguais } of provas) {
    for (const r of agenda(caderno.config, eventos, inseguros, ajustes.retencao, ajustes)) {
      if (!r.vence) continue;
      if (r.vence > hoje) { if (!s.proxima || r.vence < s.proxima) s.proxima = r.vence; }
      else if (caderno.temPdf) { const k = iguais?.get(r.questao); if (k && postas.has(k)) continue; if (k) postas.add(k); s.hoje.push({ ...r, vence: r.vence, caderno }); }
      else if (!s.semPdf.includes(caderno.config.nome)) s.semPdf.push(caderno.config.nome);
    }
  }
  s.hoje.sort((a, b) => a.vence.localeCompare(b.vence)); // empate mantem a ordem das provas e das questoes
  // limite do dia: as mais atrasadas primeiro, o resto continua vencido e entra nos dias seguintes
  if (ajustes.teto) { const cabem = Math.max(0, ajustes.teto - revistasNoDia(provas, gerais, hoje)); s.adiadas = Math.max(0, s.hoje.length - cabem); s.hoje = s.hoje.slice(0, cabem); }
  return s;
}
/** Tentativas em questoes repetidas, pelo gabarito mais novo. Nunca se somam a nota. */
export function repetidas(c: Config, eventos: Evento[]) {
  const itens = new Map(resultados(c, eventos).at(-1)?.itens.map((i) => [i.questao, i.gabarito])); let total = 0, certas = 0;
  for (const e of eventos) if (e.tipo === "revisao" && itens.get(e.corpo.questao)) { total++; if (e.corpo.letra === itens.get(e.corpo.questao)) certas++; }
  return { total, certas };
}
export const POR_VEZ = 10;
/** Um grupo por vez, com as mais antigas primeiro, sem ficar trocando de prova. */
export function grupo<T extends { caderno: { id: string }; questao: number }>(itens: T[], vez: number) {
  const g = itens.slice(vez * POR_VEZ, (vez + 1) * POR_VEZ), ordem = [...new Set(g.map((x) => x.caderno.id))];
  return g.sort((a, b) => ordem.indexOf(a.caderno.id) - ordem.indexOf(b.caderno.id) || a.questao - b.questao);
}
