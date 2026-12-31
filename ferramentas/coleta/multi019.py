"""Extrai pares de PDFs oficiais guardados junto ao manifesto urls.json."""
import hashlib
import json
import re
import sys
from pathlib import Path

import pymupdf

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'montagem'))
from higienizar import higienizar
import fgv_coletor as fgv


def validar(q):
    higienizar(q)
    alt = q['alternativas']
    texto = ' '.join([q['enunciado'], q.get('apoio') or '', *alt])
    return (len(q['enunciado']) >= 15 and len(alt) in (4, 5)
            and len({a.strip().casefold() for a in alt if a.strip()}) == len(alt)
            and q['gabarito'] in list('ABCDE'[:len(alt)])
            and not re.search(r'�|¬|#####|gabarito|resposta correta\s*[:=]|questão\s+\d+|tipo 1\s+–|rascunho|prova discursiva|(?:figura|gráfico|tabela) (?:abaixo|acima|a seguir)', texto, re.I))


def cnu(prova, chave):
    with pymupdf.open(stream=chave, filetype='pdf') as doc:
        trecho = doc[0].get_text().split('BLOCO 1 –')[1].split('BLOCO 2 –')[0]
        g = {int(n): a for n, a in re.findall(r'(\d+) - ([ABCDE])', trecho)}
    with pymupdf.open(stream=prova, filetype='pdf') as doc:
        texto = '\n'.join(doc[i].get_text().split('BLOCO 1 - MANHÃ\n')[1] for i in range(2, 7))
    partes = re.split(r'(?m)^(\d{1,2})\s*$', texto)
    if list(map(int, partes[1::2])) != list(range(1, 21)) or len(g) != 20:
        raise ValueError('Numeração inesperada no bloco 1')
    for n, bloco in zip(partes[1::2], partes[2::2]):
        campos = re.split(r'(?m)^\(([A-E])\)', bloco)
        if campos[1::2] == list('ABCDE'):
            e, *alt = [' '.join(x.replace('-\n', '').split()) for x in campos[::2]]
            yield dict(n=int(n), enunciado=e, alternativas=alt, apoio=None, ce=False,
                       materia='Conhecimentos Gerais', gabarito=g[int(n)], fig=False, imgs=[])


def extrair(pasta):
    urls = json.loads((pasta / 'urls.json').read_text(encoding='utf8'))
    def ler(k):
        return (pasta / (k + '.pdf')).read_bytes()

    provas = [('cnu1', 'gab1', 2024, 'Cesgranrio', 'Bloco 1 manhã', list(cnu(ler('cnu1'), ler('gab1'))))]
    for sigla, gab, ano, indices in [('enam', 'enam10', 2026, [16]),
                                     ('cpnu', 'cpnu129', 2025, range(133, 166, 4)),
                                     ('enare', 'enare0', 2024, range(2, 18))]:
        chave = ler(gab)
        _, _, grades = fgv.gabaritos(chave)
        for i in indices:
            if sigla == 'enare' and i == 13:
                continue  # enfermagem tipo 2
            k = sigla + str(i)
            if sigla == 'cpnu':
                bloco = 1 + (i - 133) // 4
                if not urls[k].endswith(f'b{bloco}{bloco}01.pdf'):
                    raise ValueError(k)
                termo = f'bloco {bloco} '
            elif sigla == 'enare':
                termo = re.search(r'\((\w+T01)\)', urls[k])[1].lower()
            else:
                termo = 'enam '
            (nome, g), = [(n, g) for (n, tipo, _), g in grades.items() if tipo == 1 and termo in n.replace('bloco tematico ', 'bloco ')]
            itens, _ = fgv.montar(fgv.questoes(ler(k)), g)
            provas.append((k, gab, ano, 'FGV', nome, itens))
    vistos = set()
    lotes = []
    for k, gab, ano, banca, nome, itens in provas:
        ok = []
        for q in itens:
            if not validar(q):
                continue
            h = hashlib.sha256(' '.join([q['enunciado'], *q['alternativas']]).casefold().encode()).hexdigest()
            if h in vistos:
                continue
            vistos.add(h)
            ok.append(q)
        lotes.append(dict(id=k, banca=banca, ano=ano, nome=nome, prova=urls[k], chave=urls[gab],
                          redistribuicao=False, questoes=ok))
    (pasta / 'lotes.json').write_text(json.dumps(lotes, ensure_ascii=False), encoding='utf8')
    print([(x['id'], len(x['questoes'])) for x in lotes])


if __name__ == '__main__':
    extrair(Path(sys.argv[1]))
