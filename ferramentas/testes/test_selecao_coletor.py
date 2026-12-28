import pathlib
import sys
import urllib.error

sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / 'coleta'))
import selecao_coletor as S

LINHAS = """LÍNGUA PORTUGUESA
TEXTO I
Um texto de apoio qualquer.
1. No texto, a palavra destacada é:
A) nome
B) verbo
de ligação
C) artigo
D) pronome
MATEMÁTICA
2. Quanto é 2 + 2?
A) 1
B) 2
C) 3
D) 4""".splitlines()


def test_robots_bloqueia_host_fechado_e_libera_sem_arquivo():
    S._robots.clear()
    assert not S.permitido('https://anexos.cdn.selecao.net.br/a.pdf', lambda u: b'User-agent: *\nDisallow: /')

    def nao_existe(u):
        raise urllib.error.HTTPError(u, 404, 'x', None, None)

    assert S.permitido('https://anexos-r2.selecao.net.br/a.pdf', nao_existe)

    def falhou(u):
        raise OSError

    assert not S.permitido('https://outro.example/a.pdf', falhou)
    S._robots.clear()


def test_so_gabarito_definitivo():
    assert S.classificar('Gabarito Definitivo das Provas') == 'gabarito'
    assert S.classificar('Gabarito Final (oficial)') == 'gabarito'
    assert S.classificar('Gabarito Preliminar') is None
    assert S.classificar('Caderno de Questões') == 'caderno'
    assert S.classificar('Resultado Final') is None


def test_gabarito_por_cargo():
    chaves = S.parse_gabarito('301 - GUARDA\n01: A\n02: X\n302 - BOMBEIRO\n01: B\n02: C')
    assert S.escolher_gabarito(chaves, '302') == {1: 'B', 2: 'C'}
    assert S.escolher_gabarito(chaves, '') is None
    assert S.escolher_gabarito({'1': {1: 'A'}, '2': {1: 'A'}}, '') == {1: 'A'}


def test_parser_de_questoes():
    a, b = S.parse_questoes(LINHAS)
    assert a['materia'] == 'Língua Portuguesa' and 'apoio qualquer' in a['apoio']
    assert a['alternativas'][1] == 'verbo de ligação'
    assert b['materia'] == 'Matemática' and b['apoio'] == '' and b['alternativas'][3] == '4'


def test_descartes():
    q = {'n': 1, 'enunciado': 'Observe a figura.', 'apoio': '', 'alternativas': ['a', 'b', 'c', 'd']}
    assert S.motivo_descarte(q, {1: 'A'}) == 'depende_de_figura'
    assert S.motivo_descarte(q, {1: 'X'}) == 'anulada'
    assert S.motivo_descarte(q, {}) == 'sem_gabarito'
    assert S.motivo_descarte({**q, 'enunciado': 'Quanto é?'}, {1: 'E'}) == 'gabarito_fora_das_alternativas'
    assert S.motivo_descarte({**q, 'enunciado': 'Quanto é?'}, {1: 'A'}) is None
