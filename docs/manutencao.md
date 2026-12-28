# Manutenção

Guia de quem compila, atualiza o conteúdo e lança versões. Para contribuir, comece pelo [CONTRIBUTING.md](../CONTRIBUTING.md). Os comandos com `npm` rodam dentro de `app/`; os com `python`, na raiz do projeto.

## Compilar e testar
- `npm install` e `npm run tauri build` geram o instalador. A biblioteca do banco vem de [app/src-tauri/sqlite](../app/src-tauri/sqlite/README.md).
- `npm run teste` testa as regras, `cargo test` (em `app/src-tauri`) testa o banco e `python -m pytest ferramentas` testa as ferramentas e o conteúdo.
- `npm run tauri build -- --debug --no-bundle` compila o programa usado nos percursos.

## Percursos no aplicativo compilado
Rodam numa área de trabalho separada do Windows e não aparecem na tela.

| Comando (em `app/`) | O que confere |
|---|---|
| `node testes/app/provas.mjs <pasta>` | Cria as provas fictícias usadas pelos outros |
| `node testes/app/percurso.mjs <exe> <pdf> <pasta>` | Prova em PDF, do começo ao fim |
| `node testes/app/lista.mjs <exe> <provas> <telas>` | Lista de questões |
| `node testes/app/acervo.mjs <exe> <telas> <acervo.db>` | Acervo de questões |
| `node testes/app/grupo.mjs <exe> <telas> <acervo.db>` | Grupo de matérias no filtro |
| `node testes/app/melhorias.mjs <exe> <telas> <acervo.db>` | Plano de hoje, erros e desempenho |
| `node testes/app/materiais.mjs` | Materiais e leis |
| `node testes/app/estudo.mjs <exe> <telas> <material.db> <acervo.db>` | Edital, cartões, revisão e versões da redação |
| `node testes/app/resolucao.mjs <exe> <telas> <material.db> <acervo.db>` | Resoluções comentadas, alternativas do Enem, edital durante o envio e teclas dos cartões |
| `node testes/app/atualiza.mjs <exe antigo> <exe> <acervo.db> <telas>` | Respostas preservadas ao atualizar |
| `node testes/app/baixa.mjs <exe com número menor> <telas> <versão>` | Atualização pela internet |

## Refazer o conteúdo
Estas etapas usam o acervo de questões, que não é distribuído.

- `python ferramentas/montagem/acervo.py <pasta de trabalho> <acervo.db>` refaz o acervo.
- `python -X utf8 ferramentas/montagem/incremental.py <acervo.db> <novas.jsonl> [--imgs <imgs.db>]` acrescenta provas sem mudar os números já publicados.
- `python -X utf8 ferramentas/montagem/reclassificar.py <cópia do acervo.db> <materias.json>` dá matéria às questões que estão sem, sem trocar as que já têm.
- `python -X utf8 -I ferramentas/montagem/conteudo.py conteudo <acervo.db>` refaz os materiais sem mexer nas questões.
- `python ferramentas/montagem/pacotes.py` separa materiais e questões.

## Lançar uma versão
1. Se o conteúdo mudou, refaça os materiais em uma cópia do acervo e gere `app/src-tauri/acervo/material.db` com `pacotes.py material`.
2. `python ferramentas/montagem/publicar.py versao 0.14.0` troca o número nos arquivos.
3. `python ferramentas/montagem/publicar.py montar "O que mudou"` testa, compila com assinatura e deixa tudo em `app/instalador/<versão>/`. Não usa a internet.
4. Anote as mudanças em [CHANGELOG.md](../CHANGELOG.md) e envie o código.
5. `python ferramentas/montagem/publicar.py publicar` envia o instalador e o `material.db` para a página de versões. Os aplicativos instalados passam a ver a versão nova.

A chave de assinatura fica em `~/.tauri/projeto-concurso.key`, fora do projeto. Guarde uma cópia em outro lugar e não a envie a ninguém: sem ela, os programas instalados não aceitam mais atualizações. A chave pública está em `app/src-tauri/tauri.conf.json` e não deve ser trocada depois de distribuir o aplicativo.

O instalador com as questões não vai para a internet. Ele sai de `pacotes.py questoes <acervo.db> app/src-tauri/acervo/acervo-completo.db --ordem N`, com N maior que o anterior (obrigatório: o comando recusa a falta dele e um N que não seja maior que o do arquivo de saída já existente; para refazer a mesma publicação, mova antes a saída antiga), seguido de `npm run tauri build -- --config src-tauri/tauri.completo.conf.json`. A 0.13.0 usa a ordem 1.
