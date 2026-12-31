import { useState } from "react";
import { gerarCorrecao } from "../apoio/correcao.ts";
import type { Falha } from "../nucleo/diagnosticoErro.ts";
import type { Lida } from "../nucleo/tipos.ts";

export function GerarCorrecao({ rotulo, nome, falhas, provas }: { rotulo: string; nome: string; falhas: Falha[]; provas: Lida[] }) {
  const [aviso, setAviso] = useState(""), [erro, setErro] = useState(""), [ocupado, setOcupado] = useState(false);
  const gerar = async () => {
    setOcupado(true); setErro(""); setAviso("");
    try { setAviso(await gerarCorrecao(nome, falhas, provas)); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
    setOcupado(false);
  };
  return <div>
    <button type="button" className="principal" disabled={ocupado || !falhas.length} onClick={() => void gerar()}>{ocupado ? "Gerando…" : rotulo}</button>
    <p role="status" className="suave">{aviso}</p>{erro && <p role="alert" className="erro">{erro}</p>}
  </div>;
}
