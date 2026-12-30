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
