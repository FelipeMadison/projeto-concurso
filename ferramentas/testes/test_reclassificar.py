import json
import sqlite3
from contextlib import closing

import pytest

import reclassificar


@pytest.fixture
def acervo(tmp_path):
    a = tmp_path / 'acervo.db'
    with closing(sqlite3.connect(a)) as d, d:
        d.executescript("""CREATE TABLE meta(nome TEXT PRIMARY KEY, valor TEXT NOT NULL); CREATE TABLE materia(id INTEGER PRIMARY KEY, nome TEXT NOT NULL);
          CREATE TABLE questao(id INTEGER PRIMARY KEY, materia INTEGER, enunciado TEXT);
          INSERT INTO materia VALUES(7,'Física'),(9,'Banco de Dados'); INSERT INTO questao VALUES(1,7,'a'),(2,NULL,'b'),(3,NULL,'c'),(4,NULL,'anulada');""")
        d.execute("INSERT INTO meta VALUES('indice',?)", (json.dumps({'materias': ['Física', 'Banco de Dados'], 'm': [0, -1, -1], 'p': [0, 0, 0]}),))
    return a


def ler(a):
    with closing(sqlite3.connect(a)) as d:
        return d.execute('SELECT * FROM questao ORDER BY id').fetchall(), json.loads(d.execute('SELECT valor FROM meta').fetchone()[0])


def test_so_preenche_o_que_estava_vazio(acervo):
    assert reclassificar.aplicar(acervo, {'1': 'Banco de Dados', '2': 'Banco de Dados', '4': 'Física', '99': 'Física'}) == 2
    questoes, indice = ler(acervo)
    assert questoes == [(1, 7, 'a'), (2, 9, 'b'), (3, None, 'c'), (4, 7, 'anulada')]
    assert indice == {'materias': ['Física', 'Banco de Dados'], 'm': [0, 1, -1], 'p': [0, 0, 0]}


def test_materia_desconhecida_nao_grava_nada(acervo):
    antes = ler(acervo)
    with pytest.raises(SystemExit, match='Astrologia'):
        reclassificar.aplicar(acervo, {'2': 'Física', '3': 'Astrologia'})
    assert ler(acervo) == antes
