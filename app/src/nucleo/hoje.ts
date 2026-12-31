import { relatos, semRelato } from "./diagnostico.ts";
import { agenda as agendaCartoes } from "./cartoes.ts";
import type { Agendamento } from "./preferencias.ts";
import { conferidas, modoDe, respostas, resultados } from "./estado.ts";
import { faixas, geral, igual, materiaDe, SEM } from "./materias.ts";
import { lerEditais } from "./edital.ts";
import { prioridades } from "./prioridade.ts";
import { dia, insegurosDe, levantar, POR_VEZ, revistasNoDia } from "./revisao.ts";
import type { Adiada, Ajustado, Feita, Geral, Lida, Rotina } from "./tipos.ts";

export const PADRAO: Rotina = { objetivo: "base", nome: "", dias: [], minutos: 45 };
export type Etapa = { id: string; tipo: "revisao" | "cartoes" | "erros" | "prova" | "simulado" | "teoria" | "adicionar" | "lista" | "passada"; titulo: string; motivo: string; minutos: number; caderno?: string; questao?: number; materia?: string; feita: boolean };
export type Plano = { dia: string; minutos: number; etapas: Etapa[]; puladas: Etapa[]; ajustado: boolean };

const novos = <T extends Geral["tipo"]>(g: Geral[], tipo: T) => g.filter((e): e is Extract<Geral, { tipo: T }> => e.tipo === tipo);
export const rotinaDe = (g: Geral[]) => novos(g, "rotina").at(-1)?.corpo ?? null;
export const somaDias = (d: string, n: number) => dia(d + "T12:00", n);
const redondo = (m: number) => Math.max(5, Math.round(m / 5) * 5);

/** O que existe para resolver fora das provas da pessoa. `minhas`: as que ela abriu ou trouxe; `materias`: as que tem questoes na lista. */
export type Lista = { minhas: Set<string>; materias: Set<string>; questoes: number };
/** A sugestao do dia, sem os ajustes da pessoa. Cada etapa diz o porque. */
function sugerir(provas: Lida[], g: Geral[], hoje: string, total: number, cheio = total, prontas: string[] = [], lista?: Lista, ajustes: Agendamento = {}): Etapa[] {
  const l: Etapa[] = [], por = (id: string, tipo: Etapa["tipo"], titulo: string, motivo: string, minutos: number, x: Partial<Etapa> = {}) => l.push({ id, tipo, titulo, motivo, minutos, feita: false, ...x });
  const minhas = lista ? provas.filter((p) => lista.minhas.has(p.caderno.id)) : provas, fechadas = minhas.filter((p) => p.caderno.concluido && resultados(p.caderno.config, p.eventos).length), abertas = minhas.filter((p) => !p.caderno.concluido && p.caderno.temPdf);
  const fila = levantar(provas, g, hoje, ajustes), vencidas = fila.hoje.length;
  // uma fila so: cartoes vencidos vem logo depois das questoes, dentro do mesmo limite do dia
  const cabem = ajustes.teto ? Math.max(0, ajustes.teto - revistasNoDia(provas, g, hoje) - vencidas) : Infinity, cartoes = Math.min(cabem, [...agendaCartoes(g, ajustes.retencao, ajustes.notas, ajustes.importados).values()].filter((x) => x.vence <= hoje).length + (ajustes.novos ?? 0));
  let sobra = total;
  if (vencidas) { const n = Math.min(vencidas, POR_VEZ), m = Math.min(redondo(n * 2), redondo(total * 0.4)); por("revisao", "revisao", `Rever ${n} ${n === 1 ? "questão" : "questões"}`, insegurosDe(g) ? "Você errou, deixou em branco ou acertou por chute ou dúvida, e o prazo para tentar de novo chegou." : "Você errou ou deixou em branco, e o prazo para tentar de novo chegou.", m); sobra -= m; }
  if (cartoes && (sobra >= 5 || !vencidas)) { const m = Math.min(redondo(cartoes), redondo(total * 0.2)); por("cartoes", "cartoes", `Rever ${cartoes} ${cartoes === 1 ? "cartão" : "cartões"}`, "Chegou o dia de lembrar estes cartões.", m); sobra -= m; }
  if (total <= 10 && (vencidas || cartoes)) return l;

  const materias = geral(provas.map((p) => ({ sha: p.caderno.sha, config: p.caderno.config, eventos: p.eventos, iguais: p.iguais }))), menor = materias.find((m) => m.margem && m.nome !== SEM) ?? null; // so com questoes suficientes
  // com edital, manda o peso da materia × erro × proximidade da prova, entre as materias que tem questoes aqui
  const doEdital = prioridades(lerEditais(g).editais, materias, new Date(`${hoje}T12:00`)).find((x) => lista?.materias.has(igual(x.nome)) || provas.some((p) => faixas(p.eventos).some((f) => igual(f.nome) === igual(x.nome))));
  const feitasDela = doEdital && materias.find((m) => igual(m.nome) === igual(doEdital.nome));
  const fraca = doEdital ? { nome: doEdital.nome, certas: feitasDela?.certas ?? 0, total: feitasDela?.total ?? 0 } : menor;
  const porque = doEdital ? `Pelo seu edital: peso ${doEdital.peso.toLocaleString("pt-BR")}, ${doEdital.acerto === null ? "ainda sem respostas" : `${Math.round(doEdital.acerto * 100)}% de acerto`}${doEdital.dias === null ? "" : `, ${doEdital.dias === 1 ? "falta 1 dia" : `faltam ${doEdital.dias} dias`} para a prova`}.` : "";
  const ultima = fechadas.map((p) => ({ p, em: p.eventos.find((e) => e.tipo === "conclusao")!.criadoEm })).sort((a, b) => (a.em < b.em ? 1 : -1))[0];
  if (ultima && total >= 25) {
    const r = resultados(ultima.p.caderno.config, ultima.p.eventos).at(-1)!, n = semRelato(ultima.p.eventos, r);
    if (n && !relatos(ultima.p.eventos, r).size) { por(`erros:${ultima.p.caderno.id}`, "erros", `Ver por que errou em ${ultima.p.caderno.config.nome}`, "Dizer o motivo de alguns erros ajuda a escolher entre estudar a teoria e só revisar.", 5, { caderno: ultima.p.caderno.id }); sobra -= 5; }
  }
  const faltam = (p: Lida) => { const r = respostas(p.eventos), c = p.caderno.config, k = conferidas(p.eventos); return Array.from({ length: c.quantidade }, (_, i) => c.primeira + i).filter((q) => !r.get(q)?.letra && !k.has(q)); };
  const virgens = abertas.filter((p) => !p.eventos.some((e) => e.tipo === "resposta") && !modoDe(p.eventos).vista), andando = abertas.filter((p) => p.eventos.some((e) => e.tipo === "resposta") && faltam(p).length);
  const adiadas = new Map(novos(g, "avaliacao").map((e) => [e.corpo.caderno, e.corpo as Adiada]));
  const simulados = fechadas.filter((p) => modoDe(p.eventos).modo === "simulado").map((p) => dia(p.eventos.find((e) => e.tipo === "conclusao")!.criadoEm)).sort();
  const esperando = (p: Lida) => (adiadas.get(p.caderno.id)?.ate ?? "") > hoje, livre = virgens.find((p) => modoDe(p.eventos).modo === "simulado" && !esperando(p) && !prontas.includes(`simulado:${p.caderno.id}`));
  if (livre && fechadas.length && cheio >= 45 && sobra >= 25 && (!simulados.length || somaDias(simulados.at(-1)!, 14) <= hoje)) {
    por(`simulado:${livre.caderno.id}`, "simulado", `Simulado: ${livre.caderno.config.nome}`, simulados.length ? "Faz duas semanas ou mais do último simulado, e você ainda não abriu esta prova. Ela mostra o que ficou. É opcional." : "Você já corrigiu uma prova e ainda não abriu esta. Ela mostra o que você sabe sem ajuda. É opcional.", redondo(sobra), { caderno: livre.caderno.id }); return l;
  }
  const teoria = fraca && total >= 45 ? redondo(sobra * 0.3) : 0;
  // de preferencia, questoes abertas da materia com menor acerto; senao, a prova que ja esta andando
  // simulado que ainda nao comecou nunca entra como treino: ele tem a sugestao propria, acima
  const alvos = [...andando, ...virgens.filter((p) => modoDe(p.eventos).modo !== "simulado"), ...abertas.filter((p) => !(modoDe(p.eventos).modo === "simulado" && !p.eventos.some((e) => e.tipo === "resposta")) && !andando.includes(p) && !virgens.includes(p) && faltam(p).length)], daFraca = fraca && alvos.map((p) => { const f = faixas(p.eventos); return { p, q: faltam(p).find((q) => { const n = materiaDe(f, q); return n && igual(n) === igual(fraca.nome); }) }; }).find((x) => x.q !== undefined);
  if (teoria) por(`teoria:${igual(fraca!.nome)}`, "teoria", `Estudar a teoria de ${fraca!.nome}`, porque ? `${porque} Use o seu material.` : `É a matéria com menor acerto até agora: ${fraca!.certas} de ${fraca!.total} na primeira vez. Use o seu material.`, teoria);
  const resto = redondo(sobra - teoria);
  const temFraca = !!fraca && !!lista?.materias.has(igual(fraca.nome));
  if (daFraca) por(`prova:${daFraca.p.caderno.id}`, "prova", `Treinar ${fraca!.nome} em ${daFraca.p.caderno.config.nome}`, "Esta prova tem questões dessa matéria que você ainda não respondeu.", resto, { caderno: daFraca.p.caderno.id, questao: daFraca.q });
  else if (temFraca) por(`lista:${igual(fraca!.nome)}`, "lista", `Resolver questões de ${fraca!.nome}`, porque || `Você acertou ${fraca!.certas} de ${fraca!.total} na primeira vez. É a matéria com menor acerto até agora.`, resto, { materia: fraca!.nome });
  else if (alvos[0]) { const p = alvos[0], q = faltam(p); por(`prova:${p.caderno.id}`, "prova", `${andando.includes(p) ? "Continuar" : "Começar"} ${p.caderno.config.nome}`, `${q.length === 1 ? "Falta 1 questão" : `Faltam ${q.length} questões`}.`, resto, { caderno: p.caderno.id, questao: q[0] }); }
  else if (lista?.questoes) por("lista", "lista", "Resolver questões", "Escolha uma matéria na lista. Depois de algumas respostas, o plano passa a sugerir onde você mais precisa.", resto);
  else por("adicionar", "adicionar", "Adicionar uma prova", provas.length ? "Nenhuma das suas provas tem questões para hoje." : "O plano usa as provas que você coloca aqui.", 5);
  return l;
}

/** Sugestao mais os ajustes de hoje. O que ja foi feito continua na lista, mesmo que a sugestao mude. */
export function planejar(provas: Lida[], g: Geral[], agora: Date, lista?: Lista, ajustes: Agendamento = {}): Plano {
  const hoje = dia(agora), rotina = rotinaDe(g) ?? PADRAO, a: Ajustado | null = novos(g, "plano").filter((e) => e.corpo.dia === hoje).at(-1)?.corpo ?? null, minutos = a?.minutos ?? rotina.minutos;
  const feitas = new Map<string, Feita>(); for (const e of novos(g, "feita")) if (e.corpo.dia === hoje) feitas.set(e.corpo.etapa, e.corpo);
  const prontas = [...feitas.values()].filter((f) => f.feita), gasto = prontas.reduce((n, f) => n + f.minutos, 0);
  const vivas = sugerir(provas, g, hoje, Math.max(5, minutos - gasto), minutos, prontas.map((f) => f.etapa), lista, ajustes).filter((e) => !prontas.some((f) => f.etapa === e.id));
  const etapas: Etapa[] = prontas.map((f) => ({ id: f.etapa, tipo: "passada", titulo: f.titulo, motivo: "", minutos: f.minutos, feita: true }));
  if (minutos > gasto || !prontas.length) etapas.push(...vivas);
  const ordem = new Map(a?.etapas.map((x, i) => [x.id, i])), dura = new Map(a?.etapas.map((x) => [x.id, x.minutos])), fora = new Set(a?.puladas);
  const pos = (e: Etapa) => ordem.get(e.id) ?? 1000; // etapa nova vai para o fim, sem mexer na ordem escolhida
  const todas = etapas.map((e) => (e.feita ? e : { ...e, minutos: dura.get(e.id) ?? e.minutos })).map((e, i) => ({ e, i })).sort((x, y) => pos(x.e) - pos(y.e) || x.i - y.i).map((x) => x.e);
  return { dia: hoje, minutos, etapas: todas.filter((e) => e.feita || !fora.has(e.id)), puladas: todas.filter((e) => !e.feita && fora.has(e.id)), ajustado: !!a };
}
/** O plano atual como registro, depois de uma mudanca feita pela pessoa. */
export const guardar = (p: Plano, etapas = p.etapas, puladas = p.puladas, minutos = p.minutos): Ajustado => ({ dia: p.dia, minutos, etapas: [...etapas, ...puladas].map((e) => ({ id: e.id, minutos: e.minutos })), puladas: puladas.map((e) => e.id) });

/** Dias com estudo entre os dias planejados, nas ultimas quatro semanas. Nada zera e folga nao conta. */
export function constancia(provas: Lida[], g: Geral[], agora: Date): { cumpridos: number; planejados: number } | null {
  const rotinas = novos(g, "rotina"); if (!rotinas.length) return null;
  const marcas = new Map(novos(g, "feita").map((e) => [`${e.corpo.dia} ${e.corpo.etapa}`, e.corpo as Feita])), com = new Set<string>([...marcas.values()].filter((f) => f.feita).map((f) => f.dia)); // vale a ultima marca: desfazer desfaz
  for (const p of provas) for (const e of p.eventos) if (e.tipo === "resposta" || e.tipo === "revisao") com.add(dia(e.criadoEm));
  for (const e of novos(g, "cartao")) com.add(dia(e.criadoEm));
  const hoje = dia(agora), inicio = dia(rotinas[0].criadoEm); let cumpridos = 0, planejados = 0;
  for (let n = 27; n >= 0; n--) {
    const d = dia(agora, -n); if (d < inicio) continue;
    const r = [...rotinas].reverse().find((x) => dia(x.criadoEm) <= d); if (!r?.corpo.dias.includes(new Date(d + "T12:00").getDay())) continue;
    if (d === hoje && !com.has(d)) continue; // o dia de hoje ainda nao acabou
    planejados++; if (com.has(d)) cumpridos++;
  }
  return planejados ? { cumpridos, planejados } : null;
}
