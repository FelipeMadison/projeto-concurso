# Guia do aplicativo

Versão 0.18.1, de 30/12/2026. Funciona sem internet e guarda tudo neste computador.

## O que faz

- Já vem com 245.388 questões diferentes de 5.475 provas no acervo completo local (133.700 classificadas por assunto em 877 tópicos das 102 matérias): concursos do Cebraspe, FGV, Selecon, POSCOMP e cadernos locais, OAB, Enade, ENEM, Encceja, vestibulares, carreiras militares, residências em saúde, escolas técnicas e olimpíadas. Origem, direitos e limites em [app/src-tauri/acervo](../app/src-tauri/acervo/README.md).
- Lê um ou vários PDFs de provas, separa as questões completas (enunciado, texto de apoio e alternativas) e mostra todas em lista, uma abaixo da outra.
- Aba "Materiais": 102 matérias com resumo, o que saber, pegadinhas, teste rápido, exemplo resolvido passo a passo, quadro comparativo e erros comuns, em 890 assuntos ligados às questões, 5.184 cartões de memória (com revisão espaçada FSRS e exportação/importação Anki `.apkg`/`.txt`), 96 leis, súmulas e jurisprudência (incluindo 253 súmulas vigentes e 2.105 julgados do TCU) com grifos e anotações pessoais, e 387 livros e cursos gratuitos com endereço para copiar.
- Novas ferramentas de estudo: **Raio-X da banca** (incidência por assunto), **Ciclo de Estudos** com Pomodoro e horas líquidas, **Simulado com pesos e mínimos por bloco**, **1 clique erro → cartão**, **"Treinar este conceito"** (questões inéditas), **Caderno de erros imprimível** e gestão (renomear/arquivar) de provas importadas.
- Aba "Redação": 22 guias por prova, 288 redações reais bem avaliadas analisadas parte por parte, o que as melhores de cada prova têm em comum, 16 estruturas coringas, regras de 154 provas e editais, 20 exemplos comentados, repertório, temas do Enem, 2.407 propostas discursivas (1.997 com padrão), editor com tempo e linhas, avaliação por critério e calculadora de nota. O padrão da banca só aparece depois de "Terminei" ou a pedido.
- Cartões de memória por assunto, até 20 por vez, que voltam em 1, 3, 7, 21 e 60 dias conforme você lembra.
- Compara duas versões da mesma redação: o que saiu, o que entrou e a avaliação de cada critério. O texto em andamento fica guardado por redação.
- Edital verticalizado em "Plano de hoje": cadastra o edital, marca teoria, questões e revisão por tópico e mostra os próximos tópicos.
- Procura versão nova uma vez por dia (dá para desligar) e atualiza com o seu clique. Troca o arquivo de questões em "Ajustes > Versão e acervo".
- Em 384 questões (em 29 matérias, incluindo TI, Direito Tributário, Auditoria, Português, Civil, Processo Civil, Previdenciário, Trabalho, Administração Pública, Contabilidade Pública, Medicina/SUS, Pedagogia e Bancárias), mostra depois da resposta a resolução comentada: o que é cobrado, o caminho e o motivo de cada alternativa. O filtro "Com resolução comentada" reúne todas.
- Depois da resposta, leva ao material da matéria e a até 40 questões parecidas.
- Filtra por várias matérias, bancas, anos, tipos de prova, órgãos e provas ao mesmo tempo (o grupo "Tecnologia da Informação" marca as oito matérias de TI de uma vez), e por não resolvidas, erradas, erradas na primeira vez, certas e favoritas. Em "Mais filtros": formato, erradas mais de uma vez, erradas com certeza, acertos em dúvida, com anotação e escondidas. Busca por palavra, prova ou código. Guarda listas de filtros e mostra quanto de cada uma você já resolveu.
- Ordena por ano ou embaralha. Clicar no ano, na banca, no órgão, na matéria ou na prova de uma questão filtra por aquilo.
- Esconde uma questão da lista, com desfazer, e traz de volta em "Escondidas". Mostra o histórico de cada questão depois da resposta.
- Sorteia um simulado com os filtros escolhidos, com ou sem tempo, com divisão por matéria e desconto por erro. As questões somem da lista até você finalizar.
- Abre qualquer prova completa do acervo, em "Provas".
- Resolve pelo teclado: J e K mudam de questão, A a E ou 1 a 5 escolhem, Enter responde, F marca favorita, / vai para a busca e ? mostra os atalhos.
- Muda as cores (claro, sépia ou escuro) e o tamanho da letra, e esconde da lista os tipos de prova que você não estuda.
- Responde, confere e refaz na própria lista. "Ver original" mostra o recorte da prova em PDF.
- Aceita também um pacote de questões em JSON, descrito abaixo.
- Monta o plano do dia no tempo que você tem, com o motivo de cada tarefa. Você pode trocar a ordem, encurtar, aumentar, pular ou adiar.
- Quando as questões de um PDF não são reconhecidas, abre o PDF ao lado das letras (A a E, A a D, ou certo e errado). As letras do teclado também marcam.
- Tem três modos: aprendizagem (confere cada questão), treinamento (confere a cada 10) e simulado (só mostra no fim). O gabarito colado fica escondido até a hora de conferir.
- Guarda, se você quiser, sua certeza em cada resposta e o motivo de cada erro.
- Grava cada resposta na hora e reabre na mesma página.
- Lê o gabarito colado, mostra o que entendeu e recusa o que for duvidoso.
- Dá a nota com desconto por erro e questões anuladas, lista os erros, leva à página em que a resposta foi marcada e deixa refazer na hora as erradas e em branco, sem mudar a nota.
- Aceita um gabarito novo sem apagar a nota anterior.
- Traz de volta, em dias espaçados, as questões erradas ou em branco e, se você quiser, os acertos por chute ou dúvida. Mostra o gabarito só depois da sua resposta.
- Divide a prova em matérias, durante a prova ou depois, e mostra acertos, erros e brancos de cada uma.
- Junta as provas corrigidas em "Desempenho", com questões por semana, a constância, os motivos dos erros e os acertos por matéria, banca, tipo de prova, formato e ano.
- Guarda sozinho uma cópia por dia de uso, neste computador, e fica com as cinco últimas. Se o arquivo dos dados estragar, volta para a mais nova e avisa. O arquivo ruim é guardado.
- Faz cópia de segurança em um arquivo `.concurso`, protegido por senha, com respostas e PDFs.
- Restaura a cópia sem apagar nada. Se uma prova mudou aqui e na cópia, fica a daqui e o aplicativo avisa.

## Estudo com prova, edital e cadernos

- **Prova e gabarito juntos:** selecione vários PDFs; o pareamento é pelo nome e pode ser trocado na prévia.
- **Entenda o gabarito:** depois de responder, as camadas disponíveis aparecem identificadas: resolução comentada, justificativa da banca, artigos de lei citados (abrem na Lei Seca) e ficha da matéria.
- **Aviso de lei alterada:** quando a prova é anterior a uma reforma da norma citada. É uma detecção por texto: pode deixar passar casos e não substitui a leitura da redação atual.
- **Edital:** cada assunto tem atalhos para questões e Raio-X. O plano de hoje considera peso da matéria, sua taxa de acerto e a proximidade da prova; sem edital, nada muda.
- **Cadernos fixos:** congelam a lista atual (até 5.000 questões), permitem reordenar, remover, exportar e importar, e entram na cópia de segurança. Um caderno exportado guarda só referências: em outro computador, abre as questões que também existirem lá.
- **Tempo por questão:** em Desempenho, média geral e por matéria, contando só o tempo com o aplicativo em uso.

## Nota de corte de referência e celular

**Nota de corte.** No resultado de uma prova ou simulado, "Comparar com a área" mostra onde seu aproveitamento líquido fica diante de uma faixa de Tribunais, Fiscal, Policial, Controle, Administrativo ou TI. São referências estimadas pelo aplicativo, não o corte oficial de um edital.

Publicado pelo GitHub Pages (fluxo `pages.yml`; é preciso ativar Pages com a origem "GitHub Actions" nas configurações do repositório).

**Celular (`app/mobile/`).** Página instalável que funciona sem internet depois da primeira visita, com três abas: **Questões** (cadernos fixos), **Cartões** (revisão rápida; o que você marca ali não altera o agendamento FSRS do computador) e **Lei Seca** (artigos com busca). No computador, **Levar para o celular** (em Meus cartões e na tela da lei) gera os arquivos.

**Pelo Wi-Fi.** Em Cadernos fixos, **Enviar pelo Wi-Fi (QR Code)** abre um convite de 5 minutos. O celular, na mesma rede, lê o QR Code, baixa o caderno e devolve as respostas em um toque, sem duplicar. O navegador pede permissão de acesso à rede local (Chrome); onde isso não existe, como no Safari, use o arquivo.

- Precisa ser publicada em um endereço https (ou aberta em `localhost`) para instalar e funcionar offline. Abrir o `index.html` direto do arquivo não funciona.
- Em **Questões**, "Cadernos fixos", **Exportar para o celular** gera o arquivo com enunciado, alternativas, texto de apoio, matéria, assunto e o tipo (Certo/Errado ou alternativas). Figuras e imagens não vão: o celular avisa para ver no computador.
- O gabarito só vai nas questões já conferidas no computador, para o arquivo não revelar o que o aplicativo ainda esconde. Nas outras, o celular deixa marcar "Acertei" ou "Errei"; na importação, vale a correção do computador, não essa marcação.
- **Importar respostas do celular** registra o arquivo no histórico. Importar o mesmo arquivo de novo não duplica. Questão nova é respondida e conferida (quando a prova confere na hora); questão já conferida conta como nova tentativa; uma resposta guardada e ainda não conferida no computador não é trocada; simulado em andamento não recebe nada.

## Modo prova, diagnóstico e provas oficiais

- **Atalhos:** `A` a `E` escolhem, `←` e `→` trocam de questão, `R` risca, `M` marca para revisão, `F` liga o modo foco, `S` marca favorita.
- **Marca-texto:** realça EXCETO, INCORRETA, NÃO, VEDADO, SALVO, APENAS e afins; clique numa palavra ou selecione um trecho para grifar. Os grifos e as marcas de revisão valem até fechar o aplicativo.
- **Fadiga:** o resultado do Simulado mostra acerto e tempo médio por bloco e avisa queda no final.
- **Onde você mais perde ponto:** cruza matéria, motivo, certeza e tempo; um botão gera o caderno e os cartões dos erros.
- **Provas oficiais:** em Provas, a lista traz as páginas das bancas para baixar PDF e gabarito.

## O que ainda não faz

Cópia automática fora deste computador e sincronização pela internet (a troca com o celular é por arquivo ou pela rede local). As decisões de visual estão em `../DESIGN.md`.

## Como as questões são lidas

- Funciona com PDF que tem texto. PDF escaneado, só com imagem, abre no modo com o PDF ao lado.
- Antes de guardar, o aplicativo mostra quantas questões achou e quais números faltaram. Ele não inventa o que não leu.
- O gabarito que vier no PDF é lido, mas as letras não aparecem na tela.
- Questão com figura ou leitura duvidosa mostra também o recorte original.
- A mesma questão em duas provas aparece uma vez na lista.
- Prova guardada para simulado só entra na lista depois de finalizada.

## Pacote de questões

Arquivo `.json` com este formato. Só `enunciado` e `alternativas` são sempre necessários em cada questão:

`{ "provas": [{ "nome", "banca", "ano", "orgao", "questoes": [{ "enunciado", "alternativas": [], "gabarito", "materia", "assunto", "apoio", "codigo" }] }] }`

## Como a revisão conta os dias

- A questão volta 2 dias depois da correção. Cada acerto seguido aumenta o prazo: 7 dias, depois 21. O terceiro acerto seguido encerra.
- Erro ou "Não sei" recomeça em 2 dias. Os dias contam da sua última resposta, não do atraso. Refazer antes do prazo não adianta a contagem, e errar de novo uma questão já encerrada a traz de volta.
- São até 10 questões por vez, as mais antigas primeiro. "Deixar para depois" não grava nada.
- Se um gabarito novo muda a letra certa, a contagem daquela questão recomeça. Questão anulada sai.
- A revisão nunca muda a nota. Os prazos de 2, 7 e 21 dias são uma escolha inicial, sem prova forte para questões de concurso.

## Como a conta por matéria funciona

- "Primeira vez" conta só a primeira prova corrigida de cada PDF. Revisões e provas refeitas ficam em "Repetidas".
- Em branco conta como não acertada. Anulada não conta.
- O acerto provável é um intervalo de 95% (Wilson) e só aparece a partir de 8 questões vistas pela primeira vez.
- Nomes iguais com outra caixa, acento ou espaço são a mesma matéria. Abreviações diferentes não são unidas.
- Mudar as matérias nunca muda a nota.

## Limites conhecidos

- Cópias de versões anteriores abrem na 0.16.0. Cópia feita a partir da 0.13.0 não abre na 0.12.0 nem nas anteriores.
- As fichas são um resumo de estudo e podem conter erros. Lei muda: confira o texto atual antes da prova.
- As análises e as sínteses de redação partem de textos que as bancas publicaram e podem conter erros. O texto do candidato não vem no aplicativo: aparece o endereço oficial.
- O texto das leis é o da data da coleta, 25/12/2026 (com atualizações pontuais verificadas até 28/12/2026, como a EC 142/2026 e a ADC 80/STF nas fichas).
- Um texto em andamento é gravado a cada 20 segundos.
- A cópia automática fica no mesmo computador e usa a mesma chave. Não protege contra perda do computador nem do usuário do Windows.
- O programa se atualiza pela internet; o arquivo de questões não. Questões novas vêm num arquivo escolhido em "Ajustes > Versão e acervo".
- Ao instalar por cima da 0.12.0, não marque a opção de desinstalar antes: ela apaga o arquivo de questões que vinha dentro do programa. As respostas não são afetadas.
- A mesma prova em dois arquivos PDF diferentes conta como duas provas, embora as questões iguais apareçam uma vez na lista.
- Na revisão, uma questão que ficou em branco abre perto da página certa, não necessariamente nela.
- As respostas ficam cifradas. Os PDFs ficam sem cifra na pasta do aplicativo.
- A chave é ligada ao seu usuário do Windows. Se reinstalar o Windows, só a cópia de segurança recupera os dados.
- Sem a senha, a cópia não abre. Não existe recuperação.
- Uma cópia muito grande usa memória na proporção do maior PDF, que pode ter até 200 MB.
- O instalador não tem assinatura digital, e o Windows pode mostrar um aviso.
- Há dois instaladores: o completo, com as questões (cerca de 1,2 GB depois de instalado), e o pequeno, só com o programa e os materiais. As versões públicas ficam na [página de versões](https://github.com/FelipeMadison/projeto-concurso/releases).
- A leitura foi testada em cinco modelos de prova fictícios e em um pacote de 4.800 questões. Falta uma prova oficial.
