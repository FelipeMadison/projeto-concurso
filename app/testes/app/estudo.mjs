// Funcoes da 0.13.0: materiais novos, cartoes, edital, versoes da redacao, acertos inseguros, versao e acervo, e abrir sem as questoes.
// Uso: node testes/app/estudo.mjs <exe de teste> <pasta das capturas> <material.db> <acervo.db>
// O material e copiado para uma pasta temporaria e recebe os campos de exemplo ali; os originais nao mudam.
import { readFileSync, writeFileSync, rmSync, copyFileSync, mkdtempSync } from "node:fs"; import { join, resolve } from "node:path"; import { tmpdir } from "node:os"; import { pathToFileURL } from "node:url"; import { DatabaseSync } from "node:sqlite";
const [exe, saida, material, acervo] = process.argv.slice(2), base = readFileSync(join(import.meta.dirname, "percurso.mjs"), "utf8"), corte = base.search(/^try \{/m);
const pasta = mkdtempSync(join(tmpdir(), "concurso-material-")), copiado = join(pasta, "material.db"); copyFileSync(resolve(material), copiado);
const exemplo = {};
{ const d = new DatabaseSync(copiado), ler = (k) => JSON.parse(d.prepare("SELECT valor FROM material WHERE chave=?").get(k).valor), por = (k, v) => d.prepare("UPDATE material SET valor=? WHERE chave=?").run(JSON.stringify(v), k);
  const f = ler("ficha:Língua Portuguesa"), [a, b] = f.topicos;
  for (const [i, t] of [a, b].entries()) Object.assign(t, {
    resolvido: { problema: "Exemplo " + (i + 1) + ": em \"Fazem dois anos que não o vejo\", a concordância está correta?", passos: ["Localize o verbo: fazer indicando tempo decorrido.", "Nesse sentido ele é impessoal e fica na terceira pessoa do singular.", "Reescreva a frase com o verbo no singular."], resultado: "Faz dois anos que não o vejo.", confira: "Troque por \"há dois anos\": o verbo também não varia." },
    quadro: { titulo: "Verbos impessoais mais cobrados", colunas: ["Verbo", "Quando é impessoal", "Exemplo correto", "Erro frequente"], linhas: [["haver", "no sentido de existir ou ocorrer", "Houve muitas reclamações.", "Houveram muitas reclamações."], ["fazer", "tempo decorrido ou clima", "Faz três meses.", "Fazem três meses."]] },
    erros: [{ errado: "Houveram muitos problemas.", certo: "Houve muitos problemas.", porque: "Haver no sentido de existir não tem sujeito." }, { errado: "Vão fazer cinco anos.", certo: "Vai fazer cinco anos.", porque: "A impessoalidade passa para o verbo auxiliar." }],
    cartoes: [1, 2].map((n) => ({ id: "c" + "abcdef" + "00" + i + n, frente: "Cartão de teste " + (i + 1) + "." + n + ": haver no sentido de existir vai para o plural?", verso: "Não. Fica no singular: houve muitos casos." })),
  });
  for (const t of f.topicos.slice(2)) t.cartoes = []; // sessao pequena e conhecida, seja qual for o conteudo
  por("ficha:Língua Portuguesa", f); exemplo.topico = a.nome;
  const ind = ler("indice"), lei = ind.leis.find((x) => !/^S(UM|V)/.test(x.sigla)); lei.versao = ""; delete lei.baixada; por("indice", ind); const l = ler("lei:" + lei.sigla); l.versao = ""; delete l.baixada; por("lei:" + lei.sigla, l); exemplo.lei = lei.nome; d.close(); }
const teste = String.raw`
const { basename } = await import("node:path");
const exemplo = JSON.parse(process.env.CONCURSO_EXEMPLO), ACERVO = process.env.CONCURSO_ACERVO_REAL;
const { DatabaseSync } = await import("node:sqlite");
const J = JSON.stringify, problemas = [];
const tamanho = (w, h = 900) => cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const tema = (v) => js("document.documentElement.dataset.tema=" + J(v));
const largo = () => js("document.documentElement.scrollWidth<=innerWidth");
const espremido = () => js("[...document.querySelectorAll('main *')].filter((d)=>[...d.childNodes].some((n)=>n.nodeType===3&&n.textContent.trim().length>5)).filter((d)=>{const r=d.getBoundingClientRect();return r.width>0&&r.width<90&&r.height>r.width*1.6&&r.height>90}).map((d)=>d.textContent.slice(0,40))");
/** Captura so o elemento, inteiro, nas duas larguras e nos dois temas, e anota o que sobra ou espreme. */
const cabe = async (nome, sel) => {
  for (const w of [1280, 760, 400]) for (const t of ["claro", "escuro"]) {
    await tamanho(w); await tema(t); await js("document.querySelector(" + J(sel) + ").scrollIntoView()"); await dorme(250);
    const r = await js("(()=>{const r=document.querySelector(" + J(sel) + ").getBoundingClientRect();return {x:0,y:Math.max(0,r.top+scrollY-12),width:innerWidth,height:Math.min(2600,r.height+24),scale:1}})()");
    writeFileSync(join(saida, nome + "-" + w + "-" + t + ".png"), Buffer.from((await cdp("Page.captureScreenshot", { captureBeyondViewport: true, clip: r })).data, "base64"));
    if (!(await largo())) problemas.push(nome + " " + w + " " + t + ": rolagem horizontal da pagina (" + (await js("document.documentElement.scrollWidth+' > '+innerWidth")) + ")");
    const e = await espremido(); if (e.length) problemas.push(nome + " " + w + " " + t + ": texto espremido " + J(e));
  }
  await tamanho(1280); await tema("claro");
};
const clica = (expr) => js("(()=>{const e=" + expr + ";if(!e)throw Error(" + J("sem elemento: " + expr) + ");e.click()})()");
const escreve = (expr, v) => js("(()=>{const e=" + expr + ";Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e," + J(v) + ");e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}))})()");
const linha = (t) => clica("[...document.querySelectorAll('.catalogo button')].find(b=>b.querySelector('strong').firstChild.textContent===" + J(t) + ")");
const titulo = (t) => ate("document.querySelector('h1')?.textContent===" + J(t));
const webviews = () => execFileSync("powershell.exe", ["-NoProfile", "-Command", "(Get-CimInstance Win32_Process -Filter \"Name='msedgewebview2.exe'\" | Where-Object { $_.CommandLine -like '*" + basename(perfil) + "*' }).ProcessId"], { windowsHide: true }).toString().split(/\s+/).filter(Boolean);
const soltar = async (de) => { const t0 = Date.now(); let l = webviews(); while (l.length && Date.now() - t0 < 15000) { await dorme(500); l = webviews(); } if (l.length) { console.log("   " + de + ": WebView2 continuou aberto 15 s depois do aplicativo sair (" + l.length + " processos)"); for (const p of l) try { execFileSync("taskkill", ["/PID", p, "/T", "/F"], { stdio: "ignore", windowsHide: true }); } catch {} await dorme(1000); } };
// fecha como a pessoa fecharia; se a janela nao voltar, anota e tenta de novo
const reabrir = async () => {
  ws?.close(); // o depurador ligado pode segurar o WebView2
  if (filho.exitCode === null && filho.signalCode === null) { filho.stdin.write("fechar\n"); await Promise.race([new Promise((r) => filho.once("exit", r)), dorme(15000)]); if (filho.exitCode === null) problemas.push("fechar a janela nao encerrou o aplicativo em 15 s"); await matar(); }
  await soltar("reabrir");
  try { await abrir(); } catch (e) { problemas.push("janela nao abriu na primeira reabertura: " + e.message); await matar(); await soltar("segunda tentativa"); await abrir(); }
  await tamanho(1280);
};
const comPrazo = (p) => Promise.race([p, dorme(5000)]);
let feitos = 0;
const item = async (nome, fn) => { try { await fn(); passo(nome); feitos++; } catch (e) { console.log("FALHOU", nome, "::", e.message); process.exitCode = 1; await comPrazo(foto("falha-" + nome.slice(0, 2).trim()).catch(() => {})); await reabrir().catch((x) => console.log("nao reabriu", x.message)); } };
try {
  await abrir(); await tamanho(1280);
  await item("7 abre so com o material", async () => {
    await ate(tem("O arquivo de questões não está neste computador")); await foto("07-sem-acervo-questoes");
    await aba("Materiais"); await ate("document.querySelectorAll('.catalogo > li').length>10"); await foto("07-sem-acervo-materiais");
    await aba("Redação"); await ate("document.querySelectorAll('.catalogo > li').length>3"); await foto("07-sem-acervo-redacao");
  });
  const materiais = async () => { await aba("Materiais"); for (let i = 0; i < 5 && (await js("!!document.querySelector('.volta')")); i++) { await js("document.querySelector('.volta').click()"); await dorme(150); } };
  const abrirTopico = async () => { await materiais(); await linha("Língua Portuguesa"); await titulo("Língua Portuguesa"); await ate("document.querySelectorAll('.topico:not(.extra)').length>2"); await clica("[...document.querySelectorAll('.topico > summary')].find(s=>s.querySelector('span').firstChild.textContent===" + J(exemplo.topico) + ")"); await ate("!!document.querySelector('.topico[open] .quadro')"); };
  await item("1 materiais: quadro, exemplo resolvido, erros comuns", async () => {
    await abrirTopico(); const T = "document.querySelector('.topico[open]')";
    assert.equal(await js(T + ".querySelectorAll('.quadro tbody tr').length"), 2);
    const passos = T + ".querySelector('.solucao ol')";
    assert.equal(await js(passos + ".checkVisibility()"), false, "passos visiveis antes de pedir");
    const erros = "[..." + T + ".querySelectorAll('summary')].find(s=>s.textContent.startsWith('Erros comuns'))";
    assert.equal(await js(erros + ".textContent"), "Erros comuns (2)");
    await cabe("01-topico-fechado", ".topico[open]");
    await clica("[..." + T + ".querySelectorAll('summary')].find(s=>s.textContent==='Ver passos e resultado')"); await dorme(100);
    assert.equal(await js(passos + ".checkVisibility()"), true); await clica(erros); await dorme(100);
    assert.ok(await js(tem("Houve muitos problemas.")));
    await cabe("01-topico-aberto", ".topico[open]");
  });
  await item("1b lei sem data", async () => {
    await materiais(); await botao("Leis"); const l = "[...document.querySelectorAll('.catalogo button')].find(b=>b.querySelector('strong').firstChild.textContent===" + J(exemplo.lei) + ")";
    await ate("!!" + l); const texto = await js(l + ".querySelector('small').textContent"); console.log("   lista:", texto); assert.match(texto, /Data não informada$/);
    await clica(l); await ate("!!document.querySelector('.lei p')"); const t = await js("document.querySelector('main p.suave').textContent"); console.log("   lei:", t); assert.match(t, /^Data não informada\. /); await foto("01-lei-sem-data");
  });
  await item("2 cartoes por teclado e agenda depois de reabrir", async () => {
    const vista = async () => { await materiais(); await botao("Cartões"); await ate(tem("Para hoje")); };
    await vista(); await ate(tem("Nada para rever agora")); await cabe("02-cartoes-vista", "main");
    await linha("Língua Portuguesa"); await ate("!!document.querySelector('.memoria .frente')");
    const pos = () => js("document.querySelector('.memoria p').textContent.split(' · ')[0]"), virado = () => js("!!document.querySelector('.memoria .verso')");
    assert.equal(await pos(), "Cartão 1 de 4"); assert.equal(await virado(), false); await cabe("02-cartao-frente", ".memoria");
    const aperta = async (key, vk) => { await cdp("Input.dispatchKeyEvent", { type: "keyDown", key, text: key, windowsVirtualKeyCode: vk }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key, windowsVirtualKeyCode: vk }); await dorme(150); };
    await aperta("2", 50); assert.equal(await pos(), "Cartão 1 de 4", "tecla 2 sem ver a resposta nao pode avancar");
    await aperta(" ", 32); assert.equal(await virado(), true, "Espaco nao virou"); await cabe("02-cartao-verso", ".memoria");
    await aperta("2", 50); await ate("document.querySelector('.memoria p').textContent.startsWith('Cartão 2 de 4')");
    await aperta(" ", 32); assert.equal(await virado(), true, "Espaco nao virou o segundo"); await aperta("1", 49); await ate("document.querySelector('.memoria p').textContent.startsWith('Cartão 3 de 4')");
    await reabrir(); await vista(); await ate(tem("Nada para rever agora")); await linha("Língua Portuguesa"); await ate("!!document.querySelector('.memoria .frente')");
    assert.equal(await pos(), "Cartão 1 de 2", "os respondidos voltaram antes da data"); assert.match(await js("document.querySelector('.memoria .frente').textContent"), /2\.1/);
  });
  const form = "document.querySelector('form.edital')", campo = (rotulo) => "[..." + form + ".querySelectorAll('label')].find(l=>l.firstChild.textContent===" + J(rotulo) + ")?.querySelector('input,textarea,select')";
  const marca = (rotulo) => "document.querySelector(" + J('input[aria-label="' + rotulo + '"]') + ")";
  const plano = async () => { await aba("Plano de hoje"); await ate("!!document.querySelector('.edital')"); };
  const abrirMaterias = () => js("document.querySelectorAll('.edital details').forEach(d=>d.open=true)");
  const barras = () => js("[...document.querySelectorAll('.edital > .ed-barras span')].map(s=>s.textContent)");
  const colar = async (materia, texto) => { await escreve(campo("Nome da matéria"), materia); await escreve(campo("Conteúdo copiado do edital"), texto); await botao("Separar em tópicos"); await ate(tem("tópicos separados")); };
  await item("3 edital: cadastro, marcas, segundo edital, reabrir e editar", async () => {
    await plano(); await botao("Cadastrar edital"); await ate("!!" + form);
    await botao("Salvar edital"); await ate("!!document.querySelector('form.edital [role=alert]')"); console.log("   vazio:", await js("document.querySelector('form.edital [role=alert]').innerText.replace(/\\n/g,' | ')"));
    await escreve(campo("Nome do concurso"), "Tribunal Teste"); await escreve(campo("Banca (opcional)"), "Cebraspe"); await escreve(campo("Data da prova (opcional)"), "2027-06-20");
    await ate("!" + campo("Matéria") + ".disabled"); await escreve(campo("Matéria"), "Direito Administrativo"); await botao("Adicionar matéria");
    await colar("Legislação Interna", "1 Regimento interno do tribunal. 2 Código de ética do servidor. 3 Organização judiciária."); await cabe("03-edital-cadastro", "form.edital");
    await botao("Salvar edital"); await ate("!!document.querySelector('.edital h3')&&!" + form); await abrirMaterias();
    const rotulos = await js("[...document.querySelectorAll('.edital details')].map(d=>[...d.querySelectorAll('.ed-topicos li > span')].map(s=>s.textContent))"); console.log("   topicos:", rotulos.map((x) => x.length).join("+"), J(rotulos[1]));
    assert.equal(rotulos.length, 2); assert.equal(rotulos[1].length, 3);
    const quero = ["Teoria: " + rotulos[0][0], "Questões: " + rotulos[0][0], "Teoria: " + rotulos[1][0], "Revisão: " + rotulos[1][1]];
    for (const r of quero) { await clica(marca(r)); await dorme(250); assert.equal(await js(marca(r) + ".checked"), true, r); }
    const antes = await barras(); console.log("   progresso:", antes.join(" | ")); assert.match(antes[0], /^2 de /); assert.match(antes[1], /^1 de /); assert.match(antes[2], /^1 de /);
    await cabe("03-edital", ".edital");
    await botao("Editar"); await ate("!!" + form); await escreve(campo("Nome do concurso"), "Tribunal Teste renomeado"); await botao("Salvar edital"); await ate("!" + form); await dorme(1000); console.log("   renomear logo apos criar, titulo:", J(await js("document.querySelector('.edital h3').textContent")));
    await botao("Editar"); await ate("!!" + form); await escreve(campo("Nome do concurso"), "Tribunal Teste"); await botao("Salvar edital"); await ate("!" + form); await dorme(500);
    await botao("Novo edital"); await ate("!!" + form); await escreve(campo("Nome do concurso"), "Prefeitura Teste"); await colar("Legislação Interna", "1 Regimento interno do tribunal. 2 Código de ética do servidor."); await botao("Salvar edital"); await ate("document.querySelector('.edital h3')?.textContent==='Prefeitura Teste'");
    assert.match((await barras())[0], /^0 de 2/, "segundo edital herdou marcas");
    await abrirMaterias(); await clica(marca("Questões: " + rotulos[1][1])); await dorme(300);
    await reabrir(); await plano(); const sel = "document.querySelector('.edital > label select')"; await ate("!!" + sel);
    const escolher = async (nome) => { await escreve(sel, await js("[..." + sel + ".options].find(o=>o.textContent===" + J(nome) + ").value")); await ate("document.querySelector('.edital h3').textContent===" + J(nome)); await abrirMaterias(); };
    console.log("   edital lembrado ao reabrir:", await js("document.querySelector('.edital h3').textContent"));
    await escolher("Tribunal Teste"); assert.deepEqual(await barras(), antes); for (const r of quero) assert.equal(await js(marca(r) + ".checked"), true, "perdeu " + r);
    await cabe("03-edital-dois", ".edital");
    await escolher("Prefeitura Teste"); assert.match((await barras())[1], /^1 de 2/);
    await escolher("Tribunal Teste"); await botao("Editar"); await ate("!!" + form); await escreve(campo("Nome do concurso"), "Tribunal Teste 2027");
    const area = form + ".querySelector('fieldset textarea[rows=\"8\"]')"; await escreve(area, (await js(area + ".value")) + "\nNoções de arquivologia"); console.log("   antes de salvar:", J(await js("[..." + form + ".querySelectorAll('input[type=text]')].map(x=>x.value)")), await js(form + ".querySelectorAll('textarea[rows=\\\"8\\\"]').length")); await botao("Salvar edital"); await dorme(1500); console.log("   depois de salvar: form", await js("!!" + form), "titulo", J(await js("document.querySelector('.edital h3')?.textContent")), "erro", J(await js("document.querySelector('.edital [role=alert]')?.textContent??null"))); console.log("   gravados:", J(await js("window.__TAURI_INTERNALS__.invoke('gerais').then(g=>g.filter(x=>x.tipo==='edital').map(x=>[x.corpo.id.slice(0,4),x.corpo.nome,x.corpo.materias.map(m=>m.topicos.length).join('+')]))"))); await ate("!" + form); await dorme(1000); const h = await js("document.querySelector('.edital h3').textContent"); await aba("Ajustes"); await plano(); const h2 = await js("document.querySelector('.edital h3').textContent"); console.log("   titulo depois de editar:", J(h), "apos trocar de aba:", J(h2)); if (h !== "Tribunal Teste 2027") problemas.push("editar edital: titulo continuou " + J(h)); await abrirMaterias();
    for (const r of quero) assert.equal(await js(marca(r) + ".checked"), true, "editar perdeu " + r);
    const depois = await barras(); console.log("   depois de editar:", depois.join(" | ")); assert.equal(depois[0].split(" ")[0], "2");
  });
  await item("4 redacao: duas versoes e estimativa parcial do Enem", async () => {
    await aba("Redação"); await linha("Enem"); await titulo("Enem"); await botao("Escrever"); await ate("!!document.querySelector('.escrita textarea')");
    if (await js("!!document.querySelector('input[maxlength=\"600\"]')")) await escreve("document.querySelector('input[maxlength=\"600\"]')", "Desafios da leitura no Brasil");
    const v1 = "A leitura ainda é um desafio no país.\nMuitas escolas não têm biblioteca aberta.\nPortanto, o poder público deve agir.";
    const v2 = "A leitura ainda é um grande desafio no país.\nMuitas escolas não têm biblioteca aberta.\nAlém disso, o livro custa caro para muitas famílias.\nPortanto, o poder público deve ampliar as bibliotecas.";
    const sels = "document.querySelectorAll('.modos select')", notas = async (l) => { for (const [i, v] of l.entries()) await escreve(sels + "[" + i + "]", String(v)); };
    await escreve("document.querySelector('.escrita textarea')", v1); await botao("Terminei"); await ate(sels + ".length===5"); await notas([120, 160, 80]); await ate(tem("Parcial: 3 de 5 competências")); assert.ok(!(await js(tem("Sua estimativa:"))));
    await botao("Guardar avaliação"); await ate(tem("Avaliação guardada.")); await cabe("04-avaliacao-parcial", "main");
    await botao("Reescrever"); await ate("!document.querySelector('.escrita textarea').readOnly"); await escreve("document.querySelector('.escrita textarea')", v2); await botao("Terminei"); await ate(sels + ".length===5");
    assert.equal(await js("[..." + sels + "].filter(s=>s.value).length"), 0, "a nova versao herdou notas"); await notas([160, 160, 120, 160, 120]); await ate(tem("Sua estimativa: 720 de 1000")); await botao("Guardar avaliação"); await ate(tem("Avaliação guardada."));
    await botao("Comparar versões"); await ate("!!document.querySelector('.versoes ins')");
    const lados = await js("[...document.querySelectorAll('.lado-versao')].map(x=>x.innerText.replace(/\\n+/g,' / '))"); console.log("   lados:", J(lados));
    assert.match(lados[0], /Parcial: 3 de 5/); assert.match(lados[1], /720 de 1000/); console.log("   tipos:", J(await js("[...document.querySelectorAll('.versoes-texto small')].map(x=>x.textContent)")));
    await cabe("04-comparar", ".versoes");
    const op = "document.querySelectorAll('.versoes select')"; await escreve(op + "[0]", "1"); await ate(tem("Escolha duas versões diferentes."));
    await reabrir(); await aba("Redação"); await ate(tem("Meus textos (1)")); await botao("Meus textos (1)"); await clica("document.querySelector('.catalogo button')"); await ate("!!document.querySelector('.escrita textarea')"); await ate(tem("Comparar versões")); await botao("Comparar versões"); await ate("!!document.querySelector('.versoes ins')");
  });
  await item("6 versao e acervo, sem publicacao", async () => {
    await aba("Ajustes"); await ate(tem("Versão e acervo")); await ate(tem("Nenhum arquivo de questões neste computador"));
    const s = "document.querySelector('#t-versao').parentElement"; await js(s + ".setAttribute('data-teste','versao')"); await cabe("06-versao", "[data-teste=versao]");
    const t0 = Date.now(); await botao("Procurar versão nova"); let r = ""; for (let i = 0; i < 200 && !r; i++) { await dorme(100); r = await js(s + ".querySelector('[role=alert]')?.textContent??([..." + s + ".querySelectorAll('[role=status]')].map(x=>x.textContent).join(' '))"); }
    console.log("   resposta em", Date.now() - t0, "ms:", r); assert.match(r, /Ainda não há versão publicada|Não foi possível procurar|Você está na versão mais nova|Há a versão/); assert.ok(await js("[...document.querySelectorAll('button')].some(b=>b.textContent==='Procurar versão nova'&&!b.disabled)"));
    await js(s + ".setAttribute('data-teste','versao')"); await cabe("06-versao-erro", "[data-teste=versao]"); await aba("Materiais"); await aba("Ajustes");
  });
  await item("5 revisao: acertos inseguros grava e persiste", async () => {
    process.env.CONCURSO_ACERVO_TESTE = ACERVO; await reabrir();
    const d = new DatabaseSync(ACERVO, { readOnly: true }), um = (s, ...a) => Object.values(d.prepare(s).get(...a) ?? {})[0];
    const art = "document.querySelectorAll('article.q')[0]";
    await aba("Questões"); await ate("document.querySelectorAll('article.q .alternativas').length>0&&!document.querySelector('.papel').innerText.includes('Abrindo…')");
    const cod = await js(art + ".querySelector('.q-cod').textContent"), prova = await js("[..." + art + ".querySelectorAll('.ficha span')].at(-1).textContent.replace(/^Prova: /,'')");
    const g = um("SELECT q.gabarito FROM item i JOIN questao q ON q.id=i.questao JOIN prova p ON p.id=i.prova WHERE i.codigo=? AND p.nome=?", cod, prova); d.close();
    await clica(art + ".querySelector('.alternativas input[value=\"" + g + "\"]')"); await clica("[..." + art + ".querySelectorAll('button')].find(b=>b.textContent.trim()==='Dúvida')"); await clica("[..." + art + ".querySelectorAll('button')].find(b=>b.textContent.trim()==='Responder'&&!b.disabled)"); await ate(tem("Você acertou"));
    const caixa = "[...document.querySelectorAll('label')].find(l=>l.textContent.includes('Incluir acertos por chute ou dúvida'))?.querySelector('input')";
    await plano(); await ate("!!" + caixa); assert.equal(await js(caixa + ".checked"), false); assert.ok(!(await js(tem("As próximas questões voltam"))));
    await clica(caixa); await ate(caixa + ".checked"); await ate(tem("As próximas questões voltam")); await js(caixa + ".parentElement.parentElement.scrollIntoView()"); await dorme(200); await foto("05-inseguros-marcado");
    await reabrir(); await plano(); await ate("!!" + caixa); assert.equal(await js(caixa + ".checked"), true, "nao persistiu"); assert.ok(await js(tem("As próximas questões voltam")));
    await cabe("05-plano", "main");
  });
  console.log("itens certos:", feitos, "de 8"); console.log("problemas de layout:", problemas.length); for (const p of problemas) console.log("  ", p); console.log("erros no console:", J(falhas));
  if (problemas.length || falhas.length) process.exitCode = 1; else if (feitos === 8) console.log("ESTUDO COMPLETO");
} catch (e) { await comPrazo(foto("falha").catch(() => {})); console.log("FALHOU", e.stack, falhas); process.exitCode = 1; } finally { await matar(); await soltar("fim"); process.exit(); }`;
const pronto = join(import.meta.dirname, ".estudo-pronto.mjs"); writeFileSync(pronto, base.slice(0, corte) + teste);
Object.assign(process.env, { CONCURSO_MATERIAL_TESTE: copiado, CONCURSO_ACERVO_TESTE: "sem-acervo", CONCURSO_ACERVO_REAL: resolve(acervo), CONCURSO_EXEMPLO: JSON.stringify(exemplo) });
process.on("exit", () => { rmSync(pronto, { force: true }); try { rmSync(pasta, { recursive: true, force: true }); } catch {} });
process.argv = [process.argv[0], pronto, resolve(exe), "sem.pdf", resolve(saida)]; await import(pathToFileURL(pronto).href);
