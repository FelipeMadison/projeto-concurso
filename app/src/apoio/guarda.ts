import { useCallback, useSyncExternalStore } from "react";
import { api } from "./api.ts";
import { estadoLocal } from "../nucleo/estadoLocal.ts";
import type { Geral } from "../nucleo/tipos.ts";
import { lerImportados } from "../nucleo/cartoes.ts";
import { lerMeus } from "../nucleo/meusCartoes.ts";
import { lerNotasFsrs, lerRevisoes, paraAgenda } from "../nucleo/preferencias.ts";

const ouvintes = new Set<() => void>(), avisar = () => ouvintes.forEach((f) => f());
const assinar = (f: () => void) => { ouvintes.add(f); return () => { ouvintes.delete(f); }; };
/** Para quem grava direto no localStorage (tema e letra). */
export const sincronizar = (chave: string) => void banco.registrar(chave);
export const lerGuardado = (chave: string) => { try { return localStorage.getItem(chave); } catch { return null; } };
const banco = estadoLocal(() => localStorage, api.guardarEstado);
/** Traz do banco o que veio de outro computador e manda o que so existe neste. */
export function hidratarGuardado(gerais: readonly Geral[]) { void banco.hidratar(gerais); avisar(); }
/** Falha (sem espaco) sobe para a tela avisar: nada aqui finge que guardou. */
export function guardar(chave: string, valor: unknown) { localStorage.setItem(chave, JSON.stringify(valor)); avisar(); void banco.registrar(chave); }
/** Valor guardado neste computador, relido quando muda. */
export function useGuardado<T>(chave: string, ler: (texto: string | null) => T): [T, (v: T) => void] {
  const texto = useSyncExternalStore(assinar, () => lerGuardado(chave));
  return [ler(texto), useCallback((v: T) => guardar(chave, v), [chave])];
}
export const agendamento = () => ({ ...paraAgenda(lerRevisoes(lerGuardado("revisoes"))), notas: lerNotasFsrs(lerGuardado("fsrs-notas")), importados: lerImportados(lerGuardado("cartoes-progresso")) });
/** `agendamento` mais os cartoes proprios que ainda nao foram vistos: eles entram na fila de hoje. */
export function ajustesDoDia(vistos: ReadonlyMap<string, unknown>) {
  return { ...agendamento(), novos: lerMeus(lerGuardado("cartoes-meus")).filter((c) => !vistos.has(c.id)).length };
}
