// Resolucoes comentadas, alternativas deslocadas do Enem, edital durante o envio e teclas dos cartoes.
// Uso: node testes/app/resolucao.mjs <exe de teste> <pasta das capturas> <material.db> <acervo.db>
// O material e copiado para uma pasta temporaria; os originais nao mudam.
import { readFileSync, writeFileSync, rmSync, copyFileSync, mkdtempSync } from "node:fs"; import { join, resolve } from "node:path"; import { tmpdir } from "node:os"; import { pathToFileURL } from "node:url";
const [exe, saida, material, acervo] = process.argv.slice(2), base = readFileSync(join(import.meta.dirname, "percurso.mjs"), "utf8"), corte = base.search(/^try \{/m);
const pasta = mkdtempSync(join(tmpdir(), "concurso-material-")), copiado = join(pasta, "material.db"); copyFileSync(resolve(material), copiado);
const teste = String.raw`
const { DatabaseSync } = await import("node:sqlite");
const { arrumarEnem } = await import("../../src/nucleo/enem.ts");
const d = new DatabaseSync(process.env.CONCURSO_ACERVO_TESTE, { readOnly: true }), m = new DatabaseSync(process.env.CONCURSO_MATERIAL_TESTE, { readOnly: true });
const J = JSON.stringify, um = (s, ...a) => Object.values(d.prepare(s).get(...a) ?? {})[0], mat = (k) => JSON.parse(m.prepare("SELECT valor FROM material WHERE chave=?").get(k).valor);
const lista = mat("resolucoes"), comResolucao = new Set(lista.map(([, h]) => h));
const validas = JSON.parse(um("SELECT valor FROM meta WHERE nome='indice'")).p.length, nums = (x) => x.toLocaleString("pt-BR") + (x === 1 ? " questão" : " questões");
const conta = (n) => ate("document.querySelector('.contagem strong')?.textContent===" + J(nums(n)), "contagem " + nums(n));
const art = (k) => "document.querySelectorAll('article.q')[" + k + "]";
const prontas = () => ate("document.querySelectorAll('article.q .alternativas').length>0&&!document.querySelector('.papel').innerText.includes('Abrindo…')");
const tamanho = (w, h = 900) => cdp("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: false });
const tema = (v) => js("document.documentElement.dataset.tema=" + J(v));
const semRolagem = async (onde) => assert.ok(await js("document.documentElement.scrollWidth<=innerWidth"), "rolagem horizontal em " + onde);
const enter = async () => { await cdp("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, text: "\r" }); await cdp("Input.dispatchKeyEvent", { type: "keyUp", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 }); };
const junto = (s) => String(s).replace(/\s+/g, "");
/** Numero no banco da questao que esta no cartao k. */
const qual = async (k) => { const [cod, prova] = await js("[" + art(k) + ".querySelector('.q-cod').textContent, [..." + art(k) + ".querySelectorAll('.ficha span')].at(-1).textContent.replace(/^Prova: /,'')]"); return d.prepare("SELECT q.id,q.gabarito,q.h FROM item i JOIN questao q ON q.id=i.questao JOIN prova p ON p.id=i.prova WHERE i.codigo=? AND p.nome=?").get(cod, prova); };
const responder = async (k, l) => { await js(art(k) + ".querySelector('.alternativas input[value=\"" + l + "\"]').click()"); await ate("[..." + art(k) + ".querySelectorAll('button')].some(b=>b.textContent.trim()==='Responder'&&!b.disabled)"); await js("[..." + art(k) + ".querySelectorAll('button')].find(b=>b.textContent.trim()==='Responder').click()"); await ate("!!" + art(k) + ".querySelector('.visto')"); };
const quantasResolucoes = () => js("document.querySelectorAll('.resolucao').length");
const botaoFiltro = "document.querySelector('button.so-resolucao')";
const ligado = () => js(botaoFiltro + "?.getAttribute('aria-pressed')");
const filtroResolucao = async () => { await js(botaoFiltro + ".click()"); };
const abrirPorTeclado = async (det) => {
  await js(det + ".querySelector('summary').focus()"); await enter(); await ate(det + ".open&&!!" + det + ".querySelector('h3')", "resolucao abre com Enter");
};
const confereTexto = async (det, q) => {
  const r = mat("resolucao:" + q.h), texto = junto(await js(det + ".textContent"));
  assert.equal(r.gabarito, q.gabarito, "gabarito da resolucao difere do banco");
  for (const t of ["O que a questão cobra", "Caminho", "Alternativas", "Para guardar", r.cobra, r.guarde, ...r.caminho, ...r.alternativas.map((a) => a.porque), ...r.base.map((b) => b.trim().replace(/[.]$/, ""))]) assert.ok(texto.includes(junto(t)), "falta na resolucao: " + t.slice(0, 80));
  assert.equal(await js(det + ".querySelectorAll('li.certa, ul > li').length") >= r.alternativas.length, true);
  assert.deepEqual(await js("[..." + det + ".querySelectorAll('ul > li > b')].map(b=>b.textContent)"), r.alternativas.map((a) => a.letra));
  assert.deepEqual(await js("[..." + det + ".querySelectorAll('li.certa')].map(l=>l.querySelector('b').textContent+'|'+l.querySelector('strong').textContent.trim())"), [q.gabarito + "|Resposta certa."]);
};
let feitos = 0, itens = 0;
const item = async (nome, fn) => { itens++; try { await fn(); passo(nome); feitos++; } catch (e) { console.log("FALHOU", nome, "::", e.message.slice(0, 700)); process.exitCode = 1; await foto("falha-resolucao-" + itens).catch(() => {}); } };
/** Volta a lista sem filtros. */
const lista0 = async () => { await js("document.querySelector('dialog[open]')?.close()"); await aba("Questões"); if (await js("[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Limpar filtros')")) await botao("Limpar filtros"); await conta(validas); await prontas(); };
try {
  await abrir(); await tamanho(1280); await aba("Questões"); await conta(validas); await prontas();

  await item("filtro Com resolucao comentada: conta, tira e continua ao trocar de tela", async () => {
    assert.ok(lista.length >= 204, "esperava ao menos 204 resolucoes, veio " + lista.length); await ate("!!" + botaoFiltro); assert.equal(await ligado(), "false");
    await filtroResolucao(); await conta(lista.length); await prontas(); assert.equal(await ligado(), "true"); await js("scrollTo(0,0)"); await dorme(300); await semRolagem("lista 1280"); await foto("r1-lista-filtro-1280");
    await filtroResolucao(); await conta(validas); assert.equal(await ligado(), "false");
    await filtroResolucao(); await conta(lista.length);
    await filtrar("Matéria", "Direito Penal"); await ate("document.querySelector('.contagem strong').textContent!==" + J(nums(lista.length))); const antes = await js("document.querySelector('.contagem strong').textContent"), chips = await js("document.querySelectorAll('.chips > button:not(.discreto)').length");
    await aba("Plano de hoje"); await aba("Questões"); await prontas();
    const depois = { filtro: await ligado(), contagem: await js("document.querySelector('.contagem strong').textContent"), chips: await js("document.querySelectorAll('.chips > button:not(.discreto)').length") };
    assert.deepEqual(depois, { filtro: "true", contagem: antes, chips });
    await lista0(); assert.equal(await ligado(), "false");
  });

  await item("antes de responder nada; certa e errada abrem por Enter com o texto inteiro", async () => {
    await lista0(); assert.equal(await quantasResolucoes(), 0); await filtroResolucao(); await conta(lista.length); await prontas();
    assert.equal(await quantasResolucoes(), 0, "resolucao antes de responder");
    const a = await qual(0), b = await qual(1); assert.ok(comResolucao.has(a.h) && comResolucao.has(b.h));
    await responder(0, a.gabarito); assert.ok(await js(art(0) + ".innerText.includes('Você acertou')"));
    await responder(1, await js("[..." + art(1) + ".querySelectorAll('.alternativas input')].map(i=>i.value).find(v=>v!==" + J(b.gabarito) + ")")); assert.ok(await js(art(1) + ".innerText.includes('Você errou')"));
    assert.equal(await quantasResolucoes(), 2);
    for (const [k, q] of [[0, a], [1, b]]) { const det = art(k) + ".querySelector('details.resolucao')"; assert.equal(await js(det + ".open"), false); await abrirPorTeclado(det); await confereTexto(det, q); }
    const det = art(1) + ".querySelector('details.resolucao')", ver = async (nome) => { await js(det + ".scrollIntoView()"); await dorme(300); await semRolagem(nome); await foto(nome); };
    await ver("r2-aberta-1280");
    await tamanho(420, 900); await ver("r3-aberta-420"); await js("scrollBy(0,650)"); await dorme(250); await foto("r3b-aberta-420-fim");
    await tamanho(1280); await tema("escuro"); await ver("r4-aberta-escuro"); await tema("claro");
    await lista0();
  });

  await item("questao sem resolucao nao mostra nada", async () => {
    await lista0(); const a = await qual(0); assert.ok(!comResolucao.has(a.h)); if (!(await js("!!" + art(0) + ".querySelector('.visto')"))) await responder(0, a.gabarito); await dorme(500); assert.equal(await js(art(0) + ".querySelectorAll('.resolucao').length"), 0);
  });

  await item("simulado: nada enquanto aberto, aparece na conferencia", async () => {
    await lista0(); await filtroResolucao(); await conta(lista.length); await botao("Criar simulado"); await ate("!!document.querySelector('dialog[open]')"); await valor("dialog input[type=number]", "5"); await botao("Começar simulado"); await ate("document.querySelectorAll('article.q .alternativas').length===5");
    for (let k = 0; k < 5; k++) await js(art(k) + ".querySelector('.alternativas input').click()");
    await ate(tem("5 de 5")); await ate(tem("Tudo gravado")); await dorme(500); assert.equal(await quantasResolucoes(), 0, "resolucao em simulado aberto"); assert.ok(!(await js(tem("Resolução comentada"))));
    await botao("Finalizar prova"); await botao("Concluir e corrigir"); await ate(tem("Resultado")); assert.equal(await quantasResolucoes(), 0);
    if (!(await js("!!document.querySelector('.lista button[aria-expanded]')"))) await js("[...document.querySelectorAll('button')].find(b=>/^Todas/.test(b.textContent.trim()))?.click()");
    await ate("!!document.querySelector('.lista button[aria-expanded]')", "botao para ver a questao na conferencia"); await js("document.querySelector('.lista button[aria-expanded]').click()");
    await ate("!!document.querySelector('.lista details.resolucao')", "resolucao na conferencia"); const det = "document.querySelector('.lista details.resolucao')"; await abrirPorTeclado(det); await js(det + ".scrollIntoView()"); await dorme(300); await semRolagem("conferencia"); await foto("r5-conferencia");
    await botao("Voltar"); await lista0();
  });

  await item("Enem deslocado: cinco alternativas na letra certa", async () => {
    await lista0(); await botao("Mais filtros").catch(() => {});
    for (const id of [95301, 112017, 95276, 111944, 111947]) {
      const q = d.prepare("SELECT enunciado,alternativas,gabarito FROM questao WHERE id=?").get(id), it = d.prepare("SELECT i.codigo,p.nome prova FROM item i JOIN prova p ON p.id=i.prova WHERE i.questao=? ORDER BY p.id LIMIT 1").get(id);
      const esperado = arrumarEnem({ banca: "ENEM", ce: false, enunciado: q.enunciado, alternativas: JSON.parse(q.alternativas) });
      await lista0(); await filtrar("Prova", it.prova); await ate("document.querySelector('.contagem strong').textContent!==" + J(nums(validas))); await prontas();
      const acha = "[...document.querySelectorAll('article.q')].findIndex(a=>a.querySelector('.q-cod').textContent===" + J(it.codigo) + ")";
      let k = await js(acha);
      for (let pg = 2; k < 0 && pg <= 30; pg++) {
        if (!(await js("!!document.querySelector('.paginas input')"))) break;
        const primeira = await js("document.querySelector('article.q .q-num')?.textContent");
        await js("(()=>{const e=document.querySelector('.paginas input');if(Number(e.max)&&" + pg + ">Number(e.max))return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'" + pg + "');e.form.requestSubmit()})()");
        await dorme(300); await prontas(); if ((await js("document.querySelector('article.q .q-num')?.textContent")) === primeira) break; k = await js(acha);
      }
      assert.ok(k >= 0, id + ": nao achei " + it.codigo + " em " + it.prova);
      await js(art(k) + ".scrollIntoView()"); await ate("!!" + art(k) + ".querySelector('.alternativas input')");
      const textos = await js("[..." + art(k) + ".querySelectorAll('.alternativas label .texto')].map(x=>x.textContent)");
      assert.equal(textos.length, 5, id + ": " + textos.length + " alternativas");
      if (esperado.alternativas.length) assert.deepEqual(textos.map(junto), esperado.alternativas.map(junto), id + ": alternativas");
      else {
        assert.equal(id, 111947, id + ": sem separacao");
        assert.deepEqual(textos, [..."ABCDE"].map((l) => "Alternativa " + l));
        const corpo = junto(await js(art(k) + ".textContent")); for (const l of JSON.parse(q.alternativas)) assert.ok(corpo.includes(junto(l)), id + ": falta no enunciado " + l);
      }
      await foto("r6-enem-" + id);
      if (!(await js("!!" + art(k) + ".querySelector('.visto')"))) await responder(k, q.gabarito);
      assert.ok(await js(art(k) + ".innerText.includes('Você acertou')"), id + ": gabarito " + q.gabarito + " nao deu acerto");
      console.log("   enem", id, it.codigo, esperado.alternativas.length ? "separada" : "so letras", q.gabarito);
    }
    await lista0();
  });

  const falso = (ms, falha) => "(()=>{const f=window.fetch;window.__f=f;window.fetch=async(u,o)=>{if(!String(u).endsWith('/registrar_geral'))return f(u,o);await new Promise(r=>setTimeout(r," + ms + "));" + (falha ? "return new Response('\"disco cheio\"',{status:200,headers:{'content-type':'application/json','Tauri-Response':'error'}})" : "return f(u,o)") + "}})()";
  await item("edital: formulario desabilitado durante o envio, volta se falha e fecha se grava", async () => {
    const form = "document.querySelector('form.edital')", campo = (r) => "[..." + form + ".querySelectorAll('label')].find(l=>l.firstChild.textContent===" + J(r) + ")?.querySelector('input,textarea,select')";
    await aba("Plano de hoje"); await ate("!!document.querySelector('.edital')"); await botao("Cadastrar edital"); await ate("!!" + form);
    await valor("label input[type=text]", "x").catch(() => {});
    for (const [r, v] of [["Nome do concurso", "Tribunal Teste"], ["Nome da matéria", "Legislação Interna"], ["Conteúdo copiado do edital", "1 Regimento interno. 2 Código de ética."]]) await js("(()=>{const e=" + campo(r) + ";Object.getOwnPropertyDescriptor(Object.getPrototypeOf(e),'value').set.call(e," + J(v) + ");e.dispatchEvent(new Event('input',{bubbles:true}))})()");
    await botao("Separar em tópicos"); await ate(tem("tópicos separados"));
    const travado = () => js("(()=>{const f=" + form + ";return f.getAttribute('aria-busy')+'|'+[...f.querySelectorAll('input,textarea,select,button')].every(e=>e.matches(':disabled'))})()");
    await js(falso(900, true)); await botao("Salvar edital"); await ate(tem("Salvando…")); assert.equal(await travado(), "true|true"); await ate(tem("disco cheio")); assert.equal(await travado(), "false|false");
    await ate("document.activeElement?.textContent==='Salvar edital'", "foco volta ao botao depois da falha"); assert.equal(await js(campo("Nome do concurso") + ".value"), "Tribunal Teste"); await js("window.fetch=window.__f");
    await js(falso(900, false)); await botao("Salvar edital"); await ate(tem("Salvando…")); assert.equal(await travado(), "true|true"); await ate("!" + form + "&&document.querySelector('.edital h3')?.textContent==='Tribunal Teste'"); await js("window.fetch=window.__f");
  });

  await item("cartoes: 1 e 2 com foco em Voltar nao registram", async () => {
    await aba("Materiais"); await ate("document.querySelectorAll('.catalogo > li').length>10"); await botao("Cartões"); await ate(tem("Para hoje"));
    await js("[...document.querySelectorAll('.catalogo button')].find(b=>b.querySelector('strong').firstChild.textContent==='Língua Portuguesa').click()"); await ate("!!document.querySelector('.memoria .frente')");
    const pos = () => js("document.querySelector('.memoria p').textContent.split(' · ')[0]"), antes = await pos();
    await js("document.querySelector('.memoria').focus()"); await tecla(" ", 32); await ate("!!document.querySelector('.memoria .verso')");
    await js("window.__n=0;(()=>{const f=window.fetch;window.__f=f;window.fetch=(u,o)=>{if(String(u).includes('registrar')&&String(o?.body).includes('\"tipo\":\"cartao\"'))window.__n++;return f(u,o)}})()");
    const voltar = "[...document.querySelectorAll('button')].find(b=>/Voltar|←/.test(b.textContent+(b.getAttribute('aria-label')??''))||b.classList.contains('volta')||!!b.closest('.volta'))";
    await js(voltar + ".focus()"); assert.ok(await js("!document.querySelector('.memoria').contains(document.activeElement)&&document.activeElement.tagName==='BUTTON'"), "foco fora do cartao"); console.log("   foco em:", await js("document.activeElement.textContent"));
    await tecla("1", 49); await tecla("2", 50); await dorme(600); assert.equal(await js("window.__n"), 0); assert.equal(await pos(), antes); assert.ok(await js("!!document.querySelector('.memoria .verso')"));
    await js("document.querySelector('.memoria').focus()"); await tecla("2", 50); await ate("window.__n===1", "com o foco no cartao a tecla 2 grava"); await js("window.fetch=window.__f");
  });

  await item("nenhum erro no console", async () => { assert.deepEqual(falhas, []); });
  console.log(feitos + " de " + itens + " passos");
  if (feitos === itens) console.log("RESOLUCAO COMPLETO");
} catch (e) { await foto("falha").catch(() => {}); console.log("FALHOU", e.stack, falhas); process.exitCode = 1; } finally { await matar(); process.exit(); }`;
const pronto = join(import.meta.dirname, ".resolucao-pronto.mjs"); writeFileSync(pronto, base.slice(0, corte) + teste);
Object.assign(process.env, { CONCURSO_MATERIAL_TESTE: copiado, CONCURSO_ACERVO_TESTE: resolve(acervo) });
process.on("exit", () => { rmSync(pronto, { force: true }); try { rmSync(pasta, { recursive: true, force: true }); } catch {} });
process.argv = [process.argv[0], pronto, resolve(exe), "sem.pdf", resolve(saida)]; await import(pathToFileURL(pronto).href);
