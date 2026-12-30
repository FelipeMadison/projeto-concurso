import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { api, type Andamento } from "../apoio/api.ts";

const LANCAMENTOS = "https://github.com/FelipeMadison/projeto-concurso/releases/latest";
const FEITO = "Arquivo de questões pronto. Feche e abra o aplicativo para usar.";

// o download continua quando a pessoa muda de aba
let baixando: Promise<unknown> | null = null, baixado = false;
const baixar = () => baixando ??= api.baixarAcervo().then(() => { baixado = true; }).finally(() => { baixando = null; });

/** Baixar o acervo aberto ou escolher um arquivo que ja esta no computador. */
export function CarregarAcervo({ escolher = true }: { escolher?: boolean }) {
  const [ocupado, setOcupado] = useState<"" | "baixar" | "escolher">(baixando ? "baixar" : ""), [a, setA] = useState<Andamento | null>(null);
  const [recado, setRecado] = useState(baixado ? FEITO : ""), [erro, setErro] = useState(""), [semBaixa, setSemBaixa] = useState(false);
  // o download avisa em "acervo-progresso"; a copia de um arquivo escolhido, em "acervo_progresso"
  useEffect(() => { const p = [listen<{ baixado: number; total: number }>("acervo-progresso", (e) => setA({ feito: e.payload.baixado, total: e.payload.total })), listen<Andamento>("acervo_progresso", (e) => setA(e.payload))]; return () => { p.forEach((x) => void x.then((f) => f(), () => {})); }; }, []);
  const acompanhar = async () => {
    setOcupado("baixar"); setErro(""); setRecado(""); setSemBaixa(false); setA(null);
    try { await baixar(); setRecado(FEITO); }
    catch (e) { setErro(String(e)); setSemBaixa(true); window.open(LANCAMENTOS, "_blank", "noopener"); }
    setOcupado("");
  };
  useEffect(() => { if (baixando) void acompanhar(); }, []);
  const abrir = async () => {
    setOcupado("escolher"); setErro(""); setRecado(""); setA(null);
    try {
      const c = await api.escolherAcervo();
      if (c?.menor) setErro("Esse arquivo é menor que o atual. Faça a troca em Ajustes.");
      else if (c) { await api.usarAcervo(false); setRecado(FEITO); }
    } catch (e) { setErro(String(e)); }
    setOcupado("");
  };
  const nome = ocupado === "baixar" ? "Baixando o acervo aberto" : "Copiando e conferindo o arquivo";
  return <div className="carregar-acervo">
    <div className="acoes esquerda">
      <button type="button" className="principal" disabled={!!ocupado} onClick={() => void acompanhar()}>Baixar acervo aberto</button>
      {escolher && <button type="button" disabled={!!ocupado} onClick={() => void abrir()}>Escolher arquivo de questões</button>}
    </div>
    {ocupado && <p role="status">{nome}{a && a.total ? ` ${Math.floor((a.feito / a.total) * 100)}%` : "…"}<br /><progress aria-label={nome} {...(a && a.total ? { value: a.feito, max: a.total } : {})} /></p>}
    {recado && <p role="status">{recado}</p>}
    {erro && <p role="alert" className="erro">{semBaixa ? <>Não deu para baixar por aqui. Baixe <code>acervo-aberto.db</code> em <code>{LANCAMENTOS}</code> e use “Escolher arquivo de questões”.<br /><small>{erro}</small></> : erro}</p>}
  </div>;
}
