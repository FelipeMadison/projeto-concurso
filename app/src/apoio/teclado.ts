import { useEffect } from "react";
/** Atalhos nas telas com uma questao abaixo da outra: J e K trocam de questao, as letras (ou 1 a 5) escolhem, Enter responde, F marca favorita, ? mostra a ajuda.
 *  Usa os mesmos botoes da tela, entao nada passa por cima das regras deles. */
export function useTeclado() {
  useEffect(() => {
    const ativa = () => { const a = document.activeElement?.closest<HTMLElement>("article.q"); if (a) return a; const l = [...document.querySelectorAll<HTMLElement>("article.q")]; return l.find((x) => x.getBoundingClientRect().bottom > innerHeight * 0.3) ?? null; };
    const f = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (e.ctrlKey || e.altKey || e.metaKey || e.defaultPrevented || document.querySelector("dialog[open]") || t.closest("textarea, select, .caixa, .menu, input:not([type=radio])")) return;
      const k = e.key.toLowerCase();
      if (k === "/") { const b = document.querySelector<HTMLInputElement>(".busca input"); if (b) { e.preventDefault(); b.focus(); } return; }
      if (k === "?") { const b = document.querySelector<HTMLButtonElement>("[data-atalhos]"); if (b) { e.preventDefault(); b.click(); } return; }
      const q = ativa(); if (!q) return;
      if (k === "f") { const b = q.querySelector<HTMLButtonElement>(".favorita"); if (b) { e.preventDefault(); b.click(); } return; }
      if (k === "j" || k === "k") { const l = [...document.querySelectorAll<HTMLElement>("article.q")], i = l.indexOf(q), dentro = q.contains(document.activeElement), n = dentro ? l[i + (k === "j" ? 1 : -1)] : q; if (n) { e.preventDefault(); n.focus({ preventScroll: true }); n.scrollIntoView({ block: "start" }); } return; }
      if (k === "enter") { if (t.closest("button, summary, a")) return; const b = q.querySelector<HTMLButtonElement>(".q-baixo .principal:not(:disabled)"); if (b) { e.preventDefault(); b.click(); } return; }
      const i = "12345".indexOf(k), op = [...q.querySelectorAll<HTMLInputElement>(".alternativas:not(:disabled) input")], r = k.length !== 1 ? undefined : i >= 0 ? op[i] : op.find((x) => x.value.toLowerCase() === k);
      if (r) { e.preventDefault(); r.click(); r.focus({ preventScroll: true }); }
    };
    addEventListener("keydown", f); return () => removeEventListener("keydown", f);
  }, []);
}
