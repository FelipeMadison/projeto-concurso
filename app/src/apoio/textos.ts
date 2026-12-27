import { useEffect, useState } from "react";
import { api } from "./api.ts";
import type { Ref } from "../nucleo/tabela.ts";
import type { Texto } from "../nucleo/tipos.ts";

const guardados = new Map<string, Map<number, Texto>>(), soltos = new Map<string, Texto>();
export const esquecerTextos = () => { guardados.clear(); soltos.clear(); };
export const textosDe = (caderno: string) => guardados.get(caderno);
/** Enunciados de provas inteiras, lidos uma vez. */
export function useTextos(cadernos: string[]) {
  const [, setVez] = useState(0), [erro, setErro] = useState(""), k = [...new Set(cadernos)].sort().join();
  useEffect(() => { let vivo = true; setErro(""); for (const c of k ? k.split(",") : []) if (!guardados.has(c)) api.textos(c).then((l) => { guardados.set(c, new Map(l.map((t) => [t.questao, t]))); if (vivo) setVez((n) => n + 1); }, (e) => { if (vivo) setErro(String(e)); }); return () => { vivo = false; }; }, [k]);
  return { de: (c: string, q: number) => guardados.get(c)?.get(q), prontos: !k || k.split(",").every((c) => guardados.has(c)), erro };
}
/** Enunciados de questoes soltas. As do acervo vem uma a uma; as da pessoa, com a prova delas. */
export function useSoltos(refs: Ref[], doAcervo: (c: string) => boolean) {
  const minhas = refs.filter((r) => !doAcervo(r.c)), la = refs.filter((r) => doAcervo(r.c)), provas = useTextos(minhas.map((r) => r.c)), [, setVez] = useState(0), [erro, setErro] = useState(""), k = la.map((r) => `${r.c} ${r.q}`).join();
  useEffect(() => {
    let vivo = true; setErro(""); const pede = la.filter((r) => !soltos.has(`${r.c} ${r.q}`)); if (!pede.length) return;
    api.textosDe(pede.map((r) => [r.c, r.q])).then((l) => { const tela = new Set(la.map((r) => `${r.c} ${r.q}`)); if (soltos.size > 2000) for (const x of [...soltos.keys()]) if (!tela.has(x)) soltos.delete(x); l.forEach((t, i) => { if (t) soltos.set(`${pede[i].c} ${pede[i].q}`, t); }); if (vivo) setVez((n) => n + 1); }, (e) => { if (vivo) setErro(String(e)); });
    return () => { vivo = false; };
  }, [k]);
  return { de: (r: Ref) => soltos.get(`${r.c} ${r.q}`) ?? provas.de(r.c, r.q), erro: erro || provas.erro };
}
