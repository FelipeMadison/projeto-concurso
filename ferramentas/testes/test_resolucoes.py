"""Montagem das resolucoes comentadas, com dados ficticios."""
import copy
import json
import sqlite3

import pytest

import conteudo

RES = {'h': 'aaaa', 'materia': 'Direito Penal', 'gabarito': 'B', 'cobra': 'Conceito inventado.', 'caminho': ['Passo um.'],
       'alternativas': [{'letra': l, 'certa': l == 'B', 'porque': 'Motivo inventado.'} for l in 'ABCD'], 'guarde': 'Frase.', 'base': ['art. 1º']}
CE = RES | {'h': 'bbbb', 'gabarito': 'E', 'alternativas': [{'letra': l, 'certa': l == 'E', 'porque': 'Motivo.'} for l in 'CE']}


def montar(tmp_path, lista):
    d = sqlite3.connect(':memory:')
    d.executescript("""CREATE TABLE questao(id INTEGER PRIMARY KEY, alternativas TEXT, gabarito TEXT, ce INTEGER, h TEXT);
      INSERT INTO questao VALUES(1,'[]','E',1,'bbbb'),(2,'["um","dois","tres","quatro"]','B',0,'aaaa');""")
    f, gravado = tmp_path / 'resolucoes.json', {}
    if lista is not None: f.write_text(json.dumps(lista), encoding='utf-8')
    return conteudo.resolucoes(d, f, gravado.__setitem__), gravado


def test_sem_o_arquivo_nada_e_gravado(tmp_path):
    assert montar(tmp_path, None) == (0, {})


def test_grava_cada_resolucao_sem_h_e_a_lista_por_id(tmp_path):
    n, g = montar(tmp_path, [RES, CE])
    assert n == 2 and g['resolucoes'] == [[1, 'bbbb'], [2, 'aaaa']]
    assert g['resolucao:aaaa'] == {c: v for c, v in RES.items() if c != 'h'}


def mudada(muda):
    r = copy.deepcopy(RES); muda(r); return [r]


@pytest.mark.parametrize('lista, mensagem', [
    (mudada(lambda r: r.update(h='zzzz')), 'não há questão'),
    (mudada(lambda r: r.update(gabarito='A')), 'diferente do acervo'),
    (mudada(lambda r: r['alternativas'].pop()), 'nesta ordem'),
    (mudada(lambda r: r['alternativas'].reverse()), 'nesta ordem'),
    (mudada(lambda r: r['alternativas'][0].update(certa=True)), 'só pode ser verdadeiro'),
    (mudada(lambda r: r['alternativas'][1].update(certa=False)), 'só pode ser verdadeiro'),
    ([RES, RES], 'h repetido'),
])
def test_cada_falha_tem_mensagem_clara(tmp_path, lista, mensagem):
    with pytest.raises(AssertionError, match=mensagem): montar(tmp_path, lista)
