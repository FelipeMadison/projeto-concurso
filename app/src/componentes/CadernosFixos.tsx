import { listen } from "@tauri-apps/api/event";
import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useRef, useState } from "react";
import { api } from "../apoio/api.ts";
import { qrSvg } from "../apoio/qrSvg.ts";
import { baixar } from "../apoio/anki.ts";
import { linkCelular, lerRespostas, type QuestaoCelular, type RespostaCelular, type Resumo } from "../apoio/celular.ts";
import { exportar, importar, MAX_CADERNOS, mover, remover, type CadernoFixo } from "../nucleo/cadernosFixos.ts";

type Props = { lista: CadernoFixo[]; mudar: (l: CadernoFixo[]) => void; abrir: (id: string) => void; progresso: (c: CadernoFixo) => number;
  textos: (c: CadernoFixo) => Promise<QuestaoCelular[]>; trazer: (r: RespostaCelular[]) => Promise<Resumo> };
export function CadernosFixos({ lista, mudar, abrir, progresso, textos, trazer }: Props) {
  const arquivo = useRef<HTMLInputElement>(null), volta = useRef<HTMLInputElement>(null), [erro, setErro] = useState(""), [feito, setFeito] = useState(""), [ocupado, setOcupado] = useState("");
  /** Uma acao por vez, com aviso de andamento, de resultado e de falha. */
  const fazer = async (andamento: string, acao: () => Promise<string>) => {
    setOcupado(andamento); setErro(""); setFeito("");
    try { setFeito(await acao()); } catch (e) { setErro(e instanceof Error ? e.message : String(e)); } finally { setOcupado(""); }
  };
  const levar = (c: CadernoFixo) => fazer("Preparando o arquivo…", async () => {
    const q = await textos(c), sem = q.filter((x) => !x.gabarito).length;
    baixar(`${c.nome.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "caderno"}.json`, exportar(c, q), "application/json");
    return `Arquivo gerado com o texto de ${q.length} de ${c.itens.length} questões.${sem ? ` ${sem} sem gabarito, porque ainda não foram conferidas: no celular você marca se acertou e o computador corrige na importação.` : ""}`;
  });
  const receber = (f: File) => fazer("Registrando as respostas…", async () => {
    if (f.size > 2_000_000) throw new Error("O arquivo é grande demais para respostas.");
    const r = await trazer(lerRespostas(await f.text()));
    return [`Respostas gravadas: ${r.gravadas}.`, r.repetidas && `Já registradas: ${r.repetidas}.`, r.mantidas && `Mantida a resposta do computador: ${r.mantidas}.`, r.ignoradas && `Não aproveitadas (prova ausente ou simulado aberto): ${r.ignoradas}.`].filter(Boolean).join(" ");
  });
  const [wifi, setWifi] = useState<{ nome: string; url: string } | null>(null), janela = useRef<HTMLDialogElement>(null), chegou = useRef<(v: unknown) => void>(() => {});
  chegou.current = (v) => void fazer("Registrando as respostas…", async () => {
    const r = await trazer(lerRespostas(typeof v === "string" ? v : JSON.stringify(v)));
    janela.current?.close();
    return `Respostas recebidas pelo Wi-Fi: ${r.gravadas}.${r.repetidas ? ` Já registradas: ${r.repetidas}.` : ""}`;
  });
  useEffect(() => { if (!isTauri()) return; const j = listen("respostas-celular", (e) => chegou.current(e.payload)); return () => void j.then((f) => f()); }, []);
  useEffect(() => { if (wifi) janela.current?.showModal(); }, [wifi]);
  const enviar = (c: CadernoFixo) => fazer("Abrindo a troca pelo Wi-Fi…", async () => {
    if (!isTauri()) throw new Error("O envio pelo Wi-Fi só funciona no aplicativo do computador.");
    const t = await api.iniciarTroca(exportar(c, await textos(c)));
    setWifi({ nome: c.nome, url: linkCelular(t) });
    return "";
  });
  const trocar = (x: CadernoFixo) => mudar(lista.map((c) => (c.id === x.id ? x : c)));
  const ler = async (f: File) => {
    try { if (lista.length >= MAX_CADERNOS) throw new Error(`O limite é de ${MAX_CADERNOS} cadernos.`); if (f.size > 10_000_000) throw new Error("O arquivo é grande demais para um caderno."); mudar([...lista, importar(await f.text(), crypto.randomUUID())]); setErro(""); setFeito(""); }
    catch (e) { setErro(e instanceof Error ? e.message : String(e)); }
  };
  return (
    <details className="menor">
      <summary>Cadernos fixos ({lista.length})</summary>
      {!lista.length && <p className="suave">Nenhum caderno ainda. Filtre as questões e use “Salvar como caderno fixo”.</p>}
      <ul className="salvas">{lista.map((c) => <li key={c.id}>
        <button onClick={() => abrir(c.id)} disabled={!c.itens.length} aria-label={`Abrir o caderno ${c.nome}`}>{c.nome}<small className="suave"> {progresso(c)} de {c.itens.length} resolvidas</small></button>
        <button className="discreto" disabled={!!ocupado || !c.itens.length} aria-label={`Exportar o caderno ${c.nome} para o celular`} onClick={() => void levar(c)}>Exportar para o celular</button>
        <button className="discreto" disabled={!!ocupado || !c.itens.length} aria-label={`Enviar o caderno ${c.nome} pelo Wi-Fi com QR Code`} onClick={() => void enviar(c)}>Enviar pelo Wi-Fi (QR Code)</button>
        <button className="discreto" aria-label={`Apagar o caderno ${c.nome}`} onClick={() => { if (confirm(`Apagar o caderno “${c.nome}”? As questões e respostas continuam guardadas.`)) mudar(lista.filter((x) => x.id !== c.id)); }}>Apagar</button>
        <details><summary>Organizar</summary><ol>{c.itens.map((x, i) => <li key={`${x[0]} ${x[1]}`}>Questão {x[1]}{" "}
          <button className="discreto" disabled={!i} aria-label={`Subir o item ${i + 1}`} onClick={() => trocar(mover(c, i, -1))}>↑</button>
          <button className="discreto" disabled={i === c.itens.length - 1} aria-label={`Descer o item ${i + 1}`} onClick={() => trocar(mover(c, i, 1))}>↓</button>
          <button className="discreto" aria-label={`Remover o item ${i + 1}`} onClick={() => trocar(remover(c, i))}>Remover</button></li>)}</ol></details>
      </li>)}</ul>
      <input ref={arquivo} type="file" accept=".json" hidden aria-label="Arquivo de caderno" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void ler(f); }} />
      <button type="button" className="discreto" onClick={() => arquivo.current?.click()}>Importar caderno</button>
      <input ref={volta} type="file" accept=".json" hidden aria-label="Arquivo de respostas do celular" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void receber(f); }} />
      <button type="button" className="discreto" disabled={!!ocupado} onClick={() => volta.current?.click()}>Importar respostas do celular</button>
      {wifi && <dialog ref={janela} className="janela" aria-labelledby="t-wifi" onClose={() => { setWifi(null); void api.pararTroca().catch(() => {}); }}><div className="novo">
        <h2 id="t-wifi">Enviar “{wifi.nome}” pelo Wi-Fi</h2>
        <p className="suave">Com o celular na mesma rede, aponte a câmera. O convite vale por 5 minutos e fecha quando as respostas chegam.</p>
        <div className="qr" role="img" aria-label="QR Code com o endereço de troca" dangerouslySetInnerHTML={{ __html: qrSvg(wifi.url) }} />
        <code className="endereco">{wifi.url}</code>
        <div className="acoes"><button type="button" className="principal" autoFocus onClick={() => janela.current?.close()}>Fechar</button></div>
      </div></dialog>}
      <p role="status" className="suave">{ocupado || feito}</p>
      {erro && <p role="alert" className="erro">{erro}</p>}
    </details>
  );
}
