/** Caderno fixo: lista congelada de questoes [caderno, numero], guardada em "cadernos-fixos". */
export type ItemFixo = [string, number];
export type CadernoFixo = { id: string; nome: string; itens: ItemFixo[] };
export const MAX_ITENS = 5000, MAX_CADERNOS = 100;

const item = (x: unknown): x is ItemFixo => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && x[0].length > 0 && x[0].length <= 80 && Number.isInteger(x[1]) && x[1] > 0;

/** Valida um caderno vindo do armazenamento ou de um arquivo. */
function validar(x: unknown): CadernoFixo | null {
  const c = x as Partial<CadernoFixo> | null;
  if (!c || typeof c.id !== "string" || !c.id || typeof c.nome !== "string" || !c.nome.trim() || !Array.isArray(c.itens)) return null;
  return criar(c.id, c.nome, c.itens.filter(item));
}

export function criar(id: string, nome: string, itens: ItemFixo[]): CadernoFixo {
  const unicos = new Map(itens.map((x) => [`${x[0]} ${x[1]}`, [x[0], x[1]] as ItemFixo]));
  return { id, nome: nome.trim().slice(0, 120), itens: [...unicos.values()].slice(0, MAX_ITENS) };
}

export function lerCadernos(texto: string | null): CadernoFixo[] {
  try { const x: unknown = JSON.parse(texto ?? "[]"); return Array.isArray(x) ? x.flatMap((c) => validar(c) ?? []).slice(0, MAX_CADERNOS) : []; } catch { return []; }
}

export function mover(c: CadernoFixo, de: number, passo: -1 | 1): CadernoFixo {
  const para = de + passo; if (de < 0 || de >= c.itens.length || para < 0 || para >= c.itens.length) return c;
  const itens = [...c.itens]; [itens[de], itens[para]] = [itens[para], itens[de]]; return { ...c, itens };
}
export const remover = (c: CadernoFixo, i: number): CadernoFixo => ({ ...c, itens: c.itens.filter((_, k) => k !== i) });

/** `questoes` leva os textos para o celular; a importacao no computador so usa a lista. */
export const exportar = (c: CadernoFixo, questoes?: unknown[]) => JSON.stringify({ tipo: "caderno-fixo", ...c, questoes }, null, 2);

/** Devolve o caderno do arquivo, com identificador novo para nao sobrescrever nenhum. */
export function importar(texto: string, id: string): CadernoFixo {
  let x: unknown; try { x = JSON.parse(texto); } catch { throw new Error("O arquivo está incompleto ou com erro."); }
  const c = (x as { tipo?: unknown } | null)?.tipo === "caderno-fixo" ? validar({ ...(x as object), id }) : null;
  if (!c || !c.itens.length) throw new Error("Este arquivo não é um caderno exportado pelo aplicativo.");
  return c;
}
