import { useRef, useState } from "react";
import { lerGabarito } from "../nucleo/gabarito.ts";
import type { Config, Item, Modo } from "../nucleo/tipos.ts";

export const MODOS: [Modo["modo"], string, string][] = [
  ["aprendizagem", "Aprendizagem", "Você confere cada questão logo depois de responder."],
  ["treinamento", "Treinamento", "Você confere a cada bloco de 10 questões."],
  ["simulado", "Simulado", "Nada aparece antes de concluir a prova."]];
export const nomeModo = (m: Modo["modo"]) => MODOS.find(([x]) => x === m)![1];

export function EscolherModo({ m, mudar }: { m: Modo; mudar: (m: Modo) => void }) {
  return (
    <fieldset className="modos"><legend>Como você quer resolver?</legend>
      {MODOS.map(([v, nome, texto]) => <label key={v} className="escolha"><input type="radio" name="modo" checked={m.modo === v} onChange={() => mudar({ ...m, modo: v, minutos: v === "simulado" ? m.minutos : null })} /><span>{nome}<small>{texto}</small></span></label>)}
    </fieldset>);
}
export function ExtrasModo({ m, mudar }: { m: Modo; mudar: (m: Modo) => void }) {
  return (
    <>
      {m.modo === "simulado" && <label className="campo">Tempo em minutos (opcional)<input type="number" min={1} max={720} value={m.minutos ?? ""} onChange={(e) => mudar({ ...m, minutos: e.target.value === "" ? null : Number(e.target.value) })} /></label>}
      <label className="linha"><input type="checkbox" checked={m.vista} onChange={(e) => mudar({ ...m, vista: e.target.checked })} /> Já resolvi ou já vi esta prova</label>
    </>);
}

/** Recebe o gabarito colado sem mostrar nenhuma letra, nem nos avisos de erro. */
export function ChaveOculta({ c, itens, mudar, id = "chave", rotulo = "Gabarito, para conferir durante a prova" }: { id?: string; rotulo?: string; c: Config; itens: Item[] | null; mudar: (i: Item[] | null, invalida: boolean) => void }) {
  const [erro, setErro] = useState(""), [bruto, setBruto] = useState("");
  const ler = (t: string) => { const r = lerGabarito(t, c); if ("erro" in r) { mudar(null, true); setErro("Não entendi o gabarito inteiro. Confira se o texto copiado tem todas as questões desta prova."); } else { mudar(r.itens, false); setErro(""); } };
  return (
    <div className="chave"><label htmlFor={id}>{rotulo}</label>
      <input id={id} type="password" value={bruto} onChange={(e) => { setBruto(e.target.value); if (e.target.value.trim()) { ler(e.target.value); setErro(""); } else { mudar(null, false); setErro(""); } }} onBlur={() => { if (bruto.trim() && !itens) ler(bruto); }} placeholder="Cole com Ctrl+V ou digite" autoComplete="off" aria-describedby={`${id}-msg`} onPaste={(e) => { e.preventDefault(); const t = e.clipboardData.getData("text"); setBruto(t.replace(/\s+/g, " ")); ler(t); }} />
      <div id={`${id}-msg`} role="status">{erro ? <p className="erro">{erro}</p> : <p className="suave">{itens ? `Gabarito lido: ${itens.length} questões. As letras ficam escondidas.` : "As letras não aparecem na tela. Cada uma só é mostrada quando você confere a questão."}</p>}</div>
    </div>);
}

export function FormModo({ c, atual, temChave, cancelar, salvar }: { c: Config; atual: Modo; temChave: boolean; cancelar: () => void; salvar: (m: Modo, chave: Item[] | null, ids: [string, string]) => Promise<void> }) {
  const [m, setM] = useState(atual), [chave, setChave] = useState<Item[] | null>(null), [invalida, setInvalida] = useState(false), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false), ids = useRef<[string, string]>([crypto.randomUUID(), crypto.randomUUID()]);
  const renovar = () => { ids.current = [crypto.randomUUID(), crypto.randomUUID()]; };
  return (
    <form className="materias" onSubmit={async (e) => { e.preventDefault(); if (ocupado) return; setOcupado(true); setErro(""); try { await salvar(m, chave, ids.current); } catch (x) { setErro(String(x)); setOcupado(false); } }}>
      <h2>Modalidade</h2>
      <EscolherModo m={m} mudar={(x) => { renovar(); setM(x); }} />
      <ExtrasModo m={m} mudar={(x) => { renovar(); setM(x); }} />
      {m.modo !== "simulado" && (temChave && !chave ? <p className="suave">O gabarito já está guardado e continua escondido.</p> : null)}
      {m.modo !== "simulado" && <ChaveOculta c={c} itens={chave} mudar={(x, ruim) => { renovar(); setChave(x); setInvalida(ruim); }} />}
      <p className="suave">Depois da primeira questão conferida, a modalidade não muda mais.</p>
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button type="button" onClick={cancelar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={ocupado || (m.modo !== "simulado" && (invalida || (!temChave && !chave)))}>Salvar</button></div>
    </form>
  );
}
