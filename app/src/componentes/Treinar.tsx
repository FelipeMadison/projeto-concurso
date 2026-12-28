import { useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { padrao, type Tabela } from "../nucleo/tabela.ts";

/** Depois do erro: de 3 a 5 questoes ineditas sobre o mesmo assunto, num caderno curto. */
export function TreinarConceito({ t, topico, materia, vistas, abrir, parecidas }: { t: Tabela; topico: string | null | undefined; materia: string | null | undefined; vistas: () => number[]; abrir: (id: string) => void; parecidas?: () => void }) {
  const [ocupado, setOcupado] = useState(false), [aviso, setAviso] = useState(""), id = useRef(crypto.randomUUID());
  const treinar = async () => {
    setOcupado(true); setAviso("");
    try {
      const ks = topico ? await api.ineditasTopico(topico, materia ?? null, vistas(), 5) : [];
      if (!ks.length) setAviso(topico ? "Não há questões inéditas sobre este assunto." : "Esta questão ainda não tem assunto marcado no acervo.");
      else {
        const itens = ks.map((k) => { const y = padrao(t, t.donos.length + k - 1); return [y.c, y.q] as [string, number]; });
        await api.montar(id.current, `Treino: ${topico}`.slice(0, 120), itens, { modo: "aprendizagem", minutos: null, vista: false });
        const novo = id.current; id.current = crypto.randomUUID(); abrir(novo);
      }
    } catch { setAviso("O treino por assunto não está disponível neste acervo."); }
    setOcupado(false);
  };
  return <>
    <button type="button" className="discreto" disabled={ocupado} onClick={() => void treinar()}>{ocupado ? "Montando…" : "Treinar este conceito"}</button>
    <span role="status" className="suave menor">{aviso}{aviso && parecidas && <> <button type="button" className="discreto" onClick={parecidas}>Ver parecidas</button></>}</span>
  </>;
}
