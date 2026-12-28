"""Confere o formato das fichas e das leis. Roda sem o acervo, para quem quer contribuir com texto."""
import json
import re
from pathlib import Path

import pytest

import conteudo

PASTA = Path(__file__).resolve().parents[2] / 'conteudo'


def ler(nome):
    return json.loads((PASTA / nome).read_text(encoding='utf-8'))


def test_fichas_completas_e_com_id_unico():
    ids, erros = set(), []
    for f in ler('fichas.json'):
        for t in f['topicos']:
            onde = f"{f['materia']} > {t.get('nome')}"
            falta = [c for c in ('id', 'nome', 'busca', 'resumo', 'pontos', 'pegadinhas', 'exemplo') if not t.get(c)]
            if falta: erros.append(f'{onde}: falta {falta}')
            if t.get('id') in ids: erros.append(f'{onde}: id repetido')
            ids.add(t.get('id'))
            if t.get('exemplo') and not all(t['exemplo'].get(c) for c in ('pergunta', 'resposta')): erros.append(f'{onde}: teste rápido incompleto')
            r, q = t.get('resolvido'), t.get('quadro')
            if r and not all(r.get(c) for c in ('problema', 'passos', 'resultado')): erros.append(f'{onde}: exemplo resolvido incompleto')
            if q and any(len(l) != len(q['colunas']) for l in q['linhas']): erros.append(f'{onde}: quadro com linha de tamanho diferente')
            if any(not all(e.get(c) for c in ('errado', 'certo', 'porque')) for e in t.get('erros', [])): erros.append(f'{onde}: erro comum incompleto')
            for c in t.get('cartoes', []):
                if not all(c.get(x) for x in ('frente', 'verso')): erros.append(f'{onde}: cartão incompleto')
            if (r or q) and not t.get('base'): erros.append(f'{onde}: sem fonte em "base"')
    assert not erros, '\n'.join(erros)


def test_leis_com_texto_e_fonte():
    leis = ler('leis.json')
    assert len({l['sigla'] for l in leis}) == len(leis)
    assert all(l['nome'] and l['fonte'] and l['artigos'] and all(len(a) == 2 and a[1].strip() for a in l['artigos']) for l in leis)


def test_resolucoes_completas_curtas_e_sem_marcacao():
    if not (PASTA / 'resolucoes.json').exists(): return
    marcas, vistos, erros = re.compile(r'\*\*|__|`|\$[^$]*[\\^_{][^$]*\$|\\[a-zA-Z(\[]|^\s*#{1,6}\s|\]\(', re.M), set(), []
    for r in ler('resolucoes.json'):
        onde = f"resolução {r.get('h')}"
        falta = [c for c in ('h', 'materia', 'gabarito', 'cobra', 'caminho', 'alternativas', 'guarde') if not r.get(c)] + ([] if isinstance(r.get('base'), list) else ['base'])
        if falta: erros.append(f'{onde}: falta {falta}'); continue
        if r['h'] in vistos: erros.append(f'{onde}: h repetido')
        vistos.add(r['h'])
        if len(r['cobra']) > 160: erros.append(f'{onde}: "cobra" passa de 160 caracteres')
        if not 1 <= len(r['caminho']) <= 4: erros.append(f'{onde}: "caminho" precisa de 1 a 4 passos')
        if any(not a.get('letra') or not isinstance(a.get('certa'), bool) or not a.get('porque') for a in r['alternativas']): erros.append(f'{onde}: alternativa incompleta'); continue
        if [a['letra'] for a in r['alternativas'] if a['certa']] != [r['gabarito']]: erros.append(f'{onde}: "certa" não bate com o gabarito')
        if any(len(a['porque']) > 400 for a in r['alternativas']): erros.append(f'{onde}: "porque" passa de 400 caracteres')
        textos = [r['cobra'], r['guarde'], *r['caminho'], *r['base'], *(a['porque'] for a in r['alternativas'])]
        if any(marcas.search(re.sub(r'\$_[A-Z]+', '', t)) for t in textos): erros.append(f'{onde}: tem markdown ou LaTeX')   # $_ENV e afins sao variaveis do PHP
    assert not erros, '\n'.join(erros)


def test_ficha_que_travaria_a_sessao_de_cartoes_e_recusada():
    boa = {'topicos': [{'cartoes': [{'id': 'c0123456789'}]}]}
    conteudo.conferir_ficha('Física', boa)
    for materia, ficha in [('', boa), ('m' * 121, boa), ('Física', {'topicos': [{'cartoes': [{'id': 'x1'}]}]}),
                           ('Física', {'topicos': [{'cartoes': [{'id': 'c0123456789'}, {'id': 'c0123456789'}]}]})]:
        with pytest.raises(AssertionError):
            conteudo.conferir_ficha(materia, ficha)


def test_quesitos_que_o_banco_nao_guardaria_sao_recusados():
    conteudo.conferir_quesitos('p', [['nome', [[0, 'a'], [1000, 'b']]]] * 20)
    for ruim in [[['n', [[0, 'a']]]] * 21, [['n', [[1001, 'a']]]], [['n', [[-1, 'a']]]]]:
        with pytest.raises(AssertionError):
            conteudo.conferir_quesitos('p', ruim)
