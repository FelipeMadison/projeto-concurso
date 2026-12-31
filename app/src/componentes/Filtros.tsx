import { useEffect, useRef, useState } from "react";
import { igual, inteiro, mudarGrupo, type Grupo } from "../nucleo/materias.ts";

const MOSTRA = 200;
/** Filtro com varias escolhas e busca. Fecha com Esc, clicando fora ou saindo com Tab. Um grupo marca todas as opcoes dele de uma vez. */
export function Escolha({ nome, opcoes, marcados, mudar, grupos = [] }: { nome: string; grupos?: Grupo[]; opcoes: () => [string, number][]; marcados: string[]; mudar: (l: string[]) => void }) {
  const [aberto, setAberto] = useState(false), [busca, setBusca] = useState(""), caixa = useRef<HTMLDivElement>(null), botao = useRef<HTMLButtonElement>(null), entrada = useRef<HTMLInputElement>(null);
  const [recuo, setRecuo] = useState(0); // perto da borda, a caixa anda para a esquerda ate caber
  useEffect(() => { if (!aberto) return; const f = (e: PointerEvent) => { if (!caixa.current?.contains(e.target as Node)) setAberto(false); }; addEventListener("pointerdown", f); return () => removeEventListener("pointerdown", f); }, [aberto]);
  const m = new Set(marcados.map(igual)), todas = aberto ? opcoes() : [], alvo = igual(busca).split(" "), serve = (v: string) => { const k = igual(v); return alvo.every((x) => k.includes(x)); }, gs = aberto ? grupos.filter((g) => serve(g.nome) || g.itens.some(serve)) : [];
  const doGrupo = new Set(gs.filter((g) => serve(g.nome)).flatMap((g) => g.itens.map(igual))), soma = (g: Grupo) => { const s = new Set(g.itens.map(igual)); return todas.reduce((n, [v, q]) => n + (s.has(igual(v)) ? q : 0), 0); };
  const l = todas.filter(([v]) => serve(v) || doGrupo.has(igual(v))).sort((a, b) => Number(m.has(igual(b[0]))) - Number(m.has(igual(a[0]))));
  const marcar = (v: string, sim: boolean) => mudar(sim ? [...marcados, v] : marcados.filter((x) => igual(x) !== igual(v)));
  /** Enter na busca: o grupo so quando o nome dele casa; senao a primeira materia da lista. */
  const primeiro = () => { if (!busca.trim()) return; const g = gs.find((x) => serve(x.nome)); if (g) mudar(mudarGrupo(marcados, g, !inteiro(marcados, g))); else if (l.length) marcar(l[0][0], !m.has(igual(l[0][0]))); };
  const visiveis = l.slice(0, MOSTRA);
  const selecionarVisiveis = () => { mudar([...marcados, ...visiveis.map(([v]) => v).filter((v) => !m.has(igual(v)))]); entrada.current?.focus(); };
  /** Setas andam entre a busca e as caixas; Enter marca; Esc fecha. */
  const teclas = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && aberto) { e.preventDefault(); e.stopPropagation(); setAberto(false); botao.current?.focus(); return; }
    if (!aberto) return;
    const alvoTecla = e.target as HTMLInputElement, itens = [...(caixa.current?.querySelectorAll<HTMLInputElement>(".caixa li input") ?? [])], i = itens.indexOf(alvoTecla);
    if (e.key === "Enter" && i >= 0) { e.preventDefault(); alvoTecla.click(); return; }
    if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || !itens.length) return;
    e.preventDefault();
    const proximo = e.key === "ArrowDown" ? itens[Math.min(itens.length - 1, i + 1)] : i > 0 ? itens[i - 1] : i === 0 ? entrada.current ?? botao.current : itens[itens.length - 1];
    proximo?.focus(); proximo?.scrollIntoView?.({ block: "nearest" });
  };
  /** O marcado sobe para o topo; o foco acompanha o item. */
  const manter = (el: HTMLInputElement) => { if (document.activeElement === el) requestAnimationFrame(() => el.focus()); };
  return (
    <div className="filtro" ref={caixa} onKeyDown={teclas} onBlur={(e) => { const para = e.relatedTarget as Node | null; if (para && !caixa.current?.contains(para) && !para.contains(caixa.current)) setAberto(false); }}>
      <button ref={botao} type="button" className={marcados.length ? "com" : ""} aria-expanded={aberto} onClick={() => { setBusca(""); const tela = document.documentElement.clientWidth, x = caixa.current?.getBoundingClientRect().left ?? 0; setRecuo(Math.min(0, Math.max(16 - x, tela - 16 - Math.min(380, innerWidth - 64) - x))); setAberto(!aberto); }}><span>{nome}</span>{marcados.length > 0 && <b aria-label={`${marcados.length} escolhidos`}>{marcados.length}</b>}</button>
      {aberto && <div className="caixa" style={{ left: recuo }} role="group" aria-label={nome}>
        {(todas.length > 8 || marcados.length > 0) && <div className="caixa-topo">
          {todas.length > 8 && <input type="search" autoFocus value={busca} placeholder={`Procurar em ${nome.toLowerCase()}`} aria-label={`Procurar em ${nome.toLowerCase()}`} onChange={(e) => setBusca(e.target.value)} ref={entrada} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); primeiro(); } }} />}
          <div className="caixa-acoes"><small>{marcados.length ? `${marcados.length} ${marcados.length === 1 ? "marcado" : "marcados"}` : ""}</small>
            {!!busca.trim() && visiveis.length > 0 && <button type="button" className="discreto selecionar-visiveis" onClick={selecionarVisiveis}>Selecionar visíveis</button>}
            {marcados.length > 0 && <button type="button" className="discreto limpar-caixa" onClick={() => { mudar([]); (entrada.current ?? botao.current)?.focus(); }}>Limpar</button>}</div>
        </div>}
        <ul>{gs.map((g) => { const tudo = inteiro(marcados, g), parte = !tudo && g.itens.some((x) => m.has(igual(x))); return <li key={`g ${g.nome}`} className="grupo"><label><input type="checkbox" checked={tudo} ref={(e) => { if (e) e.indeterminate = parte; }} onChange={(e) => { manter(e.target); mudar(mudarGrupo(marcados, g, !tudo)); }} /><span>{g.nome}<em>{g.itens.length} matérias</em></span><small>{soma(g).toLocaleString("pt-BR")}</small></label></li>; })}{visiveis.map(([v, n]) => <li key={v} className={m.has(igual(v)) ? "marcado" : undefined}><label><input type="checkbox" checked={m.has(igual(v))} onChange={(e) => { manter(e.target); marcar(v, e.target.checked); }} /><span>{v}</span><small>{n.toLocaleString("pt-BR")}</small></label></li>)}</ul>
        {!l.length && !gs.length && <p className="suave menor">Nada com esse nome.</p>}{l.length > MOSTRA && <p className="suave menor">Escreva para achar as outras {(l.length - MOSTRA).toLocaleString("pt-BR")}.</p>}
      </div>}
    </div>
  );
}
