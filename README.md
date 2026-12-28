# Projeto Concurso

Aplicativo gratuito e de código aberto para estudar para concursos públicos, Enem e vestibulares. Roda no Windows, funciona sem internet e guarda as respostas cifradas no próprio computador.

**[Baixar a versão mais recente](https://github.com/FelipeMadison/projeto-concurso/releases/latest)** · [Contribuir](CONTRIBUTING.md) · [Avisar um erro](https://github.com/FelipeMadison/projeto-concurso/issues/new/choose)

## O que ele faz
- **Materiais:** 102 matérias em 870 assuntos, todas com resumo, pontos-chave, pegadinhas, teste rápido, exemplo resolvido, quadro comparativo, erros comuns e cartões de memória (5.064 ao todo). Traz 94 leis e súmulas com busca e 347 livros e cursos gratuitos.
- **Questões:** lê provas em PDF que você já tenha, separa as questões e mostra em lista, com filtros por matéria, banca, ano, órgão e situação (incluindo o grupo Tecnologia da Informação e 204 questões com resolução comentada). Resolve pelo teclado.
- **Redação:** guias por prova, redações bem avaliadas analisadas, estruturas adaptáveis, regras de editais, editor com tempo e comparação entre versões.
- **Plano de hoje:** tarefas no tempo disponível, revisão espaçada dos erros e edital verticalizado com cobertura por matéria.
- **Desempenho:** acertos por matéria, banca, formato e ano, separando a primeira tentativa das repetições.

## Instalar
1. Abra a [versão mais recente](https://github.com/FelipeMadison/projeto-concurso/releases/latest) e baixe `Projeto-Concurso-<versão>.exe`.
2. Abra o arquivo. O Windows pode mostrar um aviso, porque o instalador não tem certificado pago. Para conferir o arquivo, compare com o `SHA256.txt` da mesma página.
3. O aplicativo procura versão nova uma vez por dia e só atualiza com o seu clique. A busca pode ser desligada em Ajustes.

## Contribuir
Toda ajuda conta, inclusive sem programar: corrigir uma ficha, avisar que uma lei mudou, sugerir uma função ou escrever novas resoluções comentadas de questões. O caminho está em [CONTRIBUTING.md](CONTRIBUTING.md).

## O que fica fora deste repositório
Provas das bancas, textos de candidatos e livros de terceiros não estão aqui e não podem ser enviados. Os direitos são dos seus titulares. O aplicativo abre sem eles e recebe um arquivo de questões em **Ajustes > Versão e acervo**.

## Como o código se organiza

| Pasta | Conteúdo |
|---|---|
| [`conteudo/`](conteudo) | Fichas, leis, análises e guias |
| [`app/src/`](app/src) | Interface: `telas`, `componentes`, `apoio`, `estilos` e as regras de estudo em `nucleo` |
| [`app/src-tauri/`](app/src-tauri) | Banco cifrado, cópias de segurança e atualização (Rust) |
| [`app/testes/`](app/testes) | Testes das regras e percursos no aplicativo compilado |
| [`ferramentas/`](ferramentas) | Coleta, montagem do conteúdo e lançamento de versões (Python) |
| [`docs/`](docs) | Guia do aplicativo e manutenção |

Leia também o [guia do aplicativo](docs/guia-do-aplicativo.md), a [manutenção](docs/manutencao.md), as [decisões de visual](DESIGN.md) e o [histórico de versões](CHANGELOG.md).

## Privacidade
Nenhuma resposta sai do computador. A internet é usada só para procurar e baixar uma versão nova.

## Aviso
O conteúdo é um resumo de estudo e pode conter erros. Confira a lei atual e o edital antes da prova.

## Licenças
- **Código:** [GPL-3.0](LICENSE). Quem distribuir uma versão modificada precisa manter o código aberto.
- **Textos próprios** (fichas, cartões, guias, análises e estruturas, em `conteudo/`): [CC BY-SA 4.0](LICENSE-CONTEUDO). Cite "Projeto Concurso, Felipe Madison e colaboradores" e mantenha a mesma licença.
- **Leis e atos oficiais** não têm direito autoral (Lei 9.610/1998, art. 8º, IV). Os livros e cursos indicados mantêm a licença de cada autor.

Criado por Felipe Madison.
