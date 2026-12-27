import { useEffect, useRef, useState } from "react";
import { igual } from "../nucleo/materias.ts";

const MOSTRA = 200;
/** Filtro com varias escolhas e busca. Fecha com Esc, clicando fora ou saindo com Tab. */
export function Escolha({ nome, opcoes, marcados, mudar }: { nome: string; opcoes: () => [string, number][]; marcados: string[]; mudar: (l: string[]) => void }) {
  const [aberto, setAberto] = useState(false), [busca, setBusca] = useState(""), caixa = useRef<HTMLDivElement>(null), botao = useRef<HTMLButtonElement>(null);
  const [direita, setDireita] = useState(false); // perto da borda, a caixa abre para o outro lado
  useEffect(() => { if (!aberto) return; const f = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); }; addEventListener("pointerdown", f); return () => removeEventListener("pointerdown", f); }, [aberto]);
  const m = new Set(marcados.map(igual)), todas = aberto ? opcoes() : [], alvo = igual(busca).split(" "), l = todas.filter(([v]) => { const k = igual(v); return alvo.every((x) => k.includes(x)); }).sort((a, b) => Number(m.has(igual(b[0]))) - Number(m.has(igual(a[0]))));
  return (
    <div className="filtro" ref={caixa} onKeyDown={(e) => { if (e.key === "Escape" && aberto) { e.stopPropagation(); setAberto(false); botao.current?.focus(); } }} onBlur={(e) => { if (e.relatedTarget && !caixa.current?.contains(e.relatedTarget as Node)) setAberto(false); }}>
      <button ref={botao} type="button" className={marcados.length ? "com" : ""} aria-expanded={aberto} onClick={() => { setBusca(""); setDireita((caixa.current?.getBoundingClientRect().left ?? 0) + 400 > innerWidth); setAberto(!aberto); }}><span>{nome}</span>{marcados.length > 0 && <b aria-label={`${marcados.length} escolhidos`}>{marcados.length}</b>}</button>
      {aberto && <div className={direita ? "caixa direita" : "caixa"} role="group" aria-label={nome}>
        {todas.length > 8 && <input type="search" autoFocus value={busca} placeholder={`Procurar em ${nome.toLowerCase()}`} aria-label={`Procurar em ${nome.toLowerCase()}`} onChange={(e) => setBusca(e.target.value)} />}
        <ul>{l.slice(0, MOSTRA).map(([v, n]) => <li key={v}><label><input type="checkbox" checked={m.has(igual(v))} onChange={(e) => mudar(e.target.checked ? [...marcados, v] : marcados.filter((x) => igual(x) !== igual(v)))} /><span>{v}</span><small>{n.toLocaleString("pt-BR")}</small></label></li>)}</ul>
        {!l.length && <p className="suave menor">Nada com esse nome.</p>}{l.length > MOSTRA && <p className="suave menor">Escreva para achar as outras {(l.length - MOSTRA).toLocaleString("pt-BR")}.</p>}
      </div>}
    </div>
  );
}
