import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'montagem'))
from classificar_topicos import portugues  # noqa: E402

TEXTO, TIPO, COESAO = 'Compreensão e Interpretação de Texto', 'Tipologia, Gêneros e Discurso', 'Coesão, Coerência e Conectivos'
SEM, CLASSES, FUNCOES = 'Semântica, Vocabulário e Figuras', 'Classes de Palavras, Verbos e Pronomes', 'Funções Sintáticas da Oração'
COORD, PONTO, REESC = 'Coordenação e Subordinação', 'Pontuação', 'Reescrita e Paralelismo'
CONC, CRASE, ORTO = 'Concordância Verbal e Nominal', 'Regência e Crase', 'Ortografia, Acentuação e Formação de Palavras'


@pytest.mark.parametrize('comando,topico', [
    ('O autor do texto defende que', TEXTO),
    ('Conforme o texto, é correto afirmar que', TEXTO),
    ('Esse fragmento é um exemplo de texto de base', None),
    ('O fragmento apresenta predominantemente uma sequência que é', None),
    ('Assinale a opção que indica as funções de linguagem presentes na frase.', TIPO),
    ('O pronome “ele” recupera o termo anterior.', COESAO),
    ('A palavra “isso” tem como referente', COESAO),
    ('No texto, o vocábulo “aparente” está empregado com o sentido de', SEM),
    ('Os dois adjetivos abaixo que expressam qualidades são:', CLASSES),
    ('A forma verbal “passara” denota um fato anterior a outro.', CLASSES),
    ('O termo sublinhado exerce a função de', FUNCOES),
    ('A oração “para pedir uma semana” exprime circunstância de', COORD),
    ('A correção gramatical seria mantida caso se suprimisse a vírgula.', PONTO),
    ('A correção gramatical seria preservada caso se inserisse o acento indicativo de crase.', CRASE),
    ('A correção gramatical e os sentidos do texto seriam preservados caso o trecho fosse alterado.', REESC),
    ('Assinale a frase em que há erro de ortografia.', ORTO),
    ('No que concerne à tipologia de controle, assinale a afirmativa correta.', None),
    ('Acerca de pontuação e de regência verbal, assinale a opção correta.', None),
])
def test_comandos(comando, topico):
    assert portugues(comando, [], 0) == topico
