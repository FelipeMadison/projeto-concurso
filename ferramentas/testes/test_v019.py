import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(RAIZ / 'montagem'))
sys.path.insert(0, str(RAIZ / 'coleta'))
from classificar_topicos import reservar, portugues
from multi019 import validar


def test_reserva_por_conteudo():
    assert reservar('O texto é claro.') == reservar('O TEXTO e claro!')


def test_portugues():
    assert portugues('conclui-se do texto que', [], False) == 'Compreensão e Interpretação de Texto'
    assert portugues('assinale a correta', [], False) is None


def test_lote():
    q = dict(n=1, enunciado='Qual é a melhor resposta para esta pergunta?',
             alternativas=['um', 'dois', 'três', 'quatro'], gabarito='B', apoio=None)
    assert validar(q)
    assert not validar(dict(q, gabarito='X'))
    assert not validar(dict(q, alternativas=['a'] * 4))
    assert not validar(dict(q, enunciado='Gabarito: B. Qual é a melhor resposta?'))

    assert not validar(dict(q, gabarito='E'))
    assert not validar(dict(q, enunciado='Observe a figura abaixo e marque a opção.'))


def test_extracao_cnu_falha_sem_bloco():
    import pymupdf
    import pytest
    from multi019 import cnu
    with pymupdf.open() as doc:
        doc.new_page().insert_text((70, 70), 'Outro caderno')
        pdf = doc.tobytes()
    with pytest.raises((ValueError, IndexError)):
        list(cnu(pdf, pdf))

def test_precisao_portugues():
    assert portugues('a medida foi aprovada pela maioria dos presentes durante a assembleia.', [], True) is None
    assert portugues('assinale a alternativa correta sobre o manual de redacao da presidencia da republica.', [], False) is None
    assert portugues('o emprego da virgula apos o termo e facultativo.', [], True) == 'Pontuação'
    assert portugues('o pronome retoma a expressao anterior.', [], True) == 'Coesão, Coerência e Conectivos'
    assert portugues('qual o significado do termo destacado?', [], False) == 'Semântica, Vocabulário e Figuras'

