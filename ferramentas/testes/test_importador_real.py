"""Regressão do importador multi-banca: FCC, Vunesp, IBFC, Quadrix, FGV e Cebraspe.

As páginas reproduzem o leiaute de cada banca com texto inventado (nenhuma prova é redistribuída).
O importador do aplicativo (TypeScript) roda no Node, só leitura; os parsers de coleta rodam direto.
"""
import json
import shutil
import subprocess
from pathlib import Path

import pymupdf
import pytest

import cebraspe
import fgv_coletor as fgv
import selecao_coletor as selecao

APP = Path(__file__).resolve().parents[2] / 'app'
NUCLEO = (APP / 'src/nucleo').as_uri()
DRIVER = f"""
import {{ extrair }} from "{NUCLEO}/extrair.ts";
import {{ acharGabarito, lerGabarito }} from "{NUCLEO}/gabarito.ts";
let s = ""; for await (const c of process.stdin) s += c;
const p = JSON.parse(s);
console.log(JSON.stringify(p.paginas ? extrair(p.paginas) : (p.colado ? lerGabarito : acharGabarito)(p.texto, p.config)));
"""


def node(pedido):
    if not shutil.which('node'):
        pytest.skip('sem Node')
    r = subprocess.run(['node', '--input-type=module', '-e', DRIVER], input=json.dumps(pedido),
                       capture_output=True, text=True, encoding='utf-8', timeout=60)
    assert r.returncode == 0, r.stderr
    return json.loads(r.stdout)


def pagina(n, *colunas):
    """Cada coluna é uma lista de linhas; '' abre um espaço."""
    itens = []
    for c, linhas in enumerate(colunas):
        y = 80
        for t in linhas:
            y += 14
            if t:
                itens.append(dict(t=t, x=40 + 290 * c, y=y, w=min(len(t) * 4.6, 260), h=10))
    return dict(n=n, largura=595, altura=842, itens=itens, imagens=[])


def questao(rotulo, marca, letras='ABCDE', tema='do contrato'):
    return [rotulo, f'Assinale a opção que trata corretamente {tema}',
            'descrito pela comissão na última reunião anual.',
            *(f'{marca.format(l)} resposta inventada número {i}.' for i, l in enumerate(letras, 1)), '', '']


LEIAUTES = {
    'FCC': ('{}.', '({})', 'ABCDE'),
    'Vunesp': ('QUESTÃO {:02d}', '({})', 'ABCDE'),
    'IBFC': ('{}.', '{})', 'ABCD'),
    'Quadrix': ('QUESTÃO {}', '({})', 'ABCDE'),
    'FGV': ('{}', '({})', 'ABCDE'),
}


@pytest.mark.parametrize('banca', LEIAUTES)
def test_app_extrai_duas_colunas(banca):
    rotulo, marca, letras = LEIAUTES[banca]
    blocos = [questao(rotulo.format(n), marca, letras) for n in range(1, 7)]
    r = node(dict(paginas=[pagina(1, sum(blocos[:3], []), sum(blocos[3:], []))]))
    assert [q['questao'] for q in r['questoes']] == list(range(1, 7))
    assert r['faltam'] == [] and r['ce'] is False
    for q in r['questoes']:
        assert q['enunciado'].startswith('Assinale') and q['enunciado'].endswith('anual.')
        assert q['alternativas'] == [f'resposta inventada número {i}.' for i in range(1, len(letras) + 1)]


@pytest.mark.parametrize('banca', ['Cebraspe', 'Quadrix'])
def test_app_extrai_certo_errado(banca):
    linhas = ['Com relação ao tema, julgue os itens a seguir.', '']
    for n in range(1, 7):
        linhas += [f'{n} O item inventado de número {n} descreve corretamente o', 'procedimento adotado pela administração.', '']
    r = node(dict(paginas=[pagina(1, linhas)]))
    assert r['ce'] is True
    assert [q['questao'] for q in r['questoes']] == list(range(1, 7))
    assert all(q['enunciado'].endswith('administração.') and not q['alternativas'] for q in r['questoes'])


ESPERADO = ['B', None, 'A', 'D', 'C', 'E']


@pytest.mark.parametrize('texto', [
    'GABARITO\n1 - B\n2 - ANULADA\n3 - A\n4 - D\n5 - C\n6 - E',          # FCC, lista
    '1 2 3 4 5 6\nB X A D C E',                                          # Vunesp, grade
    '1: B\n2: *\n3: A\n4: D\n5: C\n6: E',                                # IBFC
    '1 B 2 Anulada 3 A\n4 D 5 C 6 E',                                    # tabela em várias colunas
    '001-B 002-X 003-A 004-D 005-C 006-E',                               # FCC com zeros
], ids=['lista', 'grade', 'dois-pontos', 'colunas', 'zeros'])
def test_app_le_gabarito(texto):
    config = dict(primeira=1, quantidade=6, alternativas='ABCDE')
    itens = node(dict(texto=texto, config=config))
    assert itens and [i['gabarito'] for i in itens] == ESPERADO
    assert [i['anulada'] for i in itens] == [g is None for g in ESPERADO]


@pytest.mark.parametrize('texto', ['1 C 2 E 3 ANULADA 4 C', '1 - Certo\n2 - Errado\n3 - Anulada\n4 - Certo'])
def test_app_le_gabarito_certo_errado(texto):
    r = node(dict(colado=True, texto=texto, config=dict(primeira=1, quantidade=4, alternativas='CE')))
    assert [i['gabarito'] for i in r['itens']] == ['C', 'E', None, 'C']


def test_app_recusa_gabarito_de_dois_cadernos():
    """Tipo A e Tipo B no mesmo texto: na dúvida não escolhe."""
    texto = 'Caderno Tipo A\n1 - A 2 - B\nCaderno Tipo B\n1 - C 2 - D'
    assert node(dict(texto=texto, config=dict(primeira=1, quantidade=2, alternativas='ABCD'))) is None


def test_ibfc_selecao():
    linhas = ['LÍNGUA PORTUGUESA']
    for n in (1, 2, 3):
        linhas += [f'{n}. Assinale a opção inventada de número {n}.', 'A) um', 'B) dois', 'C) três', 'D) quatro']
    qs = selecao.parse_questoes(linhas)
    assert [(q['n'], q['materia'], q['alternativas']) for q in qs] == [
        (n, 'Língua Portuguesa', ['um', 'dois', 'três', 'quatro']) for n in (1, 2, 3)]
    chaves = selecao.parse_gabarito('101 - Agente\n1: A\n2: *\n3: D\n102 - Técnico\n1: B\n2: C\n3: D')
    assert chaves == {'101': {1: 'A', 2: 'X', 3: 'D'}, '102': {1: 'B', 2: 'C', 3: 'D'}}
    assert selecao.escolher_gabarito(chaves, '') is None
    assert selecao.motivo_descarte(dict(qs[1], apoio=''), chaves['101']) == 'anulada'


def test_fgv_gabarito_por_tipo():
    texto = 'GABARITO DEFINITIVO 2025\nAnalista - TIPO 1\n1 2 3\nA * C\nAnalista - TIPO 2\n1 2 3\nD B *'
    definitivo, ano, g = fgv.ler_gabarito(texto)
    assert definitivo and ano == 2025
    assert g[('analista', 1, None)] == {1: 'A', 2: 'X', 3: 'C'}
    assert g[('analista', 2, None)] == {1: 'D', 2: 'B', 3: 'X'}


def test_fgv_gabarito_em_colunas():
    g = fgv.ler_tabela([['Auditor Fiscal', 'Conteúdo - Tipo 1 Conteúdo - Tipo 2', '1 A 1 C', '2 Anulada 2 B']])
    assert g == {('auditor fiscal', 1, None): {1: 'A', 2: 'X'}, ('auditor fiscal', 2, None): {1: 'C', 2: 'B'}}


def pdf(palavras):
    with pymupdf.open() as d:
        p = d.new_page()
        for x, y, t in palavras:
            p.insert_text((x, y), t, fontsize=10)
        return d.tobytes()


def test_fgv_questoes_de_pdf():
    linhas = []
    for n in (1, 2, 3):
        linhas += [str(n), f'Assinale a opção inventada de número {n}.', *(f'({l}) resposta {l}{n}.' for l in 'ABCDE')]
    qs = fgv.questoes(pdf((50, 100 + 14 * i, t) for i, t in enumerate(linhas)))
    assert [q['n'] for q in qs] == [1, 2, 3]
    assert qs[2]['alternativas'] == [f'resposta {l}3.' for l in 'ABCDE']


def test_cebraspe_gabarito_em_grade():
    palavras = [(50 + 40 * i, y, t) for y, linha in [(100, '1 2 3 4'), (115, 'C E X C'), (150, '5 6'), (165, 'E C')]
                for i, t in enumerate(linha.split())]
    with pymupdf.open(stream=pdf(palavras), filetype='pdf') as d:
        assert cebraspe.gabarito(d) == {1: 'C', 2: 'E', 3: 'X', 4: 'C', 5: 'E', 6: 'C'}
    with pymupdf.open(stream=pdf([(50, 100, '1'), (50, 115, 'C'), (50, 150, '1'), (50, 165, 'E')]), filetype='pdf') as d:
        assert cebraspe.gabarito(d) == {}   # dois cadernos no mesmo arquivo


REAIS = APP.parent / 'local/trabalho/_trab_019/coleta'


@pytest.mark.skipif(not (REAIS / 'enam16.pdf').exists(), reason='PDFs oficiais não vão para o repositório')
def test_fgv_prova_real_enam():
    _, _, chaves = fgv.gabaritos((REAIS / 'enam10.pdf').read_bytes())
    (g,), = [[g for (nome, tipo, _), g in chaves.items() if tipo == 1 and 'enam' in nome]]
    qs = fgv.questoes((REAIS / 'enam16.pdf').read_bytes())
    assert len(qs) >= 0.95 * len(g)
    assert [q['n'] for q in qs] == list(range(1, len(qs) + 1))
