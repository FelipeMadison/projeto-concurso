// Regras sem tela: ler o caderno, guardar respostas e montar o arquivo de volta.
export const MAX_BYTES = 5_000_000, MAX_ITENS = 5000;
export const chave = (caderno, numero) => `${caderno} ${numero}`;

const texto = (x) => typeof x === "string" && x.trim() !== "";

/** Le o JSON do caderno fixo. O campo `questoes` (enunciados) e opcional. */
export function lerCaderno(conteudo) {
  let x;
  try { x = JSON.parse(conteudo); } catch { throw new Error("O arquivo está incompleto ou com erro."); }
  if (x?.tipo !== "caderno-fixo" || !texto(x.id) || !texto(x.nome) || !Array.isArray(x.itens)) throw new Error("Este arquivo não é um caderno exportado pelo aplicativo.");
  const itens = new Map();
  for (const i of x.itens) if (Array.isArray(i) && texto(i[0]) && Number.isInteger(i[1]) && i[1] > 0) itens.set(chave(i[0], i[1]), [i[0], i[1]]);
  if (!itens.size) throw new Error("Este caderno não tem questões.");
  const questoes = {};
  for (const q of Array.isArray(x.questoes) ? x.questoes : []) {
    const k = chave(q?.caderno, q?.numero);
    if (!itens.has(k) || !texto(q.enunciado)) continue;
    const alternativas = Array.isArray(q.alternativas) ? q.alternativas.filter(texto).slice(0, 5) : [];
    const extra = (v) => (texto(v) ? v : null);
    questoes[k] = { enunciado: q.enunciado, alternativas, gabarito: /^[A-E]$/.test(q.gabarito) ? q.gabarito : null,
      materia: extra(q.materia), assunto: extra(q.assunto), apoio: extra(q.apoio), ce: q.ce === true, figura: q.figura === true };
  }
  return { id: x.id.slice(0, 80), nome: x.nome.trim().slice(0, 120), itens: [...itens.values()].slice(0, MAX_ITENS), questoes };
}

/** Alternativas da tela: certo/errado, as do texto, ou letras A a E quando so ha a referencia. */
export function opcoes(q) {
  if (q?.ce) return [["C", "Certo"], ["E", "Errado"]];
  if (q?.alternativas.length) return q.alternativas.map((t, i) => ["ABCDE"[i], t]);
  if (q && (q.gabarito === "C" || q.gabarito === "E")) return [["C", "Certo"], ["E", "Errado"]];
  return [..."ABCDE"].map((l) => [l, ""]);
}

export const responder = (q, marcada, agora) => ({ marcada, acerto: q?.gabarito ? marcada === q.gabarito : null, em: agora });

export function placar(c, respostas) {
  const feitas = c.itens.flatMap(([a, n]) => respostas[chave(a, n)] ?? []);
  return { total: c.itens.length, feitas: feitas.length, certas: feitas.filter((r) => r.acerto === true).length, erradas: feitas.filter((r) => r.acerto === false).length };
}

export function exportar(c, respostas, agora) {
  const lista = c.itens.flatMap(([caderno, numero]) => { const r = respostas[chave(caderno, numero)]; return r ? [{ caderno, numero, ...r }] : []; });
  return JSON.stringify({ tipo: "respostas-caderno", versao: 1, exportadoEm: agora, caderno: { id: c.id, nome: c.nome }, respostas: lista }, null, 2);
}

export const DEMO = JSON.stringify({
  tipo: "caderno-fixo", id: "demonstracao", nome: "Demonstração", itens: [["demo", 1], ["demo", 2], ["demo", 3]],
  questoes: [
    { caderno: "demo", numero: 1, gabarito: "D", enunciado: "Qual destes princípios NÃO está expresso no caput do art. 37 da Constituição Federal?", alternativas: ["Legalidade", "Impessoalidade", "Moralidade", "Proporcionalidade", "Eficiência"] },
    { caderno: "demo", numero: 2, gabarito: "B", enunciado: "Quanto é 15% de 240?", alternativas: ["24", "36", "38", "42", "48"] },
    { caderno: "demo", numero: 3, gabarito: "A", enunciado: "Na maioria dos editores de texto no Windows, qual atalho desfaz a última ação?", alternativas: ["Ctrl+Z", "Ctrl+Y", "Ctrl+X", "Ctrl+D", "Ctrl+U"] },
  ],
});
