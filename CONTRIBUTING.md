# Como contribuir

Obrigado por querer ajudar. Você não precisa saber programar.

## Sem programar
- **Achou um erro?** Abra um [aviso de erro no conteúdo](https://github.com/FelipeMadison/projeto-concurso/issues/new/choose) com a matéria, o assunto, o que está errado e a fonte.
- **Tem uma ideia?** Abra uma sugestão no mesmo lugar.

## Mudar um texto
1. Abra o arquivo em [`conteudo/`](conteudo) no GitHub e clique no lápis. O GitHub cria a sua cópia sozinho.
2. As fichas ficam em `fichas.json`. Cada assunto tem estes campos:

| Campo | O que é |
|---|---|
| `resumo`, `pontos`, `pegadinhas` | Texto da ficha |
| `lembrar` | Frase curta de memorização, opcional |
| `exemplo` | Teste rápido: `pergunta` e `resposta` |
| `resolvido` | Exemplo passo a passo: `problema`, `passos`, `resultado`, `confira` |
| `quadro` | Comparação: `titulo`, `colunas`, `linhas` |
| `erros` | Lista de `errado`, `certo`, `porque` |
| `cartoes` | Lista de `frente` e `verso` |
| `base` | Leis e fontes que sustentam o texto |

3. Não mude o `id` do assunto. O progresso de quem estuda está ligado a ele. Nos cartões, você pode melhorar o `verso` à vontade; mudar a `frente` cria um cartão novo.
4. Envie a proposta (pull request) e diga a fonte.

**Resolução comentada** (`conteudo/resolucoes.json`): lista com um item por questão do acervo:

```json
{"h": "marca da questão no acervo", "materia": "Direito Penal", "gabarito": "C", "cobra": "conceito em uma frase", "caminho": ["passo"],
 "alternativas": [{"letra": "A", "certa": false, "porque": "..."}], "guarde": "frase", "base": ["art. 64, I, do Código Penal"]}
```

Liste todas as alternativas, na ordem (`C` e `E` em certo ou errado); `certa` é verdadeiro só na letra do gabarito. `cobra` vai até 160 caracteres, `caminho` de 1 a 4 passos, `porque` até 400, sem markdown nem LaTeX. A resolução não pode copiar o texto da questão nem das alternativas: o repositório é público.

**Regras do conteúdo**
- Escreva com as suas palavras. Não copie de cursos, livros, sites pagos ou provas.
- Toda afirmação sobre lei ou número precisa de fonte oficial em `base`. Em conta ou raciocínio puro, sem fonte a citar, deixe a lista vazia.
- Frases curtas e diretas, em português do Brasil.

## Mudar o programa
Requisitos: Windows 10 ou 11, Node 24, Rust estável, Python 3.12 e as ferramentas de C++ do Visual Studio.

1. Monte a biblioteca do banco cifrado uma vez: [app/src-tauri/sqlite](app/src-tauri/sqlite/README.md).
2. Baixe `material.db` da [versão mais recente](https://github.com/FelipeMadison/projeto-concurso/releases/latest) e coloque em `app/src-tauri/acervo/`. Refazer esse arquivo depende do acervo de questões, que não é distribuído. Quem mantém o projeto faz isso a cada versão.
3. Rode:

```powershell
cd app
npm install
npm run tauri dev
```

Antes de enviar, rode os testes:

```powershell
npx tsc --noEmit
npm run teste
cd src-tauri
cargo test
cd ../..
pip install -r ferramentas/requirements.txt
python -m pytest ferramentas
```

**Regras do programa**
- Nenhuma resposta da pessoa pode se perder. Cópias de segurança antigas precisam continuar abrindo.
- Visual simples e claro, com uso só pelo teclado e contraste bom. As decisões estão em [DESIGN.md](DESIGN.md).
- O aplicativo não envia dados de quem estuda.
- Uma mudança por proposta. Para algo grande, abra uma sugestão antes.

## O que não aceitamos
Provas das bancas, textos de candidatos, livros, apostilas e materiais pagos, mesmo em parte. Também não aceitamos senhas, chaves ou dados pessoais.

## Licença da sua contribuição
Ao enviar, você confirma que o trabalho é seu ou pode ser usado, e aceita publicá-lo com as licenças do projeto: GPL-3.0 para código e CC BY-SA 4.0 para textos. Seu nome fica no histórico.

## Convivência
Trate todos com respeito. Critique o texto ou o código, não a pessoa. Quem mantém o projeto pode fechar conversas ofensivas.
