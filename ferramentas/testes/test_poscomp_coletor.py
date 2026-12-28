import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / 'coleta'))
import poscomp_coletor as P


def test_acentos_de_latex():
    assert P.acentos('Qual ´e o n´umero? Sele¸c˜ao') == 'Qual é o número? Seleção'


def test_chave_com_anulada():
    assert P.parse_chave('1\nC\n2\n∗\n3 - anulada -\n4. (e)') == {1: 'C', 2: 'X', 3: 'X', 4: 'E'}


def test_questoes():
    q = P.parse_questoes(['Questão 1.', '[MAT]', 'Quanto vale?', '(a) um (b) dois', '(c) três', '(d) quatro',
                          '(e) cinco', '2. Outra?', 'a) sim', 'b) não', 'c) x', 'd) y', 'e) z'])
    assert [x['n'] for x in q] == [1, 2]
    assert q[0]['enunciado'] == 'Quanto vale?' and q[0]['alternativas'][1] == 'dois'
    assert q[1]['alternativas'][4] == 'z'
