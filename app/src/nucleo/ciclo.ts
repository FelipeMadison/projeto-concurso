/** Ciclo de estudos: materias em rodizio conforme o peso, sem dia marcado. Quem para hoje continua de onde parou, sem divida. */
import { dia } from "./revisao.ts";
export type ItemCiclo = { materia: string; peso: number };
export type Registro = { id: string; quando: string; materia: string; minutos: number; tipo: "teoria" | "leitura" | "questoes" | "outro"; origem: "sessao" | "manual" };
export type Foco = { materia: string; inicio: number | null; acumulado: number; modo: "pomodoro" | "cronometro"; duracao: number; tipo: Registro["tipo"] };
export type Ciclo = { itens: ItemCiclo[]; bloco: number; posicao: number; feito: number; registros: Registro[]; foco: Foco | null };
export const CICLO_VAZIO: Ciclo = { itens: [], bloco: 50, posicao: 0, feito: 0, registros: [], foco: null };

const inteiro = (v: unknown, min: number, max: number, padrao: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(min, Math.round(v))) : padrao);
export function lerCiclo(texto: string | null): Ciclo {
  try {
    const x = JSON.parse(texto ?? "null");
    if (!x) return CICLO_VAZIO;
    return { itens: (Array.isArray(x.itens) ? x.itens : []).filter((i: ItemCiclo) => i && typeof i.materia === "string" && i.materia).map((i: ItemCiclo) => ({ materia: i.materia, peso: inteiro(i.peso, 1, 10, 1) })),
      bloco: inteiro(x.bloco, 10, 180, 50), posicao: inteiro(x.posicao, 0, 1e9, 0), feito: inteiro(x.feito, 0, 180, 0), registros: Array.isArray(x.registros) ? x.registros : [], foco: x.foco ?? null };
  } catch { return CICLO_VAZIO; }
}

/** Uma volta do ciclo: cada materia aparece `peso` vezes, espalhada (rodizio ponderado suave). */
export function sequencia(itens: ItemCiclo[]): string[] {
  const total = itens.reduce((n, i) => n + i.peso, 0), atual = itens.map(() => 0), s: string[] = [];
  for (let n = 0; n < total; n++) {
    let melhor = 0;
    itens.forEach((it, i) => { atual[i] += it.peso; if (atual[i] > atual[melhor]) melhor = i; });
    atual[melhor] -= total; s.push(itens[melhor].materia);
  }
  return s;
}
export const proximas = (c: Ciclo, quantas = 5) => { const s = sequencia(c.itens); return s.length ? Array.from({ length: Math.min(quantas, s.length) }, (_, i) => s[(c.posicao + i) % s.length]) : []; };

/** Minutos ja contados na sessao aberta; o relogio do sistema manda, entao fechar o app nao perde nada. */
export const decorrido = (f: Foco, agora: number) => f.acumulado + (f.inicio === null ? 0 : Math.max(0, agora - f.inicio));

/** Soma as horas; se era a materia da vez, o tempo conta para o bloco dela e o ciclo anda quando ele fecha. */
export function registrar(c: Ciclo, r: Registro): Ciclo {
  if (r.minutos < 1) return c;
  const registros = [...c.registros, r];
  if (proximas(c, 1)[0] !== r.materia) return { ...c, registros };
  // o que passa do bloco nao se perde: fecha quantos blocos couberem
  const total = c.feito + r.minutos, blocos = Math.floor(total / c.bloco);
  return { ...c, registros, posicao: c.posicao + blocos, feito: total - blocos * c.bloco };
}
/** Pontos de partida para quem ainda nao tem edital; os nomes sao os do acervo. */
export const MODELOS: { nome: string; itens: ItemCiclo[] }[] = ([
  ["Área Administrativa", "Língua Portuguesa*3|Direito Administrativo*2|Direito Constitucional*2|Administração Pública*2|Raciocínio Lógico|Informática"],
  ["Tribunais/Direito", "Língua Portuguesa*3|Direito Constitucional*3|Direito Administrativo*3|Direito Civil*2|Direito Processual Civil*2|Direito Penal|Direito Processual Penal"],
  ["Fiscal/Controle", "Direito Tributário*3|Contabilidade Geral*3|Auditoria*2|Controle Externo*2|Administração Financeira e Orçamentária*2|Língua Portuguesa*2|Direito Administrativo"],
  ["TI", "Desenvolvimento de Software*3|Banco de Dados*2|Redes de Computadores*2|Segurança da Informação*2|Infraestrutura de TI|Governança de TI|Língua Portuguesa*2"],
] as const).map(([nome, l]) => ({ nome, itens: l.split("|").map((x) => { const [materia, peso] = x.split("*"); return { materia, peso: Number(peso ?? 1) }; }) }));
export const pular = (c: Ciclo): Ciclo => ({ ...c, posicao: c.posicao + 1, feito: 0 });

export function horas(registros: Registro[], desde = ""): { total: number; porMateria: [string, number][] } {
  const m = new Map<string, number>();
  for (const r of registros) if (!desde || dia(r.quando) >= desde) m.set(r.materia, (m.get(r.materia) ?? 0) + r.minutos);
  return { total: [...m.values()].reduce((a, b) => a + b, 0), porMateria: [...m].sort((a, b) => b[1] - a[1]) };
}
export const tempo = (minutos: number) => (minutos < 60 ? `${minutos} min` : `${Math.floor(minutos / 60)} h${minutos % 60 ? ` ${String(minutos % 60).padStart(2, "0")}` : ""}`);
