"""Confere o formato das fichas e das leis. Roda sem o acervo, para quem quer contribuir com texto."""
import json
from pathlib import Path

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
