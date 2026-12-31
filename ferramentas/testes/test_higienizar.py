import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "montagem"))
from higienizar import higienizar, limpar_texto


def aplicar(enunciado, alternativas):
    q = dict(enunciado=enunciado, alternativas=alternativas, apoio=None)
    higienizar(q)
    antes = q.copy()
    higienizar(q)
    assert q == antes
    return q


def test_efomm_11383():
    e = 'In “[...] although most stop short of giving outright permission”, the word “outright” is closest in meaning to:'
    a = ["unequivocal.", "deferred.", "provisional.", "foreseen.",
         "contingent. s/14 Processo Seletivo EFOMM/ 2027 bs Exame de Conhecimentos...... PIE dncresaaneas e... Text IV Read the text below"]
    q = aplicar("º Questão\n" + e, a)
    assert q["enunciado"] == e
    assert q["alternativas"][-1] == "contingent."


@pytest.mark.parametrize("final,esperado", [
    ("Os baixos salários na indústria alimentícia refletem-se na¬ vulnerabilidade dos imigrantes estrangeiros. ¬ ##### ¬ ¬ Texto para as questões 15 e 16 A uberização", "Os baixos salários na indústria alimentícia refletem-se na vulnerabilidade dos imigrantes estrangeiros."),
    ("nenhuma espécie conhecida, pois os efeitos da edição¬ genética são imprevisíveis.¬ ##### Texto para as questões 58 e 59 Nearly", "nenhuma espécie conhecida, pois os efeitos da edição genética são imprevisíveis."),
    ("119¬ ¬ Note e adote: Considere que quantidade de matéria de oxigênio consumida é¬ independente da altitude.¬ #####", "119"),
    ("¬ ¬ ¬ Figura E ##### ¬ ¬ Texto para as questões 76 e 77 O gráfico", "Figura E"),
], ids=["10957", "10998", "11002", "11012"])
def test_fuvest(final, esperado):
    q = aplicar("{14}\nObserve o mapa e o gráfico:¬\n¬", ["27¬", "53¬", "80¬", "94¬", final])
    assert q["alternativas"][-1] == esperado
    assert not any(x in str(q) for x in ("¬", "#####", "Texto para as questões"))
    if esperado == "119":
        assert "Note e adote: Considere" in q["enunciado"]


@pytest.mark.parametrize("prefixo", ["ª QUEST ÃO\n", "° Questão ", "Questão 11 - ", "Questão 7\n"])
def test_rotulo(prefixo):
    assert aplicar(prefixo + "Assinale.", [])["enunciado"] == "Assinale."


@pytest.mark.parametrize("sufixo", [" Página 3 de 12", " Espaço para rascunho", " Text IV Read the text below and choose", " Exame de Conhecimentos...... cccssensersereranenasancuncascanionamen", " Texto para as questões 12 e 13", " Leia o texto a seguir para responder às questões 42 a 45."])
def test_rodape(sufixo):
    assert aplicar("Qual?", ["a", "b", "c", "resposta." + sufixo])["alternativas"][-1] == "resposta."


def test_rodapes_repetidos_e_comentarios():
    fim = "I, II e III. Tipo 1  ̶  Branca Tipo 1  ̶  Branca Realização"
    assert aplicar("Qual?", ["a", "b", fim])["alternativas"][-1] == "I, II e III."
    fim = "−2. PROVA COMENTADA ∙ 1º FASE ∙ CONHECIMENTOS GERAIS"
    assert aplicar("Qual?", ["a", "b", fim])["alternativas"][-1] == "−2."
    fim = "1. Objetivo da Questão " + "explicação " * 30
    assert aplicar("Qual?", ["a", "b", fim])["alternativas"][-1] == "1."


def test_figuras_sem_texto():
    q = dict(enunciado="{12}\nGráfico?¬", alternativas=["¬", "¬ ¬"], figura=2)
    higienizar(q)
    assert q["alternativas"] == ["Figura A", "Figura B"]


def test_controles():
    a = [("O texto do concurso público trata da legislação. " * 10) + str(i) for i in range(5)]
    a[-1] += " Leia o texto da lei. O exame de conhecimentos é obrigatório."
    assert aplicar("Questão 12 da prova anterior", a) == dict(
        enunciado="Questão 12 da prova anterior", alternativas=a, apoio=None)
    assert limpar_texto("¬ P → ¬Q\n\nA _____ B") == "¬ P → ¬Q\n\nA _____ B"
    assert limpar_texto("pa\u00ad\nlavra  aqui\n\nfim") == "palavra aqui\n\nfim"


def test_recuperar_opcoes():
    q = aplicar("Pode ser substituída por A( )partial. B( Jlegal. C( Jthorough. D( )confined. E( Jillicit.", [])
    assert q["alternativas"] == ["partial.", "legal.", "thorough.", "confined.", "illicit."]
    assert aplicar("Exemplo A( )sim B( )não", [])["alternativas"] == []


@pytest.mark.parametrize("suja,limpa", [
    ("situações coloquiais de comunicação. 7 • LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS E REDAÇÃO • 1º DIA • CADERNO 1 • AZUL", "situações coloquiais de comunicação."),
    ("visão republicana de nação. CIÊNCIAS HUMANAS E SUAS TECNOLOGIAS • 1º DIA • CADERNO 1 • AZUL •", "visão republicana de nação."),
    ("o viés racial. 2025ENEM2025ENEM2025 MATEMÁTICA E SUAS TECNOLOGIAS Questões de 136 a 180", "o viés racial."),
    ("recusar a publicação do romance. Questões de 01 a 05 (opção espanhol)", "recusar a publicação do romance."),
    ("fiel ao real. INSTRUÇÕES PARA A REDAÇÃO • O rascunho da redação deve ser feito", "fiel ao real."),
    ("despercebida.\nLeia o texto a seguir para responder às questões de 3 a 5.", "despercebida."),
    ("plano diretor.\nLeia o texto a seguir para responder às questões de nos 28 a 31.\nAraci", "plano diretor."),
    ("alternância de turnos de fala. Leia o Texto III para responder às questões 8 e 9. Texto III", "alternância de turnos de fala."),
    ("II e IV Leia o Texto IV para responder às questões 10 e 11.", "II e IV"),
    ("dos cantos a serem entoados. Texto para as questões 116 e 117 Canção do vento", "dos cantos a serem entoados."),
    ("meados de 1980.\nInstrução: Texto para as questões de números 13 a 16.\nLeia o depoimento", "meados de 1980."),
    ("write Shakespearean jokes. Directions: Read texts I, II and III and answer", "write Shakespearean jokes."),
    ("o Brasil e Portugal. Sobre isso, leia o Texto 2, uma notícia", "o Brasil e Portugal."),
    ("como a Cordilheira dos Andes. Desempenho dos candidatos Conforme o gráfico acima", "como a Cordilheira dos Andes."),
    ("a situação melhor no futuro. Para as questões 36 e 37, leia o texto abaixo. Advice", "a situação melhor no futuro."),
])
def test_vazamento_de_cabecalho_ou_instrucao(suja, limpa):
    q = aplicar("Assinale a alternativa correta.", [suja, "outra opção.", "mais uma opção."])
    assert q["alternativas"] == [limpa, "outra opção.", "mais uma opção."]


@pytest.mark.parametrize("nota", ["Note e adote: Despreze a massa do fio.", "NOTE E ADOTE g = 10 m/s2"])
def test_note_e_adote_vai_para_o_enunciado(nota):
    q = aplicar("Qual a velocidade?", ["3 m/s " + nota, "4 m/s", "5 m/s"])
    assert q["alternativas"] == ["3 m/s", "4 m/s", "5 m/s"]
    assert q["enunciado"].endswith(nota)


@pytest.mark.parametrize("texto", [
    "melhorar o desempenho dos candidatos nas provas.",
    "propor estratégias para responder às questões sociais.",
    "Leia o texto com atenção antes de responder.",
    "cobrir as questões de 1 a 5 do edital.",
    "o 1º dia • caderno de campo.",
    "o ensino de Ciências Humanas e suas Tecnologias no ensino médio.",
])
def test_nao_corta_texto_legitimo(texto):
    q = aplicar("Assinale a alternativa correta.", [texto, "outra opção."])
    assert q["alternativas"][0] == texto


@pytest.mark.parametrize("sufixo", [
    "Processo Seletivo EFOMM/ 2027 - Exame de Conhecimentos...",
    "Exame de Conhecimentos... secssecscerenscan",
    "Prova: Branca - PS-EFOMM/2027",
    " QUÍMICA Constantes Constante de Avogadro (Na)",
    " • 31 • FÍSICA Constantes Físicas Temperatura de fusão",
    " • 37 • TABELA PERIÓDICA • 38 • QUÍMICA",
    " Os Textos 5, 6, 7 e 8 servem de base à Questão 03. Texto 6",
    " Os Textos 5, 6, 7 e 8 servem de base às Questões 03 e 04. Texto 5",
    " 15 As questões de 20 a 23 avaliam o conhecimento de língua estrangeira",
    " 14 SSA UPE – 2ª FASE 1º DIA Text 3 (for question 23)",
    " SSA - 2ª FASE 2º DIA Texto para a questão 17.",
    " 20 INGLÊS Text 1 (for questions 20 and 21)",
    " ESPANHOL Texto 1 (Preguntas de 33 a 36)",
    " Texto para las cuestiones 22 y 23",
    " Texto para as duas próximas questões",
    " 6 As questões (03) e (04) referem-se ao texto a seguir",
    " As questões de 37 a 40 referem-se ao texto destacado a seguir",
    " As questões de números 41 a 43 devem ser respondidas com base no enunciado",
    " Atenção: Para responder às questões de números 16 e 17, considere",
    " PARA AS QUESTÕES 38 a 40 , RESPONDA DE ACORDO COM O TEXTO 3",
    " TEXTII Read the text below and answer questions 27 and 28.",
    " Read the text below and answer the following three questions.",
    " Leia atentamente o texto a seguir para responder às questões de 34 a 36.",
    " QUESTÕES 71 e 72 Leia atentamente o texto seguinte:",
    " Rascunho", " Rascunho CIÊNCIAS", " TIPO 1 – BRANCA Rascunho Realização",
    " Espaço livre Com base no documentário Histórias da fome no Brasil, julgue",
    " Espaço livre Soluções de glutaraldeído (0,5-2,5%)",
    " RASCUNHO", " RASCUNHO RASCUNHO", " ▬ RASCUNHO ▬▬▬ 26/26", " RASCUNHO 13",
    " RASCUNHO CONCURSO DE ADMISSÃO QUESTÕES DE 16 A 40",
    " RASCUNHO MATEMÁTICA x ∈", " RASCUNHO " + "A0" * 16,
    " Espaço livre Historicamente, a química desenvolveu-se",
    " FÍSICA Nas questões de Física, quando necessário, utilize:",
    " Direction: Read text IV to answer questions 13 to 16.",
    " Direction: Read the text below and answer questions 33 to 35",
    " PARA AS QUESTÕES DE 38 A 40, RESPONDA DE ACORDO COM O TEXTO 3",
    " 21 Text 2 for question 35. The Fiocruz response",
    " Text 2 (for questions 20 and 21)", " • Texto 2 (questões de 34 a 38)",
    " Questões de 20 a 23 (Opção Inglês) Text 1",
    " ATENÇÃO: use o enunciado a seguir para responder às duas próximas questões.",
    " PRÓ-REITORIA DE ENSINO DEPARTAMENTO DE INGRESSO Texto IX",
    " 8 O texto e as imagens que se seguem referem-se às questões 9 e 10",
])
def test_fim_de_alternativa(sufixo):
    assert aplicar("Qual?", ["A", "un" + sufixo])["alternativas"] == ["A", "un"]


def test_caracteres_pdf():
    assert limpar_texto("S = ቄx ∈IR | 0 < x < 1 2ቅ") == "S = {x ∈IR | 0 < x < 1 2}"
    assert limpar_texto("ሼሺxሻሽ ሾxሿ ቀyቁ ቃ0,1ቂ") == "{(x)} [x] (y) ]0,1["
    assert limpar_texto("a\x00b\x0bc\x0cd\x1fe\nf") == "a b c d e\nf"
    assert limpar_texto("� + � \uf06c ሮ") == "� + � \uf06c ሮ"


def test_lista_numerada():
    assert aplicar("Prefixos\n|- Before\n2- The", [])["enunciado"] == "Prefixos\n1- Before\n2- The"
    for e in ("|- a\n3- b", "a |- b\n2- c", "|- a\nb\n2- c"):
        assert aplicar(e, [])["enunciado"] == e


@pytest.mark.parametrize("texto", [
    "Os Textos 9 e 10 também exploram a linguagem figurada.",
    "A. Os Textos 13 e 14 evidenciam relações intertextuais.",
    "A tabela periódica é útil.", "Uma Prova: Branca de Neve.",
    "Salvo na pasta Rascunho, automaticamente.", "modo rascunho",
    "O RASCUNHO deve ser entregue.", "A alternativa RASCUNHO indica um estado.",
])
def test_preserva_referencias(texto):
    assert aplicar("Qual?", [texto])["alternativas"] == [texto]
