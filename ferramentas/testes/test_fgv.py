"""Coletor da FGV: a prova so pode receber o gabarito do proprio cargo, tipo e turno."""
import pathlib, sys
import pytest
pytest.importorskip('pymupdf')
sys.path.insert(0, str(pathlib.Path(__file__).parents[1] / 'coleta'))
import fgv_coletor as F


def pares(letras): return ''.join(f'{i}\n{c}\n' for i, c in enumerate(letras, 1))
def colunas(letras): return '\n'.join(str(i) for i in range(1, len(letras) + 1)) + '\n' + '\n'.join(letras) + '\n'


CAB = 'CONCURSO PÚBLICO – EDITAL Nº 01/2025\nGABARITO DEFINITIVO DA PROVA APLICADA NO DIA 12/01/2025\nPágina 1 de 2\n'


def test_titulos_com_e_sem_a_palavra_tipo():
    t = CAB + 'Analista do MPU - Arquivologia - 1\n' + pares('CDA') + 'Analista Contábil - Classe A – Prova Tipo 1\n' + pares('BC*') + 'ÁREA CONTÁBIL - PROVA TIPO  2\n' + colunas('EEA')
    d, ano, g = F.ler_gabarito(t)
    assert d and ano == 2025
    assert g[('analista do mpu arquivologia', 1, None)] == {1: 'C', 2: 'D', 3: 'A'}
    assert g[('analista contabil classe a', 1, None)] == {1: 'B', 2: 'C', 3: 'X'}
    assert g[('area contabil', 2, None)] == {1: 'E', 2: 'E', 3: 'A'}


def test_manha_e_tarde_nao_se_misturam():
    t = CAB.replace('Página', 'MANHÃ\nPágina') + 'Auditor - Contábil - TIPO 1\n' + colunas('ABC') + CAB.replace('Página', 'TARDE\nPágina') + 'Auditor - Contábil - TIPO 1\n' + colunas('DEA')
    g = F.ler_gabarito(t)[2]
    assert g[('auditor contabil', 1, 'manha')] == {1: 'A', 2: 'B', 3: 'C'}
    assert g[('auditor contabil', 1, 'tarde')] == {1: 'D', 2: 'E', 3: 'A'}


def test_cargo_repetido_sem_turno_fica_de_fora():
    t = CAB + 'Auditor - TIPO 1\n' + colunas('ABC') + 'Auditor - TIPO 1\n' + colunas('DEA')
    assert F.ler_gabarito(t)[2] == {}


def test_continuacao_do_mesmo_cargo_se_soma():
    t = CAB + 'Auditor - TIPO 1\n1\n2\nA\nB\n3\n4\nC\nD\n'
    assert F.ler_gabarito(t)[2] == {('auditor', 1, None): {1: 'A', 2: 'B', 3: 'C', 4: 'D'}}


def test_liga_o_arquivo_ao_cargo():
    c = [('tecnico perfil interno', 1, None), ('analista perfil interno', 1, None), ('analista perfil tecnologico', 1, None)]
    assert F.casar('cns001-analista-tecnologicocns001-tipo-1.pdf', c, None) == c[2]
    assert F.casar('cnm002-tecnico-internocnm002-tipo-1.pdf', c, None) == c[0]
    a = [('analista de sistemas classe a', 1, None), ('analista de sistemas classe b', 1, None)]
    assert F.casar('analista-de-sistemas-classe-bcns010-tipo-1.pdf', a, None) == a[1]


def test_na_duvida_nao_liga():
    c = [('auditor controle externo contabil', 1, None), ('auditor controle externo direito', 1, None)]
    assert F.casar('auditor-controle-externo-tipo-1.pdf', c, None) is None
    assert F.casar('medico-tipo-1.pdf', c, None) is None


def test_o_turno_decide():
    c = [('auditor contabil', 1, 'manha'), ('auditor contabil', 1, 'tarde')]
    assert F.casar('auditor-contabil-tipo-1.pdf', c, 'tarde') == c[1]
    assert F.casar('auditor-contabil-tipo-1.pdf', c, None) is None
    assert F.casar('auditor-contabil-tipo-1.pdf', c[:1], 'tarde') is None


def test_turno_no_titulo_do_cargo():
    g = F.ler_gabarito(CAB + 'Auditor - Direito - Manhã - TIPO  1\n' + colunas('AB') + 'Auditor - Direito - Tarde - TIPO  1\n' + colunas('CD'))[2]
    assert g == {('auditor direito', 1, 'manha'): {1: 'A', 2: 'B'}, ('auditor direito', 1, 'tarde'): {1: 'C', 2: 'D'}}


def test_turno_depois_do_tipo():
    g = F.ler_gabarito(CAB + 'Técnico - Hidrologia - 1 - Turno Manhã\n' + pares('AB') + 'Técnico - Hidrologia - 1 - Turno Tarde\n' + pares('CD'))[2]
    assert g == {('tecnico hidrologia', 1, 'manha'): {1: 'A', 2: 'B'}, ('tecnico hidrologia', 1, 'tarde'): {1: 'C', 2: 'D'}}


def test_codigo_colado_no_nome_do_arquivo():
    c = [('analista judiciario analise de sistemas', 1, None), ('analista judiciario analise de sistemas redes', 1, None), ('analista do mpu arquivologia', 1, None)]
    assert F.casar('analista-judiciario-especialidade-analise-de-sistemasaj-asi-tipo-1.pdf', c, 'manha') == c[0]
    assert F.casar('analista-judiciario-especialidade-analise-de-sistemas-redesaj-asr-tipo-1.pdf', c, 'manha') == c[1]
    assert F.casar('a01-analista-do-mpu-arquivologiaa01-tipo-1.pdf', c, None) == c[2]


def test_alternativa_numerica_e_comando_repetido_nao_sao_cabecalho(monkeypatch):
    def pagina(n, p):
        l = ['CONCURSO PÚBLICO', 'ANALISTA']
        for i in (n, n + 1): l += [str(i), f'Pergunta de número {i} sobre um assunto', 'qualquer da prova.', 'Está correto o que se afirma em', *(f'({c}) {i * 10 + j}.' for j, c in enumerate('ABCDE'))]
        return l + ['NÍVEL SUPERIOR', f'TIPO 1 – BRANCA – PÁGINA {p}']
    monkeypatch.setattr(F, 'linhas_pdf', lambda b: [pagina(2 * p + 1, p + 3) for p in range(5)])
    Q = F.questoes(b'')
    assert [q['n'] for q in Q] == list(range(1, 11))
    assert Q[1]['alternativas'] == ['20.', '21.', '22.', '23.', '24.']
    assert all(q['enunciado'].endswith('Está correto o que se afirma em') for q in Q)
    assert 'CONCURSO' not in str(Q) and 'BRANCA' not in str(Q)


def test_cargo_mais_especifico_que_o_gabarito_nao_pega_o_generico():
    # o gabarito tem 'banco de dados' com outra grafia: melhor ficar sem do que receber o de 'analise de sistemas'
    c = [('analista analise de sistemas', 1, None), ('analista analise de sistemas banco de dados', 1, None)]
    assert F.casar('analista-analise-de-sistemas-banco-dadosxyz-tipo-1.pdf', c, None) is None


def test_cargo_lido_na_capa():
    capa = ['CONCURSO PÚBLICO', 'MANHÃ', 'AUDITOR DE CONTROLE EXTERNO -', 'TECNOLOGIA DA INFORMAÇÃO', '(INFRAESTRUTURA E SEGURANÇA)', 'NÍVEL SUPERIOR TIPO 1 – BRANCA', 'Além deste caderno sobre engenharia']
    c = [('auditor de controle externo tecnologia da informacao infraestrutura e seguranca', 1, None), ('auditor de controle externo engenharia', 1, None)]
    assert F.casar_capa(capa, c, None) == c[0]
    assert F.casar_capa(capa, c[1:], None) is None


def test_gabarito_trocado_aparece_nas_questoes_repetidas():
    q = lambda e, g: dict(n=1, enunciado=e, alternativas=['a', 'b'], gabarito=g)
    P = [dict(base='x', q=[q('E1', 'A'), q('E2', 'B')]), dict(base='y', q=[q('E1', 'A'), q('E2', 'B')]), dict(base='z', q=[q('E1', 'B'), q('E2', 'A')])]
    assert F.conflitos(P) == {('x', 'z'): 2, ('y', 'z'): 2}


def test_gabarito_em_colunas_da_pbh():
    vis = [['GABARITO APÓS RECURSOS', 'AGENTE EXECUTIVO', 'Conteúdo - Tipo 1 Conteúdo - Tipo 2', '1 D 1 A', '2 Anulada 2 B', 'Página 1 de 2'],
           ['3 C 3 C', 'ARQUITETO', 'Conteúdo - Tipo 1', '1 E', '2 B', 'FERNANDA DE SIQUEIRA']]
    g = F.ler_tabela(vis)
    assert g[('agente executivo', 1, None)] == {1: 'D', 2: 'X', 3: 'C'}
    assert g[('agente executivo', 2, None)] == {1: 'A', 2: 'B', 3: 'C'}
    assert g[('arquiteto', 1, None)] == {1: 'E', 2: 'B'}
    assert ('arquiteto', 2, None) not in g


def test_tabela_so_vale_com_o_titulo_conteudo_tipo():
    txt = 'GABARITO APÓS RECURSOS\nAUDITOR\nConteúdo - Tipo 1\n1 A\n'
    d, ano, g = F.gabaritos_texto(txt, [txt.split('\n')])
    assert d and g == {('auditor', 1, None): {1: 'A'}}
    assert F.gabaritos_texto('GABARITO PRELIMINAR\nAuditor - TIPO 1\n1\nA\n')[0] is False


def test_siglas_dos_arquivos_da_pbh():
    c = [('engenheiro engenharia de agrimensura', 1, None), ('analista de planejamento e gestao governamental ciencias contabeis', 1, None), ('analista de politicas publicas quimica', 1, None)]
    assert F.casar('cns301-eng-agrimensuracns301-tipo-1.pdf', c, None) == c[0]
    assert F.casar('cns102-apg-ciencias-contabeiscns102-tipo-1.pdf', c, None) == c[1]
    assert F.casar('cns204-app-quimicacns204-tipo-1.pdf', c, None) == c[2]


def test_titulo_com_cge_definitivo_e_turno_no_cargo():
    g = F.ler_gabarito(CAB + 'Auditor CGE - Auditoria - 1 - Turno Manhã\n' + pares('AB') + 'Auditor CGE - Auditoria - 1 - Turno Tarde\n' + pares('CD'))[2]
    assert g[('auditor cge auditoria', 1, 'manha')] == {1: 'A', 2: 'B'} and g[('auditor cge auditoria', 1, 'tarde')] == {1: 'C', 2: 'D'}
