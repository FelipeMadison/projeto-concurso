import type { Geral } from "./tipos.ts";

/** Dados que moram no localStorage e tambem vao para o banco cifrado, para entrar na copia `.concurso`. */
export const SINCRONIZADAS = ["revisoes", "fsrs-notas", "cartoes-progresso", "simulado-modelos", "cartoes-meus", "ciclo", "lei-notas", "simulado-regras", "tema", "letra", "cadernos-fixos"];
/** Guardadas como texto puro, sem JSON. */
const CRUAS = ["tema", "letra"];
export type Armazem = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export type EstadoLocal = { chave: string; valor: unknown };
/** Marca do que ainda nao chegou ao banco: o que esta aqui vale mais que o banco. */
const PENDENTE = "pendente:";

export function estadoLocal(armazem: () => Armazem, enviar: (corpo: EstadoLocal) => Promise<unknown>) {
  const filas = new Map<string, Promise<void>>();
  /** Uma gravacao por vez em cada chave, sempre com o valor mais novo. Recusa fica calada e pendente. */
  const mandar = (chave: string) => {
    const p = (filas.get(chave) ?? Promise.resolve()).then(async () => {
      try {
        const a = armazem(), texto = a.getItem(chave);
        if (texto === null || a.getItem(PENDENTE + chave) === null) return;
        await enviar({ chave, valor: CRUAS.includes(chave) ? texto : JSON.parse(texto) });
        if (a.getItem(chave) === texto) a.removeItem(PENDENTE + chave);
      } catch { /* backend antigo, modo web ou teste: o valor segue neste computador */ }
    });
    filas.set(chave, p); return p;
  };
  const registrar = (chave: string) => {
    if (!SINCRONIZADAS.includes(chave)) return Promise.resolve();
    try { armazem().setItem(PENDENTE + chave, "1"); } catch { return Promise.resolve(); }
    return mandar(chave);
  };
  /** Na abertura e depois de restaurar uma copia: traz o ultimo registro de cada chave. O que so existe aqui segue para o banco. */
  const hidratar = (gerais: readonly Geral[]) => {
    const ultimos = new Map<string, { seq: number; valor: unknown }>();
    for (const g of gerais) if (g.tipo === "estado_local" && g.seq >= (ultimos.get(g.corpo.chave)?.seq ?? -Infinity)) ultimos.set(g.corpo.chave, { seq: g.seq, valor: g.corpo.valor });
    return Promise.all(SINCRONIZADAS.map((chave) => {
      try {
        const a = armazem(), u = ultimos.get(chave);
        if (a.getItem(PENDENTE + chave) !== null) return mandar(chave);
        if (u) a.setItem(chave, CRUAS.includes(chave) ? String(u.valor) : JSON.stringify(u.valor)); else if (a.getItem(chave) !== null) return registrar(chave);
      } catch { /* sem armazenamento: nao ha o que trazer */ }
      return Promise.resolve();
    }));
  };
  return { registrar, hidratar };
}
