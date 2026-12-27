// Procura e baixa pela internet a versao publicada, a partir de um programa com numero menor. Nao instala.
// Uso: node testes/app/baixa.mjs <exe de teste com versao menor> <pasta das capturas> <versao esperada>
// Compile antes: npm run tauri build -- --debug --no-bundle --config "{\"version\":\"0.12.9\"}"
import { readFileSync, writeFileSync, rmSync } from "node:fs"; import { join, resolve } from "node:path"; import { pathToFileURL } from "node:url";
const [exe, saida, espera] = process.argv.slice(2), base = readFileSync(join(import.meta.dirname, "percurso.mjs"), "utf8"), corte = base.search(/^try \{/m);
const teste = String.raw`
const nova = process.env.CONCURSO_VERSAO_NOVA;
try {
  await abrir(); await aba("Ajustes"); await ate(tem("Versão e acervo")); await botao("Procurar versão nova"); await ate(tem("Há a versão " + nova)); passo("acha a versão publicada");
  await botao("Baixar versão nova"); const t0 = Date.now(), secao = "document.querySelector('#t-versao').parentElement"; let r = "";
  while (Date.now() - t0 < 240000) { r = await js(secao + ".innerText"); if (r.includes("Fechar e atualizar") || (await js("!!" + secao + ".querySelector('[role=alert]')"))) break; await dorme(500); if ((Date.now() - t0) % 5000 < 520) console.log("   " + (r.match(/\d+%/)?.[0] ?? "")); }
  console.log("   " + (Date.now() - t0) + " ms"); assert.ok(r.includes("Fechar e atualizar"), r); passo("baixa e confere a assinatura");
  await js("document.querySelector('#t-versao').scrollIntoView()"); await foto("baixada"); assert.deepEqual(falhas, []); passo("nenhum erro no console"); console.log("BAIXA COMPLETA");
} catch (e) { console.log("FALHOU", e.stack, falhas); process.exitCode = 1; } finally { await matar(); process.exit(); }`;
const pronto = join(import.meta.dirname, ".baixa-pronto.mjs"); writeFileSync(pronto, base.slice(0, corte) + teste); process.on("exit", () => rmSync(pronto, { force: true }));
process.env.CONCURSO_VERSAO_NOVA = espera; process.argv = [process.argv[0], pronto, resolve(exe), "sem.pdf", resolve(saida)]; await import(pathToFileURL(pronto).href);
