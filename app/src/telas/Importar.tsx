import { useEffect, useRef, useState } from "react";
import { api, type Nova } from "../apoio/api.ts";
import { ChaveOculta } from "../componentes/Modalidade.tsx";
import { nomeDeGabarito, parear } from "../apoio/pareamento.ts";
import { lerArquivo, motivo, type Lido } from "../apoio/ler.ts";
import { acharGabarito } from "../nucleo/gabarito.ts";
import { faixasDe, lerPacote, type Pacote } from "../nucleo/lista.ts";
import type { Config, Item, Lida, Texto } from "../nucleo/tipos.ts";

export type Doc = { sha: string; nome: string };
type Linha = { doc: Doc; estado: "lendo" | "pronta" | "nada" | "ja" | "erro"; aviso: string; lido?: Lido; pacote?: Pacote; nome: string; banca: string; ano: string; orgao: string; itens: Item[] | null; ruim: boolean; simulado: boolean; leva: boolean; texto?: string; de?: string };
const plural = (n: number) => `${n.toLocaleString("pt-BR")} ${n === 1 ? "questão" : "questões"}`;
const sinal = (t: string, max: number) => [...t.normalize("NFC").replace(/[^\P{Cc}\n]/gu, " ")].slice(0, max).join("");
/** Texto do PDF pode trazer caracteres invisiveis que o banco recusa. */
const limpa = (q: Texto): Texto => ({ ...q, enunciado: sinal(q.enunciado, 30_000), apoio: q.apoio && sinal(q.apoio, 40_000), alternativas: q.alternativas.map((a) => sinal(a, 6000)), materia: q.materia && sinal(q.materia, 300), assunto: q.assunto && sinal(q.assunto, 300), prova: q.prova && sinal(q.prova, 300), orgao: q.orgao && sinal(q.orgao, 300), banca: q.banca && sinal(q.banca, 300), codigo: q.codigo && sinal(q.codigo, 300) });
const parte = (l: Lido) => { const q = l.questoes, primeira = q[0].questao; return { primeira, quantidade: q.at(-1)!.questao - primeira + 1, alternativas: (l.ce ? "CE" : l.quatro ? "ABCD" : "ABCDE") as Config["alternativas"] }; };
const ce = (t: string, x: Lido) => (x.questoes.some((q) => q.ce) ? t.replace(/\bcerto\b/gi, "C").replace(/\berrado\b/gi, "E") : t);

const achado = (texto: string, x: Lido) => acharGabarito(ce(texto, x), parte(x));
/** Liga cada arquivo de gabarito a sua prova, pelo nome. Gabarito que ja veio dentro da prova fica como esta. */
function juntar(l: Linha[]): Linha[] {
  const provas = l.filter((x) => x.estado === "pronta" && x.lido), soltos = l.filter((x) => x.texto !== undefined && nomeDeGabarito(x.doc.nome));
  const saida = [...l];
  for (const [g, p] of parear(provas.map((x) => x.doc.nome), soltos.map((x) => x.doc.nome))) {
    const prova = provas[p]; if (prova.itens) continue;
    const itens = achado(soltos[g].texto!, prova.lido!); if (itens) saida[l.indexOf(prova)] = { ...prova, itens, de: soltos[g].doc.sha };
  }
  return saida;
}

/** Uma prova pronta para guardar. Repetir usa os mesmos identificadores, sem duplicar. */
function montar(ids: string[], sha: string, config: Config, questoes: Texto[], itens: Item[] | null, simulado: boolean): Nova {
  const f = faixasDe(questoes), eventos: Nova["eventos"] = [[ids[3], "modo", { modo: simulado ? "simulado" : "aprendizagem", minutos: null, vista: false }], [ids[1], "questoes", { itens: questoes.map(limpa) }]];
  if (f.length) eventos.push([ids[2], "materias", { faixas: f }]); if (itens) eventos.push([ids[4], "chave", { itens }]); return { id: ids[0], sha, config, eventos };
}

/** As provas de um pacote, prontas para guardar. */
const doPacote = (p: Pacote, sha: string, ids: (k: number) => string[], simulado: boolean): Nova[] => p.map((x, k) => montar(ids(k), sha, { nome: x.nome.slice(0, 120), primeira: x.questoes[0].questao, quantidade: x.questoes.length, alternativas: x.alternativas, descontoErro: x.alternativas === "CE" ? 1 : 0, anuladaPontua: true }, x.questoes, x.itens, simulado));

/** Le os arquivos escolhidos e mostra o que encontrou antes de guardar. */
export function Importar({ docs, falhas, provas, sair, semLeitura }: { docs: Doc[]; falhas: string[]; provas: Lida[]; sair: (mudou: boolean) => void; semLeitura: (d: Doc) => void }) {
  const [l, setL] = useState<Linha[]>(() => docs.map((doc) => ({ doc, estado: "lendo", aviso: "", nome: doc.nome, banca: "", ano: "", orgao: "", itens: null, ruim: false, simulado: false, leva: true }))), [passo, setPasso] = useState(""), [gravando, setGravando] = useState(""), [erro, setErro] = useState("");
  const muda = (i: number, x: Partial<Linha>) => setL((a) => a.map((y, k) => (k === i ? { ...y, ...x } : y))), ids = useRef(new Map<string, string[]>()), corte = useRef(new AbortController());
  useEffect(() => {
    let vivo = true;
    (async () => {
      for (const [i, doc] of docs.entries()) {
        if (!vivo) return; if (corte.current.signal.aborted) { muda(i, { estado: "erro", leva: false, aviso: "Leitura cancelada." }); continue; }
        if (provas.some((p) => p.caderno.sha === doc.sha)) { muda(i, { estado: "ja", leva: false }); continue; }
        try {
          setPasso(`Lendo ${doc.nome}`); const r = await lerArquivo(doc.sha, doc.nome, (a, b) => { if (vivo) setPasso(`Lendo ${doc.nome}: página ${a} de ${b}`); }, corte.current.signal); if (!vivo) return;
          if ("pacote" in r) { muda(i, { estado: "pronta", pacote: lerPacote(r.pacote) }); continue; }
          const x = r.pdf; if (!x.questoes.length) { muda(i, { estado: "nada", leva: false, texto: x.semTexto ? undefined : x.texto, aviso: x.semTexto ? "Este PDF é uma imagem digitalizada, sem texto para ler." : "Não reconheci as questões deste arquivo." }); continue; }
          const g = x.gabarito ? acharGabarito(ce(x.gabarito, x), parte(x)) : null;
          muda(i, { estado: "pronta", lido: x, banca: x.banca ?? "", ano: x.ano ? String(x.ano) : "", orgao: x.orgao ?? "", itens: g });
        } catch (e) { if (vivo) muda(i, { estado: "erro", leva: false, aviso: e instanceof SyntaxError ? "O arquivo de questões está incompleto ou com erro." : e instanceof Error && e.name === "Error" ? e.message : motivo(e) }); }
      }
      if (vivo) { setL(juntar); setPasso(""); }
    })();
    return () => { vivo = false; };
  }, []);
  const quantas = (x: Linha) => x.pacote?.reduce((n, p) => n + p.questoes.length, 0) ?? x.lido?.questoes.length ?? 0, prontas = l.filter((x) => x.estado === "pronta" && x.leva), total = prontas.reduce((n, x) => n + quantas(x), 0);
  const comGabarito = prontas.reduce((n, x) => n + (x.pacote ? x.pacote.reduce((s, p) => s + (p.itens ? p.questoes.length : 0), 0) : x.itens?.length ?? 0), 0);
  const soltos = l.filter((x) => x.texto !== undefined), usado = new Set(l.flatMap((x) => x.de ?? []));
  const [avisoGab, setAvisoGab] = useState<Record<string, string>>({});
  /** Escolha manual do arquivo de gabarito de uma prova. */
  const ligar = (i: number, sha: string) => {
    const x = l[i], g = soltos.find((y) => y.doc.sha === sha), itens = g ? achado(g.texto!, x.lido!) : null;
    setAvisoGab((a) => ({ ...a, [x.doc.sha]: g && !itens ? `Não li um gabarito completo desta prova em ${g.doc.nome}. Cole as respostas abaixo.` : "" }));
    muda(i, { itens, ruim: false, de: itens ? sha : undefined });
  };
  const ruim = prontas.some((x) => x.ruim || (x.lido && !x.nome.trim()) || (x.ano !== "" && !/^(19|20)\d\d$/.test(x.ano)));
  const idsDe = (k: string) => { if (!ids.current.has(k)) ids.current.set(k, Array.from({ length: 5 }, () => crypto.randomUUID())); return ids.current.get(k)!; };
  const guardar = async () => {
    setErro(""); setGravando("Guardando…"); const novas: Nova[] = [];
    try {
      for (const x of l) {
        if (x.estado !== "pronta" || !x.leva) continue;
        if (x.pacote) novas.push(...doPacote(x.pacote, x.doc.sha, (k) => idsDe(`${x.doc.sha} ${k}`), x.simulado));
        else {
          const y = x.lido!, c = parte(y), itens = x.itens, nome = x.nome.trim(), partes = Math.ceil(c.quantidade / 300);
          const q = y.questoes.map((z) => ({ ...z, banca: z.banca ?? (x.banca.trim() || null), ano: z.ano ?? (x.ano ? Number(x.ano) : null), orgao: z.orgao ?? (x.orgao.trim() || null), prova: z.prova ?? nome }));
          for (let k = 0; k < partes; k++) { const de = c.primeira + k * 300, ate = Math.min(de + 299, c.primeira + c.quantidade - 1), meu = q.filter((z) => z.questao >= de && z.questao <= ate); if (meu.length) novas.push(montar(idsDe(`${x.doc.sha} ${k}`), x.doc.sha, { nome: partes > 1 ? `${nome.slice(0, 105)} (parte ${k + 1})` : nome, primeira: de, quantidade: ate - de + 1, alternativas: c.alternativas, descontoErro: c.alternativas === "CE" ? 1 : 0, anuladaPontua: true }, meu, itens?.filter((z) => z.questao >= de && z.questao <= ate) ?? null, x.simulado)); }
        }
      }
      await api.guardar(novas); await soltar(new Set(novas.map((n) => n.sha))); sair(true);
    } catch (e) { setErro(`Não foi guardado: ${e}`); } setGravando("");
  };
  /** O arquivo que nao virou prova sai da pasta do aplicativo e nao entra na copia de seguranca. */
  const soltar = async (usados: Set<string>) => { for (const d of docs) if (!usados.has(d.sha)) await api.descartar(d.sha).catch(() => {}); };
  return (
    <main className="inicio largo">
      <h1>Adicionar provas</h1>
      <p role="status" className="suave">{gravando || passo || (total ? `${plural(total)} para guardar, ${comGabarito.toLocaleString("pt-BR")} com gabarito. Confira os dados de cada prova.` : "Nada novo para guardar.")}</p>
      {passo && !gravando && <button onClick={() => corte.current.abort()}>Cancelar leitura</button>}
      {falhas.map((f) => <p key={f} role="alert" className="erro">{f}</p>)}
      {l.map((x, i) => {
        if (x.estado === "lendo") return <section key={x.doc.sha} className="cartao"><h2>{x.doc.nome}</h2><p className="suave">Na fila…</p></section>;
        if (usado.has(x.doc.sha)) return <section key={x.doc.sha} className="cartao"><h2>{x.doc.nome}</h2><p className="suave">Gabarito usado na prova {l.filter((y) => y.de === x.doc.sha).map((y) => y.doc.nome).join(", ")}.</p></section>;
        if (x.estado !== "pronta") return <section key={x.doc.sha} className="cartao"><h2>{x.doc.nome}</h2><p className={x.estado === "erro" ? "erro" : "suave"}>{x.estado === "ja" ? "Você já adicionou este arquivo." : x.aviso}</p>{(x.estado === "nada" || x.estado === "ja") && <button onClick={() => semLeitura(x.doc)}>{x.estado === "ja" ? "Fazer esta prova outra vez" : "Usar com o PDF aberto"}</button>}</section>;
        return <section key={x.doc.sha} className="cartao novo importada">
          <label className="linha"><input type="checkbox" checked={x.leva} onChange={(e) => muda(i, { leva: e.target.checked })} /><strong>{plural(quantas(x))}</strong><span className="suave">em {x.doc.nome}</span></label>
          {x.lido && x.leva && <>
            {x.lido.faltam.length > 0 && <p className="aviso">Não consegui ler {x.lido.faltam.length === 1 ? "a questão" : "as questões"} {x.lido.faltam.slice(0, 12).join(", ")}{x.lido.faltam.length > 12 ? "…" : ""}. {x.lido.faltam.length === 1 ? "Ela fica" : "Elas ficam"} na prova, para ver no PDF.</p>}
            {x.lido.recomeca && <p className="aviso">A numeração recomeça dentro do arquivo. As questões foram numeradas de novo, na ordem em que aparecem.</p>}
            <label>Nome da prova<input value={x.nome} maxLength={120} required onChange={(e) => muda(i, { nome: e.target.value })} /></label>
            {!x.lido.questoes.every((q) => q.banca) && <div className="tripla"><label>Banca<input value={x.banca} maxLength={80} onChange={(e) => muda(i, { banca: e.target.value })} /></label><label>Ano<input value={x.ano} inputMode="numeric" maxLength={4} aria-invalid={x.ano !== "" && !/^(19|20)\d\d$/.test(x.ano)} onChange={(e) => muda(i, { ano: e.target.value.replace(/\D/g, "") })} /></label><label>Órgão<input value={x.orgao} maxLength={200} onChange={(e) => muda(i, { orgao: e.target.value })} /></label></div>}
            {soltos.length > 0 && <label>Arquivo de gabarito<select value={x.de ?? ""} onChange={(e) => ligar(i, e.target.value)}><option value="">Nenhum</option>{soltos.map((g) => <option key={g.doc.sha} value={g.doc.sha}>{g.doc.nome}</option>)}</select></label>}
            {avisoGab[x.doc.sha] && <p role="alert" className="aviso">{avisoGab[x.doc.sha]}</p>}
            {x.de && x.itens && <p role="status" className="suave">{x.itens.length} respostas lidas do arquivo de gabarito.</p>}
            <ChaveOculta id={`chave-${i}`} rotulo="Gabarito (pode deixar para depois)" c={{ ...parte(x.lido), nome: "", descontoErro: 0, anuladaPontua: true }} itens={x.itens} mudar={(itens, ruim) => muda(i, { itens, ruim, de: undefined })} />
          </>}
          {x.pacote && x.leva && <p className="suave">{x.pacote.length === 1 ? "1 prova" : `${x.pacote.length} provas`}, {plural(x.pacote.reduce((n, p) => n + (p.itens ? p.questoes.length : 0), 0))} com gabarito.{x.pacote.some((p) => !p.itens) && ` Gabarito incompleto, entra sem correção: ${x.pacote.filter((p) => !p.itens).slice(0, 5).map((p) => p.nome).join(", ")}${x.pacote.filter((p) => !p.itens).length > 5 ? "…" : ""}.`}</p>}
          {x.leva && <label className="linha"><input type="checkbox" checked={x.simulado} onChange={(e) => muda(i, { simulado: e.target.checked })} /> Guardar para simulado (não aparece na lista até você finalizar)</label>}
        </section>;
      })}
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="acoes"><button disabled={!!gravando} onClick={() => void soltar(new Set()).then(() => sair(false))}>{total ? "Cancelar" : "Voltar"}</button>{total > 0 && <button className="principal" disabled={!!passo || !!gravando || ruim} onClick={() => void guardar()}>{`Adicionar ${plural(total)}`}</button>}</div>
    </main>
  );
}
