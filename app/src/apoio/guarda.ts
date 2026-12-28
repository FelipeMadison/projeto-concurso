import { useCallback, useSyncExternalStore } from "react";
import { lerMeus } from "../nucleo/meusCartoes.ts";
import { lerRevisoes, paraAgenda } from "../nucleo/preferencias.ts";

const ouvintes = new Set<() => void>(), avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
export const lerGuardado = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
/** Falha (sem espaco) sobe para a tela avisar: nada aqui finge que guardou. */
export function guardar(chave: string, valor: unknown) { localStorage.setItem(chave, JSON.stringify(valor)); avisar(); }
/** Valor guardado neste computador, relido quando muda. */
export function useGuardado<T>(chave: string, ler: (texto: string | null) => T): [T, (v: T) => void] {
  const texto = useSyncExternalStore(assinar, () => lerGuardado(chave));
  return [ler(texto), useCallback((v: T) => guardar(chave, v), [chave])];
}
export const agendamento = () => paraAgenda(lerRevisoes(lerGuardado("revisoes")));
/** `agendamento` mais os cartoes proprios que ainda nao foram vistos: eles entram na fila de hoje. */
export function ajustesDoDia(vistos: ReadonlyMap<string, unknown>) {
  return { ...agendamento(), novos: lerMeus(lerGuardado("cartoes-meus")).filter((c) => !vistos.has(c.id)).length };
}
