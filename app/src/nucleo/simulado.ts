/** Correcao de simulado por blocos: peso, desconto e nota minima por bloco e no total, como nos editais. */
/** `certo` e `erro` no bloco substituem os da regra so naquele bloco. */
export type Bloco = { nome: string; de: number; ate: number; peso: number; minimo: number; certo?: number; erro?: number };
/** `certo` e `erro` sao pontos por questao antes do peso (erro e o desconto, informado positivo). Minimos em % do total possivel. */
export type Regra = { nome: string; blocos: Bloco[]; certo: number; erro: number; anulada: "ponto" | "fora"; minimoGeral: number };
export type Corrigivel = { questao: number; situacao: "acerto" | "erro" | "branco" | "anulada" };
export type Nota = { nome: string; certas: number; erradas: number; brancos: number; anuladas: number; pontos: number; maximo: number; percentual: number; minimo: number; aprovado: boolean };
export type Resultado = { blocos: Nota[]; geral: Nota; aprovado: boolean; motivos: string[]; fora: number };

function nota(nome: string, itens: Corrigivel[], r: Regra, peso: number, minimo: number, certo = r.certo, erro = r.erro): Nota {
  const q = { acerto: 0, erro: 0, branco: 0, anulada: 0 };
  for (const i of itens) q[i.situacao]++;
  const contaAnulada = r.anulada === "ponto" ? q.anulada : 0;
  const pontos = (q.acerto + contaAnulada) * certo * peso - q.erro * erro * peso, maximo = (q.acerto + q.erro + q.branco + contaAnulada) * certo * peso;
  const percentual = maximo ? Math.max(0, pontos / maximo) * 100 : 0;
  return { nome, certas: q.acerto, erradas: q.erro, brancos: q.branco, anuladas: q.anulada, pontos, maximo, percentual, minimo, aprovado: maximo > 0 ? percentual + 1e-9 >= minimo : minimo === 0 };
}

export function corrigirSimulado(r: Regra, itens: Corrigivel[]): Resultado {
  const usados = new Set<number>();
  const blocos = r.blocos.map((b) => {
    const meus = itens.filter((i) => i.questao >= b.de && i.questao <= b.ate && !usados.has(i.questao));
    for (const i of meus) usados.add(i.questao);
    return nota(b.nome, meus, r, b.peso, b.minimo, b.certo, b.erro);
  });
  const soma = (k: "certas" | "erradas" | "brancos" | "anuladas" | "pontos" | "maximo") => blocos.reduce((n, b) => n + b[k], 0);
  const maximo = soma("maximo"), pontos = soma("pontos"), percentual = maximo ? Math.max(0, pontos / maximo) * 100 : 0;
  const geral: Nota = { nome: "Total", certas: soma("certas"), erradas: soma("erradas"), brancos: soma("brancos"), anuladas: soma("anuladas"), pontos, maximo, percentual, minimo: r.minimoGeral, aprovado: maximo > 0 && percentual + 1e-9 >= r.minimoGeral };
  const motivos = [...blocos.filter((b) => !b.aprovado).map((b) => `${b.nome}: abaixo do mínimo de ${b.minimo}%`), ...(geral.aprovado ? [] : [`Total: abaixo do mínimo de ${r.minimoGeral}%`])];
  return { blocos, geral, aprovado: !motivos.length, motivos, fora: itens.length - usados.size };
}

/** Problema que impede corrigir, ou null. */
export function problema(r: Regra): string | null {
  if (!r.blocos.length) return "Inclua ao menos um bloco.";
  if (!(r.certo > 0)) return "O acerto precisa valer pontos.";
  if (r.erro < 0) return "Informe o desconto como número positivo.";
  const l = [...r.blocos].sort((a, b) => a.de - b.de);
  for (const [i, b] of l.entries()) {
    if (!b.nome.trim()) return "Dê nome a todos os blocos.";
    if (!(b.de >= 1 && b.ate >= b.de)) return `Confira as questões do bloco ${b.nome}.`;
    if (b.certo !== undefined && !(b.certo > 0)) return `No bloco ${b.nome}, o acerto precisa valer pontos.`;
    if (b.erro !== undefined && !(b.erro >= 0)) return `No bloco ${b.nome}, informe o desconto como número positivo.`;
    if (!(b.peso > 0)) return `O peso do bloco ${b.nome} precisa ser maior que zero.`;
    if (i && b.de <= l[i - 1].ate) return `Os blocos ${l[i - 1].nome} e ${b.nome} repetem questões.`;
  }
  return null;
}

export type Modelo = "basicos" | "certoErrado" | "unico";
export function modelo(tipo: Modelo, quantidade: number): Regra {
  const meio = Math.max(1, Math.round(quantidade * 0.4));
  const dois = quantidade > 1 ? [{ nome: "Conhecimentos básicos", de: 1, ate: meio, peso: 1, minimo: 40 }, { nome: "Conhecimentos específicos", de: meio + 1, ate: quantidade, peso: 2, minimo: 50 }] : [{ nome: "Prova", de: 1, ate: quantidade, peso: 1, minimo: 0 }];
  if (tipo === "unico") return { nome: "Bloco único", blocos: [{ nome: "Prova", de: 1, ate: quantidade, peso: 1, minimo: 0 }], certo: 1, erro: 0, anulada: "ponto", minimoGeral: 50 };
  if (tipo === "certoErrado") return { nome: "Certo ou errado (um erro anula um acerto)", blocos: dois.map((b) => ({ ...b, peso: 1, minimo: 0 })), certo: 1, erro: 1, anulada: "ponto", minimoGeral: 40 };
  return { nome: "Básicos e específicos", blocos: dois, certo: 1, erro: 0, anulada: "ponto", minimoGeral: 50 };
}

/** Modelos de edital salvos pela pessoa. O nome identifica; os blocos contam a partir da questao 1 da prova. */
export const MAX_MODELOS = 30;
export function lerModelos(texto: string | null): Regra[] {
  try {
    const x = JSON.parse(texto ?? "[]");
    return Array.isArray(x) ? (x as Regra[]).filter((m) => typeof m?.nome === "string" && Array.isArray(m.blocos) && m.blocos.every((b) => typeof b?.nome === "string") && !problema(m)) : [];
  } catch { return []; }
}
const deslocar = (r: Regra, d: number): Regra => ({ ...r, blocos: r.blocos.map((b) => ({ ...b, de: b.de + d, ate: b.ate + d })) });
/** Salvar com um nome que ja existe substitui o modelo. `primeira` e o numero impresso da primeira questao da prova. */
export function salvarModelo(lista: Regra[], nome: string, r: Regra, primeira: number): Regra[] {
  const n = nome.trim().slice(0, 60);
  return [...lista.filter((m) => m.nome !== n), { ...deslocar(r, 1 - primeira), nome: n }].slice(-MAX_MODELOS);
}
export const aplicarModelo = (m: Regra, primeira: number): Regra => deslocar(m, primeira - 1);
