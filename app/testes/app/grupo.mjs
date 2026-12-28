// Grupo de materias no filtro: marca todas de uma vez, vira uma etiqueta so e soma certo.
// Uso: node testes/app/grupo.mjs <exe de teste> <pasta das capturas> <acervo.db>
import { readFileSync, writeFileSync, rmSync } from "node:fs"; import { join, resolve } from "node:path"; import { pathToFileURL } from "node:url";
const [exe, saida, db] = process.argv.slice(2), base = readFileSync(join(import.meta.dirname, "percurso.mjs"), "utf8"), corte = base.search(/^try \{/m);
const teste = `
const { DatabaseSync } = await import("node:sqlite"); const d = new DatabaseSync(${JSON.stringify(resolve(db))}, { readOnly: true }), NOME = "Tecnologia da Informação";
const TI = ["Banco de Dados", "Ciência de Dados", "Desenvolvimento de Software", "Governança de TI", "Informática", "Infraestrutura de TI", "Redes de Computadores", "Segurança da Informação"];
const ix = JSON.parse(d.prepare("SELECT valor FROM meta WHERE nome='indice'").get().valor), dentro = new Set(TI.map((x) => ix.materias.indexOf(x))), soma = ix.m.filter((x) => dentro.has(x)).length, nums = (x) => x.toLocaleString("pt-BR");
const abre = () => js(\`[...document.querySelectorAll(".filtro > button")].find(b=>b.firstChild.textContent==="Matéria").click()\`), conta = (n) => ate(\`document.querySelector(".contagem strong")?.textContent===\${JSON.stringify(nums(n) + " questões")}\`, "contagem " + n);
const etiquetas = () => js(\`[...document.querySelectorAll(".chips > button:not(.discreto) span")].map(x=>x.textContent)\`), caixa = \`document.querySelector(".caixa .grupo input")\`, tam = (width, height) => cdp("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
try {
  await abrir(); await tam(1280, 900); await conta(ix.m.length); await abre(); await ate(\`!!\${caixa}\`);
  assert.equal(await js(\`document.querySelector(".caixa .grupo small").textContent\`), nums(soma)); assert.match(await js(\`document.querySelector(".caixa .grupo").innerText\`), /8 matérias/); await foto("grupo-1-aberto");
  await js(\`\${caixa}.click()\`); await conta(soma); assert.deepEqual(await etiquetas(), [NOME]); assert.ok(await js(\`\${caixa}.checked\`)); assert.equal(await js(\`document.querySelectorAll(".caixa li:not(.grupo) input:checked").length\`), 8); await foto("grupo-2-marcado");
  // tirar uma deixa o grupo pela metade e volta as etiquetas de cada materia
  await js(\`[...document.querySelectorAll(".caixa li:not(.grupo) label")].find(l=>l.children[1].textContent==="Informática").click()\`); await ate(\`\${caixa}.indeterminate&&!\${caixa}.checked\`); assert.equal((await etiquetas()).length, 7);
  await js(\`\${caixa}.click()\`); await conta(soma); await valor(".caixa input[type=search]", "tecnologia da inf"); await ate(\`document.querySelectorAll(".caixa li").length===9\`); await foto("grupo-3-busca");
  await js(\`document.querySelector(".caixa input[type=search]").focus()\`); await valor(".caixa input[type=search]", "xyzq"); await ate(tem("Nada com esse nome.")); await tecla("Escape", 27); await ate(\`!document.querySelector(".caixa")\`);
  // a etiqueta tira o grupo inteiro
  await js(\`document.querySelector(".chips > button").click()\`); await conta(ix.m.length);
  await tam(420, 860); await abre(); await ate(\`!!\${caixa}\`); await js(\`\${caixa}.focus();0\`); await foto("grupo-4-estreito"); for (const nome of ["Matéria", "Banca", "Ano"]) { if (!(await js(\`!!document.querySelector(".caixa[aria-label='\${nome}']")\`))) await js(\`(()=>{const b=[...document.querySelectorAll(".filtro > button")].find(b=>b.firstChild.textContent==="\${nome}");document.querySelector(".caixa")?.parentNode.querySelector("button").click();b.click()})()\`); await ate(\`(()=>{const r=document.querySelector(".caixa[aria-label='\${nome}']")?.getBoundingClientRect();return !!r&&r.left>=0&&r.right<=document.documentElement.clientWidth})()\`, nome + " dentro da tela"); } assert.ok(await js(\`document.documentElement.scrollWidth<=innerWidth+1\`), "sobra para o lado");
  assert.deepEqual(falhas, []); console.log("grupo ok", nums(soma), "de", nums(ix.m.length));
} catch (e) { await foto("falha").catch(() => {}); console.log("FALHOU", e.stack, falhas); process.exitCode = 1; } finally { await matar(); process.exit(); }`;
const pronto = join(import.meta.dirname, ".grupo-pronto.mjs"); writeFileSync(pronto, base.slice(0, corte) + teste); process.env.CONCURSO_ACERVO_TESTE = resolve(db);
process.on("exit", () => rmSync(pronto, { force: true })); process.argv = [process.argv[0], pronto, resolve(exe), "sem.pdf", resolve(saida)]; await import(pathToFileURL(pronto).href);
