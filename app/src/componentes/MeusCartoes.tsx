import { useRef, useState } from "react";
import { agendamento, guardar, useGuardado } from "../apoio/guarda.ts";
import { agenda } from "../nucleo/cartoes.ts";
import type { Geral } from "../nucleo/tipos.ts";
import { exportarCartoes } from "../apoio/celular.ts";
import { baixar, exportar, lerArquivoAnki } from "../apoio/anki.ts";
import { estadoDe, importados, lerMeus, MAX_MEUS } from "../nucleo/meusCartoes.ts";

const nc = (n: number) => `${n} ${n === 1 ? "cartão" : "cartões"}`;

/** Cartoes proprios: ver, apagar e levar para o Anki ou trazer de la. */
export function MeusCartoes({ gerais = [] }: { gerais?: Geral[] }) {
  const [meus, gravar] = useGuardado("cartoes-meus", lerMeus), [aviso, setAviso] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), [ate, setAte] = useState(20), arquivo = useRef<HTMLInputElement>(null);
  const fazer = async (f: () => Promise<void>) => { setOcupado(true); setErro(""); setAviso(""); try { await f(); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } setOcupado(false); };
  const sair = (formato: "apkg" | "txt") => void fazer(async () => { const g = agendamento(), a = agenda(gerais, g.retencao, g.notas, g.importados); await exportar(meus.map((c) => ({ id: c.id, frente: c.frente, verso: c.nota ? `${c.verso}\n\n${c.nota}` : c.verso, baralho: c.materia, tags: [c.materia, ...(c.topico ? [`${c.materia}::${c.topico}`] : [])], estado: estadoDe(c.id, gerais, a.get(c.id)?.vence, g.notas, g.importados) })), formato); setAviso(`${nc(meus.length)} no arquivo meus-cartoes.${formato}, na pasta de downloads.`); });
  return <section className="cartao" aria-labelledby="t-meus"><h2 id="t-meus">Meus cartões</h2>
    <p className="suave">{meus.length ? `${nc(meus.length)} criados ou importados.` : "Você ainda não tem cartões próprios. Use “Virar cartão” numa questão errada ou importe um baralho do Anki."}</p>
    <div className="acoes esquerda">
      <button disabled={ocupado} onClick={() => arquivo.current?.click()}>Importar do Anki</button>
      <button disabled={ocupado || !meus.length} onClick={() => sair("apkg")}>Exportar .apkg</button>
      <button disabled={ocupado || !meus.length} onClick={() => sair("txt")}>Exportar texto</button>
      <button disabled={ocupado || !meus.length} onClick={() => void fazer(async () => { baixar("cartoes-celular.json", JSON.stringify(exportarCartoes(meus)), "application/json"); setAviso("Arquivo salvo. No celular, abra a aba Cartões e toque em Importar."); })}>Levar para o celular</button>
      <input ref={arquivo} type="file" accept=".apkg,.txt,.tsv" hidden aria-label="Arquivo do Anki" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void fazer(async () => {
        const r = importados(meus, await lerArquivoAnki(f));
        if (r.lista.length > MAX_MEUS) throw new Error(`O limite é de ${MAX_MEUS} cartões.`);
        gravar(r.lista); if (Object.keys(r.progresso).length) guardar("cartoes-progresso", { ...agendamento().importados, ...r.progresso }); setAviso(r.novos ? `${nc(r.novos)} importados.` : "Esses cartões já estavam aqui.");
      }); }} />
    </div>
    {ocupado && <p role="status">Trabalhando…</p>}
    {aviso && <p role="status" className="aviso-linha">{aviso}</p>}
    {erro && <p role="alert" className="erro">{erro}</p>}
    {meus.length > 0 && <details><summary>Ver meus cartões</summary><ul className="lancamentos">{meus.slice(-ate).reverse().map((c) => <li key={c.id}><span><strong>{c.frente.slice(0, 120)}</strong><br /><small className="suave">{c.materia}</small></span><button className="discreto" aria-label={`Apagar o cartão ${c.frente.slice(0, 40)}`} onClick={() => { if (confirm("Apagar este cartão?")) gravar(meus.filter((x) => x.id !== c.id)); }}>Apagar</button></li>)}</ul>{meus.length > ate && <button onClick={() => setAte(ate + 40)}>Mostrar mais</button>}</details>}
  </section>;
}
