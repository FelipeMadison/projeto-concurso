import { DEMO, MAX_BYTES, chave, exportar, lerCaderno, opcoes, placar, responder } from "./logica.js";

const GUARDA = "orbita-cadernos", tela = document.getElementById("tela"), aviso = document.getElementById("aviso"), status = document.getElementById("status");
let dados = { cadernos: [], respostas: {} }, aberto = null, posicao = 0;

function avisar(t) { aviso.textContent = t; aviso.hidden = !t; }
function guardar() {
  try { localStorage.setItem(GUARDA, JSON.stringify(dados)); }
  catch { avisar("Não foi possível guardar no celular. Exporte as respostas antes de fechar."); }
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

async function importar(arquivo) {
  avisar(""); status.textContent = "Lendo o arquivo…";
  try {
    if (arquivo.size > MAX_BYTES) throw new Error("O arquivo é grande demais para um caderno.");
    const c = adicionar(await arquivo.text());
    inicio();
    status.textContent = `Caderno “${c.nome}” importado, com ${c.itens.length} ${c.itens.length === 1 ? "questão" : "questões"}.`;
  } catch (e) { status.textContent = ""; avisar(e.message); }
}

function baixar(c) {
  const url = URL.createObjectURL(new Blob([exportar(c, dados.respostas[c.id] ?? {}, new Date().toISOString())], { type: "application/json" }));
  el("a", { href: url, download: `respostas-${c.nome.replace(/[^\p{L}\p{N} _-]/gu, "").trim() || "caderno"}.json` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  status.textContent = "Arquivo de respostas gerado.";
}

function inicio() {
  aberto = null;
  const entrada = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: () => { const f = entrada.files[0]; entrada.value = ""; if (f) void importar(f); } });
  mostrar(
    el("h1", { textContent: "Meus cadernos" }),
    dados.cadernos.length ? el("ul", { className: "cadernos" }, ...dados.cadernos.map((c) => {
      const p = placar(c, dados.respostas[c.id] ?? {});
      return el("li", {},
        botao(c.nome, () => abrir(c), { className: "abrir" }),
        el("p", { className: "suave", textContent: `${p.feitas} de ${p.total} respondidas · ${p.certas} ${p.certas === 1 ? "certa" : "certas"} · ${p.erradas} ${p.erradas === 1 ? "errada" : "erradas"}` }),
        el("div", { className: "linha" },
          botao("Exportar respostas", () => baixar(c), { disabled: !p.feitas }),
          botao("Apagar", () => { if (!confirm(`Apagar “${c.nome}” e as respostas deste celular?`)) return; dados.cadernos = dados.cadernos.filter((x) => x.id !== c.id); delete dados.respostas[c.id]; guardar(); inicio(); })));
    })) : el("p", { className: "suave", textContent: "Nenhum caderno ainda. No computador, exporte um caderno fixo e envie o arquivo para o celular." }),
    botao("Importar caderno", () => entrada.click(), { className: "principal" }), entrada,
    botao("Testar com 3 questões", () => abrir(adicionar(DEMO))));
}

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
} catch { avisar("Não foi possível ler o que estava guardado neste celular."); }
inicio();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => avisar("O modo offline não pôde ser ativado. Abra por um endereço https."));
