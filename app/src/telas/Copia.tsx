import { useState } from "react";
import { api, type Restauro } from "../apoio/api.ts";
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function Copia({ voltar }: { voltar: () => void }) {
  const [erro, setErro] = useState(""), [feito, setFeito] = useState(""), [ocupado, setOcupado] = useState(false);
  if (feito) return <main className="inicio"><h1>Cópia salva</h1><p role="status">{feito}</p><p>Guarde o arquivo fora deste computador, em um pendrive ou na sua nuvem. Sem a senha, ele não abre.</p><button className="principal" onClick={voltar} autoFocus>Voltar</button></main>;
  return (
    <main className="inicio">
      <h1>Fazer cópia de segurança</h1>
      <p>Um arquivo com todas as suas provas, respostas e PDFs, protegido por senha.</p>
      <form className="novo cartao" onSubmit={async (e) => {
        e.preventDefault(); if (ocupado) return; const f = new FormData(e.currentTarget), a = String(f.get("a")).normalize("NFC"), b = String(f.get("b")).normalize("NFC");
        if ([...a].length < 10) return setErro("A senha precisa ter pelo menos 10 caracteres."); if (a !== b) return setErro("As duas senhas estão diferentes.");
        setErro(""); setOcupado(true);
        try {
          const d = new Date(), dois = (n: number) => String(n).padStart(2, "0");
          const r = await api.copiar(a, `Provas ${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())} ${dois(d.getHours())}h${dois(d.getMinutes())}.concurso`);
          if (r) setFeito(`${plural(r.provas, "prova", "provas")} na cópia, já conferida.${r.pdfsFaltando ? ` Atenção: ${plural(r.pdfsFaltando, "PDF não foi encontrado", "PDFs não foram encontrados")} e ficou de fora.` : ""}`);
        } catch (x) { setErro(String(x)); }
        setOcupado(false);
      }}>
        <label>Senha<input name="a" type="password" autoComplete="new-password" required autoFocus aria-describedby="aviso-senha" /></label>
        <label>Repita a senha<input name="b" type="password" autoComplete="new-password" required /></label>
        <p id="aviso-senha" className="suave">Use pelo menos 10 caracteres. Ninguém consegue recuperar esta senha, nem o aplicativo.</p>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes"><button type="button" onClick={voltar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={ocupado}>{ocupado ? "Salvando…" : "Escolher onde salvar"}</button></div>
      </form>
    </main>
  );
}

export function Restaurar({ arquivo, voltar }: { arquivo: string; voltar: () => void }) {
  const [erro, setErro] = useState(""), [r, setR] = useState<Restauro | null>(null), [ocupado, setOcupado] = useState(false);
  if (r) return (
    <main className="inicio"><h1>Restauração concluída</h1>
      <ul role="status"><li>{plural(r.novas, "prova adicionada", "provas adicionadas")}</li>{r.atualizadas > 0 && <li>{plural(r.atualizadas, "prova completada", "provas completadas")} com respostas mais novas</li>}{r.iguais > 0 && <li>{plural(r.iguais, "prova já estava", "provas já estavam")} neste computador</li>}</ul>
      {r.divergentes.length > 0 && <div><p>Estas provas mudaram aqui e na cópia. Ficou a versão deste computador:</p><ul>{r.divergentes.map((n, i) => <li key={i}>{n}</li>)}</ul></div>}
      {r.pdfsFaltando > 0 && <p>{plural(r.pdfsFaltando, "PDF não estava", "PDFs não estavam")} na cópia. Adicione o mesmo arquivo para voltar a vê-lo.</p>}
      <button className="principal" onClick={voltar} autoFocus>Ver as provas</button></main>);
  return (
    <main className="inicio">
      <h1>Restaurar cópia</h1>
      <p>Arquivo: <strong>{arquivo}</strong></p><p>As provas da cópia serão acrescentadas. Nada do que está neste computador será apagado.</p>
      <form className="novo cartao" onSubmit={async (e) => { e.preventDefault(); if (ocupado) return; const s = String(new FormData(e.currentTarget).get("s")).normalize("NFC"); setErro(""); setOcupado(true); try { setR(await api.restaurar(s)); } catch (x) { setErro(String(x)); } setOcupado(false); }}>
        <label>Senha da cópia<input name="s" type="password" autoComplete="off" required autoFocus /></label>
        {erro && <p role="alert" className="erro">{erro}</p>}
        <div className="acoes"><button type="button" onClick={voltar} disabled={ocupado}>Cancelar</button><button className="principal" disabled={ocupado}>{ocupado ? "Restaurando…" : "Restaurar"}</button></div>
      </form>
    </main>
  );
}
