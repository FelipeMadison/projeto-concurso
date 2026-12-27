/** O que identifica o registro: a gravacao certa seguinte com a mesma identidade resolve a que falhou. */
export const identidade = (corpo: unknown) => { const c = (corpo ?? {}) as Record<string, unknown>; return JSON.stringify(["redacao", "id", "cartao", "caderno", "questao", "nome", "materia", "topico", "edital", "etapa", "dia", "item"].map((k) => c[k] ?? null)); };

/** Gravacoes em curso e as que falharam. `chave` nula: acao que a pessoa repete se quiser, sem ficar pendente. */
export function gravacoes(prazo = 4000) {
  const voo = new Set<Promise<unknown>>(), falhas = new Set<string>(); let fechado = false;
  const grava = <T,>(chave: string | null, fazer: () => Promise<T>): Promise<T> => {
    if (fechado) { if (chave !== null) falhas.add(chave); return Promise.reject("O aplicativo está fechando para atualizar. Nada novo é gravado agora."); }
    const p = fazer(); voo.add(p);
    p.then(() => { voo.delete(p); if (chave !== null) falhas.delete(chave); }, () => { voo.delete(p); if (chave !== null) falhas.add(chave); });
    return p;
  };
  /** Espera o que esta sendo gravado. Falso quando algo falhou ou demorou. */
  const tudoGravado = async () => { let ok = true; const fim = Date.now() + prazo; while (voo.size) { if (Date.now() >= fim) return false; let t: ReturnType<typeof setTimeout> | undefined; const r = await Promise.race([Promise.allSettled([...voo]), new Promise<null>((s) => { t = setTimeout(() => s(null), fim - Date.now()); })]); clearTimeout(t); if (r?.some((x) => x.status === "rejected")) ok = false; } return ok; };
  /** Antes de instalar: nada em curso nem pendente, e dai em diante nada novo. */
  const fechar = async () => { if (!(await tudoGravado()) || falhas.size) return false; fechado = true; return true; };
  return { grava, tudoGravado, fechar, abrir: () => { fechado = false; } };
}
