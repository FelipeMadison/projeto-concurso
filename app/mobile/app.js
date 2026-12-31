import { DEMO, MAX_BYTES, chave, exportar, lerCaderno, lerCartoes, lerLei, lerSync, opcoes, placar, responder, tipoDe } from "./logica.js";

const GUARDA = "orbita-cadernos", tela = document.getElementById("tela"), aviso = document.getElementById("aviso"), status = document.getElementById("status");
let dados = { cadernos: [], respostas: {} }, aberto = null, posicao = 0;
let cartoes = [], leis = [], aba = "questoes";
const sync = lerSync(location.search);

function avisar(t) { aviso.textContent = t; aviso.hidden = !t; }
function guardar(onde = GUARDA, valor = dados) {
  try { localStorage.setItem(onde, JSON.stringify(valor)); }
  catch { avisar("Não foi possível guardar no celular (sem espaço). Exporte as respostas antes de fechar."); }
}
/** Cria elemento sem innerHTML: o texto vem de arquivo. */
function el(tag, props = {}, ...filhos) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...filhos.filter(Boolean));
  return e;
}
const botao = (t, onclick, extra = {}) => el("button", { type: "button", textContent: t, onclick, ...extra });
function mostrar(...filhos) { tela.replaceChildren(...filhos.filter(Boolean)); }

function adicionar(conteudo) {
  const c = lerCaderno(conteudo), i = dados.cadernos.findIndex((x) => x.id === c.id);
  if (i < 0) dados.cadernos.push(c); else dados.cadernos[i] = c;
  dados.respostas[c.id] ??= {};
  guardar();
  return c;
}

/** Um so botao de importar: o tipo do arquivo decide a aba. */
function receber(conteudo) {
  const tipo = tipoDe(conteudo);
  if (tipo === "cartoes") {
    const novos = lerCartoes(conteudo).cartoes, m = new Map([...cartoes, ...novos].map((c) => [c.id, c]));
    cartoes = [...m.values()]; guardar("orbita-cartoes", cartoes); irPara("cartoes");
    return `${novos.length} ${novos.length === 1 ? "cartão importado" : "cartões importados"}.`;
  }
  if (tipo === "lei-seca") {
    const l = lerLei(conteudo); leis = [...leis.filter((x) => x.sigla !== l.sigla), l]; guardar("orbita-leis", leis); irPara("lei");
    return `${l.nome} disponível sem internet.`;
  }
  const c = adicionar(conteudo); irPara("questoes");
  return `Caderno “${c.nome}” importado, com ${c.itens.length} ${c.itens.length === 1 ? "questão" : "questões"}.`;
}

async function importar(arquivo) {
  avisar(""); status.textContent = "Lendo o arquivo…";
  try {
    if (arquivo.size > MAX_BYTES) throw new Error("O arquivo é grande demais.");
    const dito = receber(await arquivo.text());
    status.textContent = dito;
  } catch (e) { status.textContent = ""; avisar(e.message); }
}

function botaoImportar(rotulo) {
  const entrada = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: () => { const f = entrada.files[0]; entrada.value = ""; if (f) void importar(f); } });
  return el("div", {}, botao(rotulo, () => entrada.click(), { className: "principal largo" }), entrada);
}

// ---- troca pelo Wi-Fi com o computador (pedido de rede local; o navegador pede permissao)
const pedir = async (caminho, opcoes = {}) => {
  let r;
  try { r = await fetch(`${sync.url}${caminho}?t=${encodeURIComponent(sync.token)}`, { ...(sync.url.includes("127.0.0.1") ? {} : { targetAddressSpace: "local" }), cache: "no-store", signal: AbortSignal.timeout(15000), ...opcoes }); }
  catch { throw new Error("Não alcancei o computador. Confira se os dois estão na mesma rede Wi-Fi e se o QR Code ainda está aberto."); }
  if (!r.ok) throw new Error("O convite venceu. Gere um novo QR Code no computador.");
  return r;
};
async function receberDoComputador() {
  status.textContent = "Buscando o caderno no computador…";
  try {
    const dito = receber(await (await pedir("/caderno")).text());
    status.textContent = dito;
  } catch (e) { status.textContent = ""; avisar(e.message); }
}
async function enviar(c) {
  avisar(""); status.textContent = "Enviando…";
  try {
    await pedir("/respostas", { method: "POST", headers: { "Content-Type": "application/json" }, body: exportar(c, dados.respostas[c.id] ?? {}, new Date().toISOString()) });
    status.textContent = "Respostas entregues ao computador.";
  } catch (e) { status.textContent = ""; avisar(e.message); }
}
const botaoEnviar = (c, desligado) => sync && botao("Enviar respostas ao computador", () => void enviar(c), { className: "principal", disabled: desligado });

function baixar(c) {
  const url = URL.createObjectURL(new Blob([exportar(c, dados.respostas[c.id] ?? {}, new Date().toISOString())], { type: "application/json" }));
  el("a", { href: url, download: `respostas-${c.nome.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "caderno"}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = "Arquivo de respostas gerado.";
}

function inicio() {
  aberto = null;
  mostrar(
    el("h1", { textContent: "Meus cadernos" }),
    dados.cadernos.length ? el("ul", { className: "cadernos" }, ...dados.cadernos.map((c) => {
      const p = placar(c, dados.respostas[c.id] ?? {});
      return el("li", {},
        botao(c.nome, () => abrir(c), { className: "abrir" }),
        el("p", { className: "suave", textContent: `${p.feitas} de ${p.total} respondidas · ${p.certas} ${p.certas === 1 ? "certa" : "certas"} · ${p.erradas} ${p.erradas === 1 ? "errada" : "erradas"}` }),
        el("div", { className: "linha" },
          botaoEnviar(c, !p.feitas),
          botao("Exportar respostas", () => baixar(c), { disabled: !p.feitas }),
          botao("Apagar", () => { if (!confirm(`Apagar “${c.nome}” e as respostas deste celular?`)) return; dados.cadernos = dados.cadernos.filter((x) => x.id !== c.id); delete dados.respostas[c.id]; guardar(); inicio(); })));
    })) : el("p", { className: "suave", textContent: "Nenhum caderno ainda. No computador, envie um caderno fixo pelo Wi-Fi (QR Code) ou exporte o arquivo." }),
    botaoImportar("Importar caderno"),
    botao("Testar com 3 questões", () => abrir(adicionar(DEMO))));
}

// ---- cartoes: revisao rapida; errou volta para o fim da fila
let fila = null;
function telaCartoes() {
  const materias = [...new Set(cartoes.map((c) => c.materia || "Sem matéria"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const comecar = (lista) => { fila = [...lista]; cartaoDaVez(); };
  mostrar(
    el("h1", { textContent: "Cartões" }),
    cartoes.length ? el("div", {},
      el("p", { className: "suave", textContent: `${cartoes.length} ${cartoes.length === 1 ? "cartão" : "cartões"} neste celular.` }),
      botao("Rever todos", () => comecar(cartoes), { className: "principal largo" }),
      ...materias.map((m) => botao(m, () => comecar(cartoes.filter((c) => (c.materia || "Sem matéria") === m)), { className: "largo" })),
      botao("Apagar cartões deste celular", () => { if (!confirm("Apagar os cartões deste celular?")) return; cartoes = []; guardar("orbita-cartoes", cartoes); telaCartoes(); }, { className: "largo" }))
      : el("p", { className: "suave", textContent: "Nenhum cartão ainda. No computador, em Cartões, use “Levar para o celular”." }),
    botaoImportar("Importar cartões"));
}
function cartaoDaVez(virado = false) {
  const c = fila[0];
  if (!c) { status.textContent = "Revisão concluída."; return telaCartoes(); }
  const passar = (errou) => { fila.shift(); if (errou) fila.push(c); cartaoDaVez(); tela.focus(); };
  status.textContent = "";
  mostrar(
    botao("← Cartões", telaCartoes),
    el("p", { className: "suave", textContent: `${fila.length} na fila${c.materia ? ` · ${c.materia}` : ""}` }),
    el("p", { className: "enunciado", textContent: c.frente }),
    virado ? el("div", {}, el("p", { className: "enunciado verso", textContent: c.verso }), el("div", { className: "linha" }, botao("Errei", () => passar(true)), botao("Lembrei", () => passar(false), { className: "principal" })))
      : botao("Ver resposta", () => cartaoDaVez(true), { className: "principal largo" }));
}

// ---- lei seca
const POR_VEZ = 30, semAcento = (t) => t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
function telaLeis() {
  mostrar(
    el("h1", { textContent: "Lei Seca" }),
    leis.length ? el("ul", { className: "cadernos" }, ...leis.map((l) => el("li", {},
      botao(l.nome, () => lerArtigos(l), { className: "abrir" }),
      el("p", { className: "suave", textContent: `${l.artigos.length} artigos` }),
      botao("Apagar", () => { if (!confirm(`Apagar “${l.nome}” deste celular?`)) return; leis = leis.filter((x) => x !== l); guardar("orbita-leis", leis); telaLeis(); }))))
      : el("p", { className: "suave", textContent: "Nenhuma lei ainda. No computador, abra a lei e use “Levar para o celular”." }),
    botaoImportar("Importar lei"));
}
function lerArtigos(l) {
  let ate = POR_VEZ;
  const lista = el("div"), busca = el("input", { type: "search", ariaLabel: "Procurar nesta lei", placeholder: "Número do artigo ou palavras", oninput: () => { ate = POR_VEZ; desenhar(); } });
  const desenhar = () => {
    const w = semAcento(busca.value).split(" ").filter(Boolean), achados = l.artigos.filter(([, x]) => { const t = semAcento(x); return w.every((p) => t.includes(p)); });
    lista.replaceChildren(...achados.slice(0, ate).map(([, x]) => el("p", { className: "enunciado artigo", textContent: x })),
      ...(achados.length > ate ? [botao("Mostrar mais", () => { ate += POR_VEZ; desenhar(); }, { className: "largo" })] : []),
      ...(achados.length ? [] : [el("p", { className: "suave", textContent: "Nenhum artigo com isso nesta lei." })]));
  };
  status.textContent = "";
  mostrar(botao("← Leis", telaLeis), el("h1", { textContent: l.nome }), busca, lista);
  desenhar(); scrollTo(0, 0);
}

const TELAS = { questoes: inicio, cartoes: telaCartoes, lei: telaLeis };
function irPara(nova) {
  aba = nova; fila = null; status.textContent = "";
  for (const b of document.querySelectorAll("[data-aba]")) b.setAttribute("aria-current", b.dataset.aba === aba ? "page" : "false");
  TELAS[aba]();
}
for (const b of document.querySelectorAll("[data-aba]")) b.onclick = () => { avisar(""); irPara(b.dataset.aba); };

function abrir(c) {
  const r = dados.respostas[c.id] ?? {}, falta = c.itens.findIndex(([a, n]) => !r[chave(a, n)]);
  aberto = c; posicao = Math.max(0, falta); avisar(""); status.textContent = ""; questao();
}

function questao() {
  const c = aberto, [a, n] = c.itens[posicao], k = chave(a, n), q = c.questoes[k], r = (dados.respostas[c.id] ??= {}), feita = r[k];
  const ir = (p) => { posicao = p; status.textContent = ""; questao(); tela.focus(); scrollTo(0, 0); };
  const responderCom = el("button", { type: "submit", className: "principal", textContent: "Responder", disabled: true });
  const form = el("form", { onchange: () => { responderCom.disabled = false; }, onsubmit: (e) => {
      e.preventDefault(); const m = new FormData(form).get("r"); if (!m) return;
      r[k] = responder(q, m, new Date().toISOString()); guardar(); questao();
      status.textContent = r[k].acerto === null ? "Resposta guardada. Confira o gabarito e marque se acertou." : r[k].acerto ? "Você acertou." : `Você errou. A resposta certa é ${q.gabarito}.`;
    } },
    el("fieldset", { disabled: !!feita }, el("legend", { textContent: "Sua resposta" }), ...opcoes(q).map(([letra, t]) =>
      el("label", { className: !feita ? "" : q?.gabarito === letra ? "certa" : feita.marcada === letra && feita.acerto === false ? "errada" : "" },
        el("input", { type: "radio", name: "r", value: letra, checked: feita?.marcada === letra }), el("b", { textContent: letra }),
        el("span", { textContent: t + (feita && q?.gabarito === letra ? " (resposta certa)" : feita?.marcada === letra ? " (sua resposta)" : "") })))),
    !feita && responderCom);
  const marcar = (v) => { r[k] = { ...feita, acerto: v }; guardar(); questao(); status.textContent = v ? "Marcada como acerto." : "Marcada como erro."; };
  mostrar(
    botao("← Cadernos", () => { status.textContent = ""; inicio(); }),
    el("h1", { textContent: c.nome }),
    el("p", { className: "suave", textContent: `Questão ${posicao + 1} de ${c.itens.length}` }),
    (q?.materia || q?.assunto) && el("p", { className: "suave", textContent: [q.materia, q.assunto].filter(Boolean).join(" · ") }),
    q?.apoio && el("p", { className: "enunciado apoio", textContent: q.apoio }),
    q?.figura && el("p", { className: "suave", textContent: "Esta questão tem figura: veja no computador." }),
    el("p", { className: "enunciado", textContent: q?.enunciado ?? `Questão ${n} da sua prova. Este caderno não traz o texto: leia no computador ou no papel e marque a resposta aqui.` }),
    form,
    feita && !q?.gabarito && el("div", { className: "linha", role: "group", ariaLabel: "Como você foi" },
      botao("Acertei", () => marcar(true), { ariaPressed: String(feita.acerto === true) }),
      botao("Errei", () => marcar(false), { ariaPressed: String(feita.acerto === false) })),
    feita && botao("Refazer", () => { delete r[k]; guardar(); status.textContent = ""; questao(); }),
    el("nav", { className: "linha", ariaLabel: "Questões" },
      botao("Anterior", () => ir(posicao - 1), { disabled: !posicao }),
      botao("Próxima", () => ir(posicao + 1), { disabled: posicao === c.itens.length - 1 })),
    botaoEnviar(c, !placar(c, r).feitas),
    botao("Exportar respostas", () => baixar(c), { disabled: !placar(c, r).feitas }));
}

const temaAtual = () => document.documentElement.dataset.tema ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro");
function aplicarTema(t) {
  if (t) document.documentElement.dataset.tema = t;
  const b = document.getElementById("tema");
  b.textContent = temaAtual() === "escuro" ? "Tema claro" : "Tema escuro";
}
document.getElementById("tema").onclick = () => { const t = temaAtual() === "escuro" ? "claro" : "escuro"; try { localStorage.setItem("orbita-tema", t); } catch { /* so nao lembra */ } aplicarTema(t); };

try {
  aplicarTema(localStorage.getItem("orbita-tema"));
  const x = JSON.parse(localStorage.getItem(GUARDA) ?? "null");
  if (Array.isArray(x?.cadernos) && x.respostas) dados = x;
  const c = JSON.parse(localStorage.getItem("orbita-cartoes") ?? "[]"), l = JSON.parse(localStorage.getItem("orbita-leis") ?? "[]");
  if (Array.isArray(c)) cartoes = c;
  if (Array.isArray(l)) leis = l;
} catch { avisar("Não foi possível ler o que estava guardado neste celular."); }
irPara("questoes");
if (sync) void receberDoComputador();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => avisar("O modo offline não pôde ser ativado. Abra por um endereço https."));
