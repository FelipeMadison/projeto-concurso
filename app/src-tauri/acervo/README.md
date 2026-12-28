# Acervo de questões

`acervo.db` vai junto com o aplicativo, é só de leitura e não guarda respostas. Montado em 26/12/2026 por `ferramentas/acervo.py`. O arquivo é grande e fica fora do git; `oab.json` continua aqui porque é a fonte das provas da OAB e dá nome às respostas guardadas na versão 0.7.0.

## O que tem

| Tipo | Provas | Questões na lista | Anos |
|---|---|---|---|
| Concursos (Cebraspe, FGV, Selecon, POSCOMP e cadernos locais) | 4.323 | 202.661 | 2004 a 2026 |
| Enade | 489 | 13.293 | 2004 a 2026 |
| Vestibulares | 249 | 10.188 | 1978 a 2026 |
| Residências em saúde | 69 | 5.187 | 2011 a 2026 |
| ENEM e Encceja | 87 | 4.980 | 2002 a 2026 |
| OAB, 1ª fase | 42 | 3.288 | 2010 a 2025 |
| Carreiras militares | 78 | 2.828 | 2000 a 2027 |
| Escolas técnicas | 64 | 2.110 | 2008 a 2026 |
| Olimpíadas | 74 | 853 | 2005 a 2026 |

A mesma questão em duas provas conta uma vez, na prova mais recente.

## De onde veio

- **Concursos:** cadernos e gabaritos definitivos que o Cebraspe e a FGV (`conhecimento.fgv.br`, `robots.txt` permissivo) publicam nos próprios sites, além de `maritaca-ai/poscomp` (CC BY 4.0).
- **Vestibulares, ENEM, Encceja, militares, técnicas e olimpíadas:** `bsvaz/banco-de-questoes` (10/12/2026), `maritaca-ai/enem` (Apache-2.0) e `portuguese-benchmark-datasets/BLUEX` (sem licença declarada no card — apenas uso pessoal/estudo).
- **Discursivas extras (Aba Redação):** `maritaca-ai/oab-bench` (Apache-2.0, 210 itens da 2ª fase OAB com espelhos), `eliasjacob/agu_enem_oab_trf1` (171 itens TRF1, uso pessoal) e 14 propostas discursivas do CPNU 2 (FGV).
- **Residências em saúde:** `Larxel/healthqa-br`, do Hugging Face, licença CC BY 4.0.
- **Enade, Enem 2026 e Revalida 2025 e 2026:** cadernos e gabaritos que o Inep publica, lidos por `ferramentas/inep.py`.
- **OAB:** `russ7/oab_exams_2011_2025_combined`, do Hugging Face, revisão `4cbef310d89c457c5a67985a3d3755bfb54752d3`. A ficha informa licença MIT, sem o texto nem o titular.

O acervo serve para estudo pessoal. Vender ou publicar o aplicativo com estas questões pede autorização das bancas.

## Limites

- A matéria é estimada quando a fonte não informa: cerca de 84,6% de acerto no conjunto de validação intocado (90,6% acima de 0,80 de confiança) no classificador v2. Apenas 179 questões válidas (0,07%) permanecem sem matéria por texto insuficiente ou ambíguo.
- Questões com figura, tabela ou fórmula mostram o recorte da prova. Em algumas o recorte é a página inteira.
- 1.927 questões citam um texto que não veio junto. Ficam na prova completa e não aparecem na lista nem nos simulados.
- Questões anuladas também ficam só na prova completa.
- O acervo não informa o que mudou na lei depois da prova.
- Na OAB, de 2018.2 em diante o texto é uma transcrição com trocas de palavras, e o nome da prova avisa. O gabarito da OAB não foi conferido com a publicação oficial.
- Ficaram de fora FCC, Vunesp e IBFC, que não permitem a coleta automática, e sites pagos de questões. As provas delas entram pelo PDF, em "Adicionar provas".

## Regra que não pode mudar

O identificador e a numeração de uma prova já publicada são fixos. As respostas da pessoa apontam para eles.

- 25/12/2026, 0.9.0: o índice ganhou o campo `x`, com as 1.240 questões de certo ou errado que ficam dentro de provas de múltipla escolha. O conteúdo das questões não mudou.
- 26/12/2026, 0.10.0: entraram 487 provas do Inep no fim, com a coleção "Enade" no fim da lista de coleções. As 3.985 provas anteriores mantêm identificador, numeração, gabarito e posição. Em 21 itens voltaram aspas que faltavam nas alternativas. Novas tabelas de material, artigos de lei e busca nas leis, feitas por `ferramentas/conteudo.py`.
- 26/12/2026, 0.11.0: atualização incremental via `ferramentas/incremental.py` preservando 100% dos identificadores, numeração e IDs das 4.472 provas e 208.098 questões válidas anteriores. Entraram 161 provas novas (+6.044 questões válidas na lista, +329 figuras WebP): 133 FGV oficiais, 8 Inep recuperadas (6 Enade 2005, Enade 2007 FG e ENEM 2026 2º dia), 15 BLUEX, 3 ENEM e 2 POSCOMP. Leis ampliadas de 64 para 74 (13.338 artigos/súmulas) e discursivas de 2.000 para 2.407 (1.997 com padrão).
- 26/12/2026, 0.12.0: entraram no fim 505 provas oficiais da FGV (19.033 questões novas na lista). As 4.633 provas e os 237.278 itens anteriores mantêm identificador, numeração, gabarito e posição. Os nomes de provas da FGV foram reescritos; o identificador não mudou. A matéria de 14 mil questões novas foi estimada, com 91% de acerto em 60 provas separadas para conferência. Leis de 74 para 94. Novas chaves de material: `editais`, `materiais`, `analises`, `analise:<id>`, `coringas` e `sinteses`.
- 28/12/2026, 0.15.0: atualização incremental preservando 100% dos identificadores e posições das 5.138 provas anteriores. Entraram 292 novas provas oficiais da FGV (+9.421 questões válidas na lista, totalizando 5.430 provas e 242.596 questões válidas), após correção do coletor para cargos, turnos e formatos tabulares (PBH e CGE-SP) e auditoria dos 680 exames FGV já publicados (0 conflitos). Classificador de matérias v2 atribuiu matéria a 50.087 questões anteriores sem matéria (deixando apenas 179 sem matéria) e elevou TI para 19.064 questões válidas. Todas as 102 matérias (870 assuntos, 5.064 cartões) completas com exemplo resolvido, quadro comparativo e erros comuns; 204 resoluções comentadas (+87 de TI); 347 materiais gratuitos; acervo-completo.db gerado com `--ordem 3`.
- 28/12/2026, 0.16.0: atualização incremental preservando 100% dos identificadores e posições das 5.430 provas anteriores. Entraram 18 provas/cadernos adicionais (+1.390 questões válidas inéditas na lista, totalizando 5.448 provas e 243.986 questões válidas, elevando Tecnologia da Informação para 19.863 questões válidas), incluindo 8 edições oficiais do POSCOMP/SBC (2015–2019 e 2024–2026) e cadernos locais de estudo. Conteúdo de TI ampliado com +20 tópicos aprofundados (890 assuntos, 5.184 cartões), +80 resoluções comentadas de TI (284 ao todo, sendo 167 de TI) e +40 livros/cursos oficiais gratuitos de TI (387 materiais ao todo); acervo-completo.db local gerado com `--ordem 4`.
- 28/12/2026, 0.17.0: atualização incremental com faixa fixa a partir de 10.000.000 para questões anuladas/soltas (corrigindo a troca de acervo para quem já respondeu provas antigas) e coluna `questao.topico` preenchida em 133.700 questões (877 tópicos nas 102 matérias, 88,3% de acerto em amostra estratificada). Entraram 27 provas globais (+1.402 questões válidas na lista, totalizando 5.475 provas e 245.388 questões válidas: Selecon, POSCOMP 2002–2014 e cadernos locais), +100 resoluções comentadas fora de TI (384 ao todo) e +253 súmulas vigentes + 2.105 julgados oficiais do TCU em Leis (96 normas/coletâneas); acervo-completo.db local gerado com `--ordem 5`.

## Como o acervo é distribuído
- `material.db` vai dentro do instalador comum: `python ferramentas/pacotes.py material src-tauri/acervo/acervo.db src-tauri/acervo/material.db`. Não vai para o git, e sem ele o projeto nem compila.
- O arquivo de questões (acervo completo, com as propostas das bancas) sai de `python ferramentas/pacotes.py questoes src-tauri/acervo/acervo.db instalador/acervo-questoes.db --ordem N`. A pessoa o escolhe em Ajustes.
- O instalador completo embute `src-tauri/acervo/acervo-completo.db`, gerado pelo mesmo comando. `N` cresce a cada acervo publicado: só uma ordem maior substitui o que a pessoa já tem.
- Um arquivo com menos questões só entra com confirmação. O que estava em uso, sendo maior, fica guardado e pode voltar até a próxima troca. Outros arquivos da pasta não são apagados nem oferecidos.
- No computador da pessoa ele fica em `%LOCALAPPDATA%\br.projetoconcurso.app\acervo\`, apontado por `atual.json`.
