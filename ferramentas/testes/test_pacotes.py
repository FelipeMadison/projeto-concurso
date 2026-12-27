from pathlib import Path
import sqlite3
from contextlib import closing

import pytest

import pacotes


@pytest.fixture
def acervo(tmp_path):
    a = tmp_path / 'acervo.db'
    with closing(sqlite3.connect(a)) as d, d:
        d.executescript("""
          CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE TABLE questao(id INTEGER PRIMARY KEY, enunciado TEXT);
          CREATE TABLE material(chave TEXT PRIMARY KEY, valor TEXT NOT NULL) WITHOUT ROWID;
          CREATE TABLE artigo(id INTEGER PRIMARY KEY, lei TEXT NOT NULL, ordem INTEGER NOT NULL, texto TEXT NOT NULL);
          CREATE VIRTUAL TABLE busca_lei USING fts5(texto, content='', tokenize="unicode61 remove_diacritics 2");
          INSERT INTO meta VALUES('indice','{}'); INSERT INTO questao VALUES(1,'x');
          INSERT INTO material VALUES('indice','{}'),('ficha:Física','{"v":1}'),('propostas','[]'),('proposta:7','texto da banca');
          INSERT INTO artigo VALUES(1,'CF',0,'Art. 5º Todos são iguais.'),(2,'CF',1,'Art. 37. A administração pública.');
          INSERT INTO busca_lei(rowid,texto) SELECT id,'Constituição '||texto FROM artigo;""")
    return a


def consulta(arq, sql):
    with closing(sqlite3.connect(arq)) as d:
        return d.execute(sql).fetchall()


def test_material_leva_so_o_material_e_a_busca_funciona(acervo, tmp_path):
    antes = acervo.read_bytes()
    um, dois = tmp_path / 'm1.db', tmp_path / 'm2.db'
    v = pacotes.material(acervo, um)
    assert pacotes.material(acervo, dois) == v and um.read_bytes() == dois.read_bytes()
    assert acervo.read_bytes() == antes
    assert consulta(um, 'SELECT chave FROM material ORDER BY chave') == [('ficha:Física',), ('indice',)]
    assert consulta(um, "SELECT valor FROM meta WHERE nome='material_versao'") == [(v,)]
    assert not consulta(um, "SELECT 1 FROM sqlite_master WHERE name='questao'")
    # o nome da lei so existe no indice, nao no artigo: a copia precisa trazer o indice pronto
    assert consulta(um, """SELECT a.ordem FROM busca_lei b JOIN artigo a ON a.id=b.rowid WHERE busca_lei MATCH '"constituicao" "administracao"'""") == [(1,)]
    consulta(um, "INSERT INTO busca_lei(busca_lei) VALUES('integrity-check')")
    assert not list(tmp_path.glob('*.parcial'))


def test_questoes_copia_tudo_e_marca_versao_e_formato(acervo, tmp_path):
    antes = acervo.read_bytes()
    saida = tmp_path / 'fora' / 'q.db'
    pacotes.questoes(acervo, saida, '2026.1')
    assert acervo.read_bytes() == antes
    assert dict(consulta(saida, 'SELECT nome,valor FROM meta')) == {'indice': '{}', 'acervo_versao': '2026.1', 'acervo_formato': '1'}
    assert consulta(saida, 'SELECT count(*) FROM material') == [(4,)]
    outra = tmp_path / 'q2.db'
    assert pacotes.questoes(acervo, outra) == pacotes.sha256(acervo)[:12]


def test_questoes_grava_a_ordem_so_quando_informada(acervo, tmp_path):
    pacotes.questoes(acervo, tmp_path / 'sem.db')
    assert not consulta(tmp_path / 'sem.db', "SELECT 1 FROM meta WHERE nome='acervo_ordem'")
    pacotes.main(['questoes', str(acervo), str(tmp_path / 'com.db'), '--ordem', '3'])
    assert consulta(tmp_path / 'com.db', "SELECT valor FROM meta WHERE nome='acervo_ordem'") == [('3',)]


def test_nao_grava_por_cima_da_origem(acervo):
    with pytest.raises(SystemExit):
        pacotes.questoes(acervo, acervo)
    with pytest.raises(SystemExit):
        pacotes.material(acervo.with_name('nao-ha.db'), acervo.with_name('s.db'))


def test_o_comando_exige_ordem_e_que_ela_cresca(acervo, tmp_path):
    saida = str(tmp_path / 'q.db')
    for extra in ([], ['--ordem', '0']):
        with pytest.raises(SystemExit):
            pacotes.main(['questoes', str(acervo), saida, *extra])
    assert not Path(saida).exists()
    pacotes.main(['questoes', str(acervo), saida, '--ordem', '3'])
    for n in ('3', '2'):
        with pytest.raises(SystemExit):
            pacotes.main(['questoes', str(acervo), saida, '--ordem', n])
    pacotes.main(['questoes', str(acervo), saida, '--ordem', '4'])
    assert consulta(saida, "SELECT valor FROM meta WHERE nome='acervo_ordem'") == [('4',)]
    pacotes.main(['material', str(acervo), str(tmp_path / 'm.db')])
