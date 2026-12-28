import { useEffect, useRef, useState } from "react";
import { useGuardado } from "../apoio/guarda.ts";
import { comCartao, daQuestao, lerMeus, normalizar, novoId, rascunho, SEM_MATERIA } from "../nucleo/meusCartoes.ts";
import type { Texto } from "../nucleo/tipos.ts";

type Props = { t?: Texto; caderno: string; questao: number; gabarito: string | null; materia?: string; topico?: string; className?: string };

/** Um clique na questao errada abre o cartao ja preenchido; a ligacao com a questao impede duplicar. */
export function VirarCartao(p: Props) {
  const [meus, gravar] = useGuardado("cartoes-meus", lerMeus), [aberto, setAberto] = useState(false), ja = daQuestao(meus, p.caderno, p.questao);
  return <>
    <button type="button" className={p.className ?? "discreto"} onClick={() => setAberto(true)}>{ja ? "Editar cartão" : "Virar cartão"}</button>
    {aberto && <Editor {...p} inicial={ja} fechar={() => setAberto(false)} salvar={(c) => gravar(comCartao(meus, c))} />}
  </>;
}

type Inicial = ReturnType<typeof daQuestao>;
function Editor({ t, caderno, questao, gabarito, materia, topico, inicial, fechar, salvar }: Props & { inicial: Inicial; fechar: () => void; salvar: (c: NonNullable<Inicial>) => void }) {
  const caixa = useRef<HTMLDialogElement>(null), [r] = useState(() => inicial ?? { ...rascunho({ enunciado: t?.enunciado, alternativas: t?.alternativas, gabarito, ce: t?.ce }, questao), nota: "", materia: materia ?? t?.materia ?? "", topico: topico ?? t?.topico ?? t?.assunto ?? "" }), [erro, setErro] = useState("");
  useEffect(() => { caixa.current?.showModal(); }, []);
  return <dialog ref={caixa} className="janela" aria-label="Cartão desta questão" onClose={fechar}>
    <form className="novo" onSubmit={(e) => {
      e.preventDefault(); const f = new FormData(e.currentTarget), campo = (n: string) => String(f.get(n) ?? "");
      const c = normalizar({ id: inicial?.id ?? novoId(), frente: campo("frente"), verso: campo("verso"), nota: campo("nota"), materia: campo("materia"), topico: r.topico ?? "", caderno, questao });
      if (!c) { setErro("Preencha a frente e a resposta."); return; }
      try { salvar(c); caixa.current?.close(); } catch { setErro("Não foi possível guardar: o espaço deste computador para o aplicativo está cheio."); }
    }}>
      <h2>Cartão desta questão</h2>
      <label>Frente<textarea name="frente" required rows={4} maxLength={4000} defaultValue={r.frente} autoFocus /></label>
      <label>Resposta<textarea name="verso" required rows={3} maxLength={4000} defaultValue={r.verso} /></label>
      <label>Minha anotação (opcional)<textarea name="nota" rows={2} maxLength={4000} defaultValue={r.nota} /></label>
      <label>Matéria<input name="materia" maxLength={120} defaultValue={r.materia === SEM_MATERIA ? "" : r.materia} /></label>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={() => caixa.current?.close()}>Cancelar</button><button className="principal">Guardar cartão</button></div>
    </form>
  </dialog>;
}
